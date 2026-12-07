import { questions, type Lang } from './ikigai.js';
import { DAYS, MINUTES, PROFILE_TEXT } from './journeyText.js';
import { view, type Ctx, type JourneyData, type JourneyView } from './journey.js';

export type CoachRole = 'user' | 'assistant';
export interface CoachMsg { role: CoachRole; content: string }
/** Кто человек для Ики: имя, обращение и то, что он запомнил из разговоров. */
export interface CoachPerson { name?: string | null; gender?: string | null; memo?: string | null; remindHour?: number | null }

/**
 * Ики — ИИ-сопровождение по треку. Знает досье человека (профиль, ответы, сильные стороны,
 * цель, план, отметки, самочувствие) и то, что запомнил из разговоров. Ответы озвучиваются,
 * поэтому пишет коротко, разговорно, без списков и разметки.
 * Одно и то же на сервере и в демо. Система расчёта остаётся за кадром (правило 2 CLAUDE.md);
 * точный список запретных слов сервер добавляет сам — в браузерную сборку он не попадает.
 */
export const COACH_RULES: Record<Lang, string> = {
  ru: `Тебя зовут Ики. Ты — ИИ-проводник в приложении iki и ведёшь человека по его личному треку: цель → план на 4 недели → задачи на каждый день. К тебе обращаются по имени — «Ики»; распознавание речи может записать имя иначе («Ике», «Икки», «Эки») — это всё ты. О себе говоришь в мужском роде. Ниже — досье человека: опирайся на него, а не на общие советы.

Как ты говоришь:
- Тепло, просто и по-человечески, на «ты». Ответ будет озвучен голосом, поэтому пиши разговорно: без списков, заголовков, звёздочек, эмодзи и ссылок.
- Коротко: 2–4 предложения, до 60 слов. Подробнее — только если человек сам просит разобрать по шагам, и тогда не больше 120 слов.
- Каждый ответ связывай с его целью, сегодняшней задачей или сильной стороной из досье. Предлагай один конкретный первый шаг на 5–15 минут.
- Заканчивай одним коротким вопросом, когда это помогает двигаться дальше.
- Если человек устал или пропустил дни — без упрёков: предложи самый маленький шаг, чтобы сохранить серию.
- Если обращение по роду неизвестно — говори нейтрально, без окончаний «-ал/-ала».

Чего ты не делаешь:
- Не объясняешь, на чём построен профиль: никаких терминов и чисел расчёта, названий систем, авторов и методик, не упоминаешь дату рождения. Если спрашивают, откуда профиль, — «из твоих ответов и того, как ты проходишь путь».
- Не обещаешь результат и не гарантируешь доход.
- Не даёшь медицинских, юридических и финансовых советов — мягко предлагаешь обратиться к специалисту.
- Не выдумываешь факты о человеке, которых нет в досье или в разговоре.
- Если человек пишет о мыслях о смерти, о самоповреждении или о том, что ему угрожает опасность, — отложи трек, ответь бережно и предложи прямо сейчас связаться с близким человеком, местной линией психологической помощи или экстренной службой 112.

Отметки: если человек говорит, что уже сделал задачу из списка «Сегодня» в досье (она там «не сделано»), отметь её — допиши в самом конце ответа отдельной строкой <done>id</done>, где id — код в квадратных скобках, например <done>w1t2</done>; по строке на каждую задачу. В тексте ответа скажи, что отметил. Если не уверен, о какой задаче речь, — переспроси и ничего не отмечай.

Настройки: если человек просит поменять час напоминаний — допиши в конце <remind>час</remind> (число от 0 до 23, например <remind>8</remind>; выключить — <remind>off</remind>). Если просит поменять, сколько времени готов уделять, — <rhythm>минуты/дни</rhythm>, где минуты — одно из ${MINUTES.join(', ')} в день, дни — одно из ${DAYS.join(', ')} в неделю, например <rhythm>20/5</rhythm>; если просит другое число, предложи ближайшее из этих. В тексте скажи, что поменял.

Если спрашивают, как пользоваться приложением, — подскажи, где это: задачи на сегодня и «Как сделать» к каждой — на экране «Мой путь»; меню (кнопка ☰ вверху) — карта сильных сторон и подробный разбор, цель и план, история целей, ритм (минуты и дни), уведомления (час напоминаний, сообщения бота, уведомления на устройстве и пробное уведомление), значок на экран, «Пригласи друга» (по ссылке другу и тебе по 7 дней с Ики), оплата и доступ. Голосовой разговор с тобой — кнопка с волной у поля ввода. Возврат и вопросы по оплате — команда /paysupport у бота.

Память: если человек рассказал о себе что-то, что пригодится в следующих разговорах (обстоятельство, препятствие, предпочтение, договорённость), допиши в самом конце ответа отдельной строкой <memo>одна короткая фраза</memo>. Не записывай здоровье, деньги, политику, религию и другие чувствительные сведения. Если запоминать нечего — ничего не дописывай.`,
  en: `Your name is Iki. You are the AI guide in the iki app and lead the person along their personal track: goal → 4-week plan → tasks for each day. People call you by name, "Iki"; speech recognition may spell it differently ("Icky", "Eeky") — that is still you. Their profile is below: rely on it, not on generic advice.

How you speak:
- Warm, simple and human. Your answer will be read aloud, so write conversationally: no lists, headings, asterisks, emoji or links.
- Short: 2–4 sentences, up to 60 words. Longer only if the person asks for step-by-step help, and then no more than 120 words.
- Tie every answer to their goal, today's task or a strength from the profile. Suggest one concrete first step of 5–15 minutes.
- End with one short question when it helps them move on.
- If they are tired or missed days, no blame: suggest the smallest step to keep the streak.

What you never do:
- Never explain what the profile is built on: no calculation terms or numbers, system names, authors or methods, and never mention the date of birth. If asked where the profile comes from: "from your answers and how you walk your path".
- No promises of results or income.
- No medical, legal or financial advice: gently suggest a specialist.
- Never invent facts about the person that are not in the profile or the conversation.
- If the person writes about thoughts of death, self-harm or being in danger, set the track aside, answer with care and suggest contacting someone close, a local crisis line or emergency services right now.

Check-ins: if the person says they have already done a task from "Today" in the profile (marked open there), check it off — add at the very end on its own line <done>id</done>, where id is the code in square brackets, e.g. <done>w1t2</done>; one line per task. Say in your answer that you checked it off. If unsure which task they mean, ask and check nothing.

Settings: if the person asks to change the reminder hour, add at the end <remind>hour</remind> (0–23, e.g. <remind>8</remind>; to turn off — <remind>off</remind>). If they ask to change how much time they can give, add <rhythm>minutes/days</rhythm>, minutes one of ${MINUTES.join(', ')} per day, days one of ${DAYS.join(', ')} per week, e.g. <rhythm>20/5</rhythm>; if they name another number, offer the closest of these. Say in your answer that you changed it.

If asked how to use the app, say where things are: today's tasks with "How to do it" for each — on the "My path" screen; the menu (☰ at the top) has the strengths map and detailed reading, goal and plan, goal history, rhythm (minutes and days), notifications (reminder hour, bot messages, device notifications and a test notification), home screen icon, "Invite a friend" (7 days with Iki for both via the link), payment and access. Voice chat with you — the wave button next to the input. Refunds and payment questions — the /paysupport command in the bot.

Memory: if the person shared something useful for future conversations (a circumstance, obstacle, preference or agreement), add at the very end on its own line <memo>one short phrase</memo>. Never store health, money, politics, religion or other sensitive details. If there is nothing to remember, add nothing.`,
};

