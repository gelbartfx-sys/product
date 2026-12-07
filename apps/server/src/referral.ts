import { config } from './config.js';
import { getUser, track, updateUser, refCounts, type UserRow } from './db.js';

/**
 * «Пригласи друга»: ссылка t.me/<бот>?start=ref_<id>. Друг, пришедший впервые по ссылке, запоминает пригласившего;
 * когда он проходит все 9 вопросов, оба получают REF_DAYS дней с Ики (продление, если уже есть). Награда — один раз за друга.
 */
export const REF_DAYS = 7;

export function inviteLink(id: number) {
  return config.botUsername ? `https://t.me/${config.botUsername}?start=ref_${id}` : '';
}

/** /start ref_<id> от нового человека — запомнить, кто пригласил. */
export async function rememberInviter(friendId: number, payload: string | undefined, isNew: boolean) {
  const m = /^ref_(\d{1,15})$/.exec(payload ?? '');
  if (!m || !isNew) return;
  const inviter = Number(m[1]);
  if (inviter === friendId || !(await getUser(inviter))) return;
  await updateUser(friendId, { ref_by: inviter });
  await track(friendId, 'ref_joined', { inviter });
}

const extend = (until: string | null) =>
  new Date(Math.max(Date.now(), until ? new Date(until).getTime() : 0) + REF_DAYS * 86400000).toISOString();

/**
 * Друг прошёл тесты — награда обоим. notify — сообщить пригласившему (бот), возвращает true, если награда выдана.
 */
export async function rewardInvite(friend: UserRow, notify?: (inviterId: number, lang: string) => Promise<unknown>) {
  if (!friend.ref_by || friend.ref_rewarded) return false;
  const inviter = await getUser(friend.ref_by);
  await updateUser(friend.id, { ref_rewarded: 1, coach_until: extend(friend.coach_until) });
  if (inviter) {
    await updateUser(inviter.id, { coach_until: extend(inviter.coach_until) });
    await notify?.(inviter.id, inviter.lang).catch(() => undefined);
  }
  await track(friend.id, 'ref_rewarded', { inviter: friend.ref_by });
  return true;
}

export async function inviteInfo(u: UserRow) {
  return { link: inviteLink(u.id), days: REF_DAYS, ...(await refCounts(u.id)) };
}
