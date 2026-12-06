/**
 * Куда открыть приложение: кнопки в напоминаниях бота ведут прямо в задачу (?open=task:w2t1)
 * или к Ики (?open=coach). Ссылку забираем один раз — при возврате на экран она не срабатывает снова.
 */
let link = new URLSearchParams(location.search).get('open');

export function takeLink(prefix: string): string | null {
  if (!link?.startsWith(prefix)) return null;
  const v = link.slice(prefix.length);
  link = null;
  return v;
}

/** Код переноса из демо (#import=…): забираем один раз и убираем из адреса. */
export function takeImport(): string | null {
  const h = new URLSearchParams(location.hash.slice(1));
  const code = h.get('import');
  if (!code) return null;
  h.delete('import');
  const rest = h.toString();
  history.replaceState(null, '', location.pathname + location.search + (rest ? '#' + rest : ''));
  return code;
}