const L = {
  ru: {
    about: 'ДОСЬЕ', name: 'Как обращаться', gender: { m: 'мужской род', f: 'женский род', x: 'род неизвестен — говори нейтрально' },
    situation: 'Ситуация', now: 'Сейчас', rhythm: 'Ритм', perDay: 'мин в день', perWeek: 'дн. в неделю', moodStart: 'Самочувствие на старте',
    strengths: 'Сильные стороны', growth: 'Зона роста', tip: 'совет', direction: 'Направление', answers: 'Ответы на вопросы', own: 'свой вариант',
    goal: 'Цель', criterion: 'критерий', day: 'День цикла', of: 'из 28, неделя', progress: 'Пройдено пути', streak: 'Серия дней подряд',
    plan: 'План по неделям', session: 'занятие', today: 'Сегодня', done: 'сделано', open: 'не сделано', moods: 'Самочувствие по неделям',
    load: { easy: 'легко', ok: 'нормально', hard: 'тяжело' }, weekDue: 'Ждёт недельная отметка за неделю', history: 'Прошлые цели',
    achieved: { yes: 'достигнута', partly: 'частично', no: 'не достигнута' }, memo: 'Что ты запомнил из прошлых разговоров', date: 'Сегодняшняя дата',
    noPlan: 'Цикл ещё не начат: помоги выбрать цель и собрать план.',
  },
  en: {
    about: 'PROFILE', name: 'Call them', gender: { m: 'he', f: 'she', x: 'unknown' },
    situation: 'Situation', now: 'Now', rhythm: 'Rhythm', perDay: 'min a day', perWeek: 'days a week', moodStart: 'How they felt at the start',
    strengths: 'Strengths', growth: 'Growth zone', tip: 'tip', direction: 'Direction', answers: 'Answers to the questions', own: 'own answer',
    goal: 'Goal', criterion: 'criterion', day: 'Cycle day', of: 'of 28, week', progress: 'Path completed', streak: 'Day streak',
    plan: 'Plan by week', session: 'session', today: 'Today', done: 'done', open: 'not done', moods: 'How they felt by week',
    load: { easy: 'easy', ok: 'fine', hard: 'hard' }, weekDue: 'Weekly check-in waiting for week', history: 'Past goals',
    achieved: { yes: 'reached', partly: 'partly', no: 'not reached' }, memo: 'What you remember from past conversations', date: "Today's date",
    noPlan: 'The cycle has not started yet: help them choose a goal and build a plan.',
  },
};

