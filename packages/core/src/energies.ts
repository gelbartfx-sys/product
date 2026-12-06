/**
 * 22 энергии: названия и короткие ключевые слова «в плюсе» и «в минусе».
 * Это рабочая заглушка для демо и для генерации, пока нет базы трактовок партнёра.
 * Полные трактовки по позициям лежат в content/private (в git не попадают), см. content/interpretations/README.md.
 */
export interface EnergyInfo {
  id: number;
  name: { ru: string; en: string };
  plus: { ru: string[]; en: string[] };
  minus: { ru: string[]; en: string[] };
}

type Row = [string, string, string, string, string, string];
// [имя ru, name en, плюс ru, plus en, минус ru, minus en]; ключевые слова через «;»
const ROWS: Row[] = [
  ['Маг', 'Magician', 'инициатива; слово; новые начинания', 'initiative; the word; new beginnings', 'манипуляции; распыление; неуверенность', 'manipulation; scattering; self-doubt'],
  ['Жрица', 'High Priestess', 'интуиция; тайное знание; мягкая сила', 'intuition; hidden knowledge; soft power', 'замкнутость; сплетни; недоверие', 'withdrawal; gossip; distrust'],
  ['Императрица', 'Empress', 'красота; изобилие; забота', 'beauty; abundance; care', 'капризы; гиперопека; расточительность', 'whims; overprotection; wastefulness'],
  ['Император', 'Emperor', 'структура; лидерство; ответственность', 'structure; leadership; responsibility', 'жёсткий контроль; диктат; ригидность', 'rigid control; dictate; inflexibility'],
  ['Иерофант', 'Hierophant', 'знание; наставничество; традиции', 'knowledge; mentoring; tradition', 'догматизм; поучения; консерватизм', 'dogmatism; preaching; conservatism'],
  ['Влюблённые', 'Lovers', 'выбор сердцем; отношения; гармония', 'choosing from the heart; relationships; harmony', 'нерешительность; зависимость от мнений; обиды', 'indecision; dependence on opinions; resentment'],
  ['Колесница', 'Chariot', 'движение; цель; победа', 'movement; goals; victory', 'бесцельность; агрессия; застой', 'aimlessness; aggression; stagnation'],
  ['Справедливость', 'Justice', 'баланс; честность; причина и следствие', 'balance; honesty; cause and effect', 'осуждение; повторяющиеся сценарии; перекосы', 'judgment; repeating patterns; imbalance'],
  ['Отшельник', 'Hermit', 'мудрость; глубина; экспертность', 'wisdom; depth; expertise', 'изоляция; закрытость; уход в себя', 'isolation; closedness; retreat'],
  ['Колесо Фортуны', 'Wheel of Fortune', 'поток; удача; лёгкость перемен', 'flow; luck; ease of change', 'суета; контроль; страх риска', 'restlessness; control; fear of risk'],
  ['Сила', 'Strength', 'внутренняя сила; энергия; смелость', 'inner strength; energy; courage', 'упрямство; подавление; перенапряжение', 'stubbornness; suppression; overstrain'],
  ['Повешенный', 'Hanged Man', 'иной взгляд; служение; творчество', 'a different view; service; creativity', 'жертвенность; застревание; обесценивание себя', 'self-sacrifice; getting stuck; self-devaluation'],
  ['Трансформация', 'Transformation', 'обновление; отпускание старого; перемены', 'renewal; letting go; change', 'страх перемен; разрушение; цепляние за прошлое', 'fear of change; destruction; clinging to the past'],
  ['Умеренность', 'Temperance', 'мера; спокойствие; исцеление', 'moderation; calm; healing', 'крайности; апатия; потеря меры', 'extremes; apathy; loss of measure'],
  ['Дьявол', 'Devil', 'харизма; деньги; влияние', 'charisma; money; influence', 'зависимости; соблазны; манипуляции', 'addictions; temptation; manipulation'],
  ['Башня', 'Tower', 'созидание; смелые перемены; освобождение', 'creation; bold change; liberation', 'разрушение; гордыня; резкие потрясения', 'destruction; pride; sudden shocks'],
  ['Звезда', 'Star', 'талант; вдохновение; путь', 'talent; inspiration; one\'s path', 'звёздная болезнь; невидимость; потеря себя', 'arrogance; invisibility; losing oneself'],
  ['Луна', 'Moon', 'интуиция; воображение; глубина', 'intuition; imagination; depth', 'страхи; иллюзии; сомнения', 'fears; illusions; doubt'],
  ['Солнце', 'Sun', 'радость; успех; щедрость', 'joy; success; generosity', 'выгорание; самолюбование; давление на других', 'burnout; vanity; pressure on others'],
  ['Суд', 'Judgement', 'род; семья; осознанность', 'family line; family; awareness', 'обиды на родных; осуждение; отрыв от корней', 'grievances with family; judgment; losing roots'],
  ['Мир', 'World', 'масштаб; свобода; мир без границ', 'scale; freedom; a world without borders', 'страх нового; ограничения; узость взгляда', 'fear of the new; limits; narrow view'],
  ['Шут', 'Fool', 'свобода; лёгкость; детская открытость', 'freedom; lightness; childlike openness', 'безответственность; хаос; инфантильность', 'irresponsibility; chaos; immaturity'],
];

export const ENERGIES: EnergyInfo[] = ROWS.map((r, i) => ({
  id: i + 1,
  name: { ru: r[0], en: r[1] },
  plus: { ru: r[2].split('; '), en: r[3].split('; ') },
  minus: { ru: r[4].split('; '), en: r[5].split('; ') },
}));

export function energy(id: number): EnergyInfo {
  const e = ENERGIES[id - 1];
  if (!e) throw new Error(`Нет энергии ${id}`);
  return e;
}
