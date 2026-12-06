/**
 * Куда открыть приложение: кнопки в напоминаниях бота ведут прямо в задачу (?open=task:w2t1)
 * или к Проводнику (?open=coach). Ссылку забираем один раз — при возврате на экран она не срабатывает снова.
 */
let link = new URLSearchParams(location.search).get('open');

export function takeLink(prefix: string): string | null {
  if (!link?.startsWith(prefix)) return null;
  const v = link.slice(prefix.length);
  link = null;
  return v;
}