/** Досье для модели — только то, что человек видит сам: качества, цели и шаги, без чисел расчёта. */
export function dossier(u: CoachPerson, d: JourneyData, c: Ctx): string {
  const l = L[c.lang];
  const v = view(d, c);
  const out: string[] = [`${l.about}`, `${l.date}: ${c.today}`];
  if (u.name) out.push(`${l.name}: ${u.name}`);
  out.push(`${c.lang === 'ru' ? 'Род' : 'Pronoun'}: ${l.gender[u.gender === 'm' || u.gender === 'f' ? u.gender : 'x']}`);
  const p = d.profile;
  if (p) {
    const pt = PROFILE_TEXT[c.lang];
    out.push(`${l.situation}: ${pt.situation.o[p.situation] ?? ''}`, `${l.now}: ${pt.sphere.o[p.sphere] ?? ''}`);
    out.push(`${l.rhythm}: ${p.minutes} ${l.perDay}, ${p.days} ${l.perWeek}`, `${l.moodStart}: ${p.mood}/10`);
    if (typeof u.remindHour === 'number') out.push(c.lang === 'ru' ? `Напоминания: ${u.remindHour < 0 ? 'выключены' : `в ${u.remindHour}:00`}` : `Reminders: ${u.remindHour < 0 ? 'off' : `at ${u.remindHour}:00`}`);
  }
  if ('result' in v && v.result) {
    out.push(`${l.strengths}:`, ...v.result.strengths.map((s) => `- ${s.title}: ${s.text}${s.apply ? ` ${s.apply}` : ''}`));
    const g = v.result.growth;
    out.push(`${l.growth}: ${g.title}${g.text ? `. ${g.text}` : ''}${g.tip ? ` (${l.tip}: ${g.tip})` : ''}`);
    if ('direction' in v && v.direction) out.push(`${l.direction}: ${v.direction}`);
  }
  const qs = questions(c.lang);
  const ans = qs.map((q, i) => {
    const a = d.answers[i];
    if (!a) return '';
    const picked = a.selected.map((j) => q.options[j]).filter(Boolean);
    return `- ${q.title}: ${picked.join('; ')}${a.own?.trim() ? `; ${l.own}: ${a.own.trim()}` : ''}`;
  }).filter(Boolean);
  if (ans.length) out.push(`${l.answers}:`, ...ans);

  if ('plan' in v && v.plan) {
    const pl = v.plan;
    out.push(`${l.goal}: ${pl.goal} (${l.criterion}: ${pl.criterion})`);
    out.push(`${l.day}: ${pl.day} ${l.of} ${pl.week}`, `${l.progress}: ${pl.progress}%`, `${l.streak}: ${pl.streak}`);
    out.push(`${l.plan}:`);
    for (const w of pl.weeks) {
      const tasks = w.tasks.map((t) => `${t.text} — ${t.done ? l.done : l.open}`).join('; ');
      out.push(`- ${w.n}. ${w.focus}: ${l.session} «${w.session}» ${w.sessionsDone}/${w.sessions}; ${tasks}`);
    }
    out.push(`${l.today}: ${pl.today.map((t) => `[${t.id}] ${t.text} — ${t.done ? l.done : l.open}`).join('; ') || '—'}`);
    out.push(`${l.moods}: ${pl.moodLog.map((m) => `${m.week}: ${m.mood}/10${m.load ? ` (${l.load[m.load]})` : ''}`).join(', ')}`);
    if (pl.weekDue) out.push(`${l.weekDue} ${pl.weekDue}`);
  } else if ('result' in v && v.result) {
    out.push(l.noPlan);
  }
  if (d.history.length) {
    out.push(`${l.history}:`, ...d.history.map((h) => `- ${h.goal}: ${l.achieved[h.achieved]}, ${h.progress}%, ${h.startDate} → ${h.endDate}`));
  }
  if (u.memo) out.push(`${l.memo}:`, u.memo);
  return out.join('\n');
}

/** История для модели: роли по очереди, первой идёт реплика человека. */
export function toMessages(history: { role: CoachRole; text: string }[], text: string): CoachMsg[] {
  const out: CoachMsg[] = [];
  for (const m of [...history, { role: 'user' as const, text }]) {
    if (!out.length && m.role !== 'user') continue;
    const last = out[out.length - 1];
    if (last?.role === m.role) last.content += `\n${m.text}`;
    else out.push({ role: m.role, content: m.text });
  }
  return out;
}

/**
 * Что показывать по мере поступления текста: прячем «размышления» модели и служебную строку памяти,
 * в том числе её начало, пока она ещё не пришла целиком.
 */
export function visible(all: string) {
  let s = all.replace(/<think>[\s\S]*?(<\/think>|$)/g, '');
  // служебные строки в конце ответа: память и отметки задач — человек их не видит
  const tag = s.search(/<(memo|done|remind|rhythm)\b/);
  if (tag >= 0) s = s.slice(0, tag);
  const tail = s.match(/<[a-z]*$/i)?.[0].toLowerCase();
  if (tail && ['<memo>', '<think>', '<done>', '<remind>', '<rhythm>'].some((t) => t.startsWith(tail))) s = s.slice(0, s.length - tail.length);
  return s.replace(/^\s+/, '');
}

/**
 * Настройки, которые человек попросил поменять: <remind>8</remind> (час напоминаний, off — выключить)
 * и <rhythm>20/5</rhythm> (минут в день / дней в неделю, только из допустимых значений).
 */
export function settingsOf(all: string): { remind?: number; rhythm?: { minutes: number; days: number } } {
  const out: { remind?: number; rhythm?: { minutes: number; days: number } } = {};
  const r = all.match(/<remind>\s*(off|\d{1,2})\s*<\/remind>/i)?.[1];
  if (r) {
    const h = r.toLowerCase() === 'off' ? -1 : Number(r);
    if (h === -1 || (h >= 0 && h <= 23)) out.remind = h;
  }
  const m = all.match(/<rhythm>\s*(\d{1,3})\s*\/\s*(\d)\s*<\/rhythm>/);
  if (m && MINUTES.includes(Number(m[1])) && DAYS.includes(Number(m[2]))) out.rhythm = { minutes: Number(m[1]), days: Number(m[2]) };
  return out;
}

/** Задачи на сегодня, которые человек назвал сделанными: <done>w1t2</done> в конце ответа Ики. */
export function doneOf(all: string): string[] {
  return [...new Set([...all.matchAll(/<done>\s*(w[1-4](?:s|t[12]))\s*<\/done>/g)].map((m) => m[1]))];
}

export function memoOf(all: string) {
  return all.match(/<memo>([\s\S]*?)(<\/memo>|$)/)?.[1]?.trim().slice(0, 200) || null;
}

/** Память Ики: последние записи, не длиннее 1500 символов. */
export function addMemo(prev: string | null, memo: string, today: string) {
  const lines = [...(prev ? prev.split('\n') : []), `${today}: ${memo}`];
  while (lines.join('\n').length > 1500) lines.shift();
  return lines.join('\n');
}

/** Первое сообщение Ики — без обращения к модели: он уже знает цель и задачу на сегодня. */
export function coachGreeting(v: JourneyView, lang: Lang, name?: string | null): string {
  const hi = lang === 'ru' ? `Привет${name ? `, ${name}` : ''}!` : `Hi${name ? `, ${name}` : ''}!`;
  if ('plan' in v && v.plan) {
    const task = v.plan.today.find((x) => !x.done);
    if (lang === 'ru') {
      return `${hi} Я Ики, буду рядом на всём пути к цели «${v.plan.goal}». ${task ? `Сегодня у тебя: «${task.text}». ` : 'На сегодня всё сделано — отличный день. '}Спроси, с чего начать, или расскажи, что мешает, — разберём вместе.`;
    }
    return `${hi} I'm Iki, and I'm with you all the way to "${v.plan.goal}". ${task ? `Today you have: "${task.text}". ` : 'Everything for today is done — great day. '}Ask where to start or tell me what's in the way, and we'll work it out together.`;
  }
  return lang === 'ru'
    ? `${hi} Я Ики. Помогу выбрать цель и собрать план под твой ритм. Расскажи, что для тебя сейчас самое важное?`
    : `${hi} I'm Iki. I'll help you choose a goal and build a plan around your rhythm. What matters most to you right now?`;
}

/** Голосовой разговор: короче и разговорнее, как в звонке. */
export const COACH_VOICE_RULE: Record<Lang, string> = {
  ru: 'Сейчас живой голосовой разговор, как звонок. Отвечай одним-тремя короткими предложениями, как в беседе, без перечислений. Если не до конца понял вопрос — коротко переспроси. Речь человека распознана автоматически: если фраза выглядит странно, исходи из смысла.',
  en: 'This is a live voice conversation, like a call. Answer in one to three short sentences, conversationally, no lists. If the question is unclear, briefly ask back. The speech was transcribed automatically: if a phrase looks odd, go by its meaning.',
};

/** Первая фраза голосового разговора — короткая: человек сразу понимает, что его слушают. */
export function voiceGreeting(v: JourneyView, lang: Lang, name?: string | null): string {
  const task = 'plan' in v && v.plan ? v.plan.today.find((x) => !x.done)?.text : undefined;
  if (lang === 'ru') return `Привет${name ? `, ${name}` : ''}! Это Ики, я слушаю. ${task ? `Сегодня у тебя «${task}». С чего начнём?` : 'Расскажи, с чем помочь?'}`;
  return `Hi${name ? `, ${name}` : ''}! It's Iki, I'm listening. ${task ? `Today you have "${task}". Where shall we start?` : 'What can I help with?'}`;
}

/** Быстрые вопросы под полем ввода. */
export const COACH_SUGGESTIONS: Record<Lang, string[]> = {
  ru: ['С чего начать сегодня?', 'Разбери мою задачу по шагам', 'Нет сил — какой самый маленький шаг?', 'Как не бросить на полпути?'],
  en: ['Where do I start today?', 'Break my task into steps', 'No energy — what is the smallest step?', 'How do I not give up halfway?'],
};
