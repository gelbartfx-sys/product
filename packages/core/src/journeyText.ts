import type { Lang } from './ikigai.js';

/**
 * Тексты пути «Карта потенциала». Человек не видит, на чём основан расчёт:
 * только сильные стороны, зону роста, цель и план.
 *
 * Сильная сторона и зона роста подбираются по энергии (1..22). Это рабочие тексты,
 * пока нет финальных трактовок партнёра: [название, описание (бесплатно), как применять (платно)].
 */
type Tri = [string, string, string];
type Pair = { ru: Tri; en: Tri };

const S: Pair[] = [
  { ru: ['Инициатор', 'Ты умеешь запускать: из идеи быстро делаешь первый шаг и словом увлекаешь других.', 'Бери на себя старт проектов и презентации. Ставь короткие сроки: тебе важен быстрый первый результат.'],
    en: ['Initiator', 'You get things started: you turn an idea into a first step fast and your words carry people along.', 'Take on launches and presentations. Set short deadlines: a quick first result fuels you.'] },
  { ru: ['Интуиция', 'Ты чувствуешь людей и ситуации раньше, чем это можно объяснить, и замечаешь скрытое.', 'Опирайся на первое ощущение и проверяй его фактами. Тебе подходят роли, где нужно понять человека: консультации, исследования, переговоры.'],
    en: ['Intuition', 'You sense people and situations before you can explain why, and you notice what is hidden.', 'Trust your first read and check it against facts. Roles where you need to understand people suit you: consulting, research, negotiation.'] },
  { ru: ['Создатель красоты и уюта', 'Ты делаешь пространство, вещи и отношения красивыми и тёплыми, рядом с тобой людям хорошо.', 'Встраивай эстетику в работу: оформление, сервис, атмосферу. За это люди готовы платить больше.'],
    en: ['Maker of beauty and comfort', 'You make spaces, things and relationships beautiful and warm; people feel good around you.', 'Build aesthetics into your work: design, service, atmosphere. People pay more for it.'] },
  { ru: ['Организатор', 'Ты выстраиваешь систему: распределяешь роли, держишь сроки, берёшь ответственность.', 'Бери роли, где нужно навести порядок и вести людей. Ставь цели с цифрами: тебе важна измеримость.'],
    en: ['Organizer', 'You build systems: you assign roles, keep deadlines and take responsibility.', 'Take roles where order and leadership are needed. Set goals with numbers: measurability matters to you.'] },
  { ru: ['Наставник', 'Ты умеешь объяснять и передавать знания так, что люди растут.', 'Делись опытом: уроки, разборы, наставничество. Объясняя другим, растёшь быстрее и ты.'],
    en: ['Mentor', 'You explain and pass on knowledge in a way that helps people grow.', 'Share your experience: lessons, reviews, mentoring. Teaching others makes you grow faster too.'] },
  { ru: ['Связующий', 'Ты легко находишь общий язык и соединяешь людей, тебе доверяют.', 'Выбирай дела, где важны отношения: партнёрства, команды, работа с клиентами. Решай по тому, что откликается.'],
    en: ['Connector', 'You find common ground easily and bring people together; people trust you.', 'Choose work where relationships matter: partnerships, teams, clients. Decide by what resonates.'] },
  { ru: ['Достигатор', 'Ты двигаешься к цели и не сворачиваешь, тебя заряжает победа.', 'Ставь цели с дедлайном и отмечай прогресс каждый день. Тебе подходят продажи и проекты с понятным финишем.'],
    en: ['Achiever', 'You move toward a goal without swerving; winning charges you up.', 'Set goals with deadlines and track progress daily. Sales and projects with a clear finish line suit you.'] },
  { ru: ['Аналитик', 'Ты видишь причины и следствия, честно оцениваешь и держишь баланс.', 'Твоя сила в разборе и оценке: аналитика, экспертиза, процессы. Опирайся на факты в каждом решении.'],
    en: ['Analyst', 'You see causes and effects, assess honestly and keep things balanced.', 'Your strength is analysis and assessment: analytics, expertise, processes. Base each decision on facts.'] },
  { ru: ['Эксперт', 'Ты погружаешься глубоко и становишься тем, кто разбирается лучше других.', 'Выбери одну тему и копай в глубину. Делись выводами: экспертность ценят, когда её видно.'],
    en: ['Expert', 'You go deep and become the one who knows more than others.', 'Pick one topic and dig deep. Share your conclusions: expertise is valued when it is visible.'] },
  { ru: ['Адаптер', 'Ты легко встраиваешься в перемены и ловишь возможности, когда они появляются.', 'Пробуй разные форматы короткими циклами. Тебе подходят сферы, где всё быстро меняется.'],
    en: ['Adapter', 'You fit into change easily and catch opportunities as they appear.', 'Test formats in short cycles. Fast-changing fields suit you.'] },
  { ru: ['Энергия и смелость', 'В тебе много внутренней силы: ты берёшься за сложное и доводишь до результата.', 'Бери задачи, от которых другие отказываются. Движение и спорт для тебя — источник сил для всего остального.'],
    en: ['Strength and courage', 'You have a lot of inner strength: you take on hard things and see them through.', 'Take the tasks others turn down. Movement and sport are your fuel for everything else.'] },
  { ru: ['Нестандартный взгляд', 'Ты смотришь на вещи под другим углом и находишь решения, которые не видят другие.', 'Твоя сила в творчестве и нестандартных решениях. Ищи задачи, где нужен свежий взгляд.'],
    en: ['Fresh perspective', 'You look at things from another angle and find solutions others miss.', 'Your strength is creativity and unusual solutions. Look for tasks that need a fresh view.'] },
  { ru: ['Обновитель', 'Ты умеешь отпускать старое и запускать перемены, когда другие держатся за привычное.', 'Берись за перезапуск: процессов, проектов, своей жизни. Ты сильнее всего в точках перемен.'],
    en: ['Renewer', 'You can let go of the old and start change while others cling to habit.', 'Take on relaunches: of processes, projects, your own life. You are strongest at turning points.'] },
  { ru: ['Балансир', 'Ты находишь меру, успокаиваешь и соединяешь крайности, рядом с тобой спокойно.', 'Тебе подходят роли, где нужно сглаживать и сопровождать. Работай ровным ритмом, без рывков.'],
    en: ['Balancer', 'You find the middle, calm things down and bring extremes together; people feel at ease near you.', 'Roles that smooth and support suit you. Work at a steady pace, without sprints.'] },
  { ru: ['Влияние и харизма', 'Ты притягиваешь внимание и умеешь влиять на людей.', 'Используй харизму в продажах, публичности, переговорах. Ставь амбициозные цели: масштаб тебя заряжает.'],
    en: ['Influence and charisma', 'You draw attention and know how to influence people.', 'Use your charisma in sales, public work and negotiation. Set ambitious goals: scale charges you up.'] },
  { ru: ['Реформатор', 'Ты смело меняешь то, что не работает, и строишь новое.', 'Тебе подходят проекты, где нужно создавать с нуля или радикально менять. Действуй смело, но по плану.'],
    en: ['Reformer', 'You boldly change what does not work and build something new.', 'Projects built from scratch or radical change suit you. Act boldly, but with a plan.'] },
  { ru: ['Вдохновитель', 'Ты вдохновляешь своим делом, у тебя есть талант, который хочется показывать.', 'Показывай себя: соцсети, выступления, портфолио. Тебя ценят, когда видят.'],
    en: ['Inspirer', 'You inspire through your work; you have a talent worth showing.', 'Show yourself: social media, talks, a portfolio. You are valued when you are seen.'] },
  { ru: ['Воображение', 'У тебя богатое воображение и глубокая интуиция, ты видишь образы и смыслы.', 'Опирайся на воображение в творчестве, дизайне, историях. Записывай идеи сразу, потом выбирай лучшие.'],
    en: ['Imagination', 'You have a rich imagination and deep intuition; you see images and meanings.', 'Use your imagination in creative work, design, storytelling. Write ideas down at once, pick the best later.'] },
  { ru: ['Лидер-оптимист', 'Ты заряжаешь людей радостью и верой в успех, к тебе тянутся.', 'Будь лицом проекта, веди команду, вдохновляй. Твой заряд — главный ресурс, береги его.'],
    en: ['Optimistic leader', 'You give people joy and drive; they are drawn to you.', 'Be the face of the project, lead the team, inspire. Your drive is your main resource, protect it.'] },
  { ru: ['Хранитель связей', 'Ты ценишь близких и корни, умеешь объединять людей и видеть общую картину.', 'Тебе подходят дела, где важны семья и сообщество. Опирайся на поддержку близких.'],
    en: ['Keeper of bonds', 'You value your people and roots, bring people together and see the whole picture.', 'Work where family and community matter suits you. Lean on the support of those close to you.'] },
  { ru: ['Масштаб', 'Ты мыслишь широко, легко выходишь за границы и видишь большую картину.', 'Выбирай проекты с размахом: крупные, новые рынки, другие страны. Ставь цели больше, чем кажется возможным.'],
    en: ['Scale', 'You think big, cross borders easily and see the big picture.', 'Choose large-scale projects: big ones, new markets, other countries. Set goals bigger than seems possible.'] },
  { ru: ['Свобода и лёгкость', 'Ты легко пробуешь новое, не боишься ошибок и приносишь лёгкость.', 'Тебе подходят игровые и творческие форматы. Учись через пробы.'],
    en: ['Freedom and ease', 'You try new things easily, are not afraid of mistakes and bring lightness.', 'Playful and creative formats suit you. Learn by trying.'] },
];

/** Зона роста: [название (бесплатно), разбор (платно), совет (платно)]. */
const G: Pair[] = [
  { ru: ['Доводить начатое до конца', 'Энергии старта много, а на финише её не хватает: дела остаются сделанными на 70%.', 'Перед новым делом закрой одно старое. Отмечай в трекере не начатое, а законченное.'],
    en: ['Finishing what you start', 'You have plenty of drive to start but not to finish: things stay 70% done.', 'Close one old thing before starting a new one. Track what you finish, not what you start.'] },
  { ru: ['Говорить о том, что видишь', 'Ты многое замечаешь, но держишь при себе, и тебя недооценивают.', 'Раз в неделю делись одним наблюдением с тем, кому оно поможет.'],
    en: ['Saying what you see', 'You notice a lot but keep it to yourself, so you get underestimated.', 'Once a week, share one observation with someone it will help.'] },
  { ru: ['Мера в заботе', 'Ты отдаёшь много сил другим и забываешь о себе, а потом устаёшь.', 'Планируй время на себя так же, как задачи для других.'],
    en: ['Balance in caring', 'You give a lot to others, forget yourself and then run out of strength.', 'Schedule time for yourself the way you schedule tasks for others.'] },
  { ru: ['Гибкость вместо контроля', 'Желание всё контролировать забирает силы и мешает другим расти рядом с тобой.', 'Отдай одну задачу целиком и не проверяй её по ходу.'],
    en: ['Flexibility over control', 'Wanting to control everything drains you and keeps others from growing around you.', 'Hand over one task completely and do not check on it along the way.'] },
  { ru: ['Слушать, а не поучать', 'Желание научить иногда звучит как давление, и тебя слышат хуже.', 'Прежде чем советовать, задай два вопроса.'],
    en: ['Listening, not lecturing', 'Your urge to teach can sound like pressure, so people hear you less.', 'Ask two questions before giving advice.'] },
  { ru: ['Решать самому', 'Ты долго взвешиваешь и оглядываешься на чужое мнение.', 'Давай себе на решение не больше суток и записывай его.'],
    en: ['Deciding for yourself', 'You weigh things for a long time and look to others\' opinions.', 'Give yourself one day at most per decision and write it down.'] },
  { ru: ['Направлять силу, а не распылять', 'Без ясной цели силы уходят в суету или раздражение.', 'Держи одну главную цель и проверяй, ведёт ли к ней каждое дело.'],
    en: ['Focusing your drive', 'Without a clear goal your drive turns into fuss or irritation.', 'Keep one main goal and check that each task leads to it.'] },
  { ru: ['Мягче к себе', 'Строгая оценка мешает пробовать новое: страшно ошибиться.', 'Разреши себе одну пробу в неделю без оценки результата.'],
    en: ['Being gentler with yourself', 'Harsh self-assessment stops you from trying new things: mistakes feel scary.', 'Allow yourself one try a week without judging the result.'] },
  { ru: ['Выходить к людям', 'Ты много знаешь, но мало показываешь, и возможности проходят мимо.', 'Раз в неделю показывай один результат вне привычного круга.'],
    en: ['Going out to people', 'You know a lot but show little, so opportunities pass you by.', 'Once a week, show one result outside your usual circle.'] },
  { ru: ['Доверять процессу', 'Попытка всё предусмотреть превращается в суету и страх рисковать.', 'Планируй только ближайшую неделю, остальное оставь открытым.'],
    en: ['Trusting the process', 'Trying to foresee everything turns into fuss and fear of risk.', 'Plan only the coming week and leave the rest open.'] },
  { ru: ['Сила без перенапряжения', 'Ты тянешь всё в одиночку и упираешься, пока не выдохнешься.', 'Каждую неделю заканчивай одним днём настоящего отдыха.'],
    en: ['Strength without strain', 'You carry everything yourself and push until you burn out.', 'End every week with one day of real rest.'] },
  { ru: ['Ценить себя', 'Ты легко жертвуешь своими интересами и обесцениваешь то, что делаешь.', 'Каждый день записывай одно дело, которым гордишься.'],
    en: ['Valuing yourself', 'You easily sacrifice your interests and devalue what you do.', 'Write down one thing you are proud of every day.'] },
  { ru: ['Не бояться перемен', 'Ты держишься за привычное, даже когда оно уже не работает.', 'Каждую неделю меняй одну мелочь в своём распорядке.'],
    en: ['Not fearing change', 'You hold on to the familiar even when it no longer works.', 'Change one small thing in your routine every week.'] },
  { ru: ['Держать ровный ритм', 'Ты уходишь в крайности: то всё сразу, то ничего.', 'Делай немного, но каждый день, а трекер поможет удерживать ритм.'],
    en: ['Keeping a steady pace', 'You swing between extremes: all at once, then nothing.', 'Do a little every day; the tracker will help you keep the pace.'] },
  { ru: ['Свобода от лишнего', 'Привычки и соблазны забирают время и силы, которые могли бы работать на цель.', 'Найди одну привычку, которая тебя тормозит, и сократи её вдвое.'],
    en: ['Freedom from the unnecessary', 'Habits and temptations eat time and strength that could serve your goal.', 'Find one habit that slows you down and cut it in half.'] },
  { ru: ['Строить, а не только ломать', 'Резкие решения дают встряску, но не всегда ведут к результату.', 'Перед резким шагом распиши три следующих шага после него.'],
    en: ['Building, not just breaking', 'Sharp decisions shake things up but do not always lead to results.', 'Before a sharp move, write down the three steps that follow it.'] },
  { ru: ['Быть видимым', 'Ты прячешь таланты или ждёшь идеального момента, чтобы показаться.', 'Публикуй один результат в неделю, даже неидеальный.'],
    en: ['Being visible', 'You hide your talents or wait for the perfect moment to show them.', 'Publish one result a week, even an imperfect one.'] },
  { ru: ['Действовать сквозь сомнения', 'Страхи и сомнения останавливают ещё до первого шага.', 'Запиши страх и рядом один маленький шаг, который можно сделать сегодня.'],
    en: ['Acting through doubt', 'Fears and doubts stop you before the first step.', 'Write down the fear and, next to it, one small step you can take today.'] },
  { ru: ['Беречь свои силы', 'Ты светишь всем и устаёшь, если не восстанавливаешься.', 'Ставь в план дни восстановления как обязательные.'],
    en: ['Protecting your strength', 'You shine for everyone and get exhausted if you do not recharge.', 'Put recovery days into your plan as non-negotiable.'] },
  { ru: ['Опора на свои решения', 'Старые обиды или чужие ожидания мешают идти своим путём.', 'Определи, какое решение ты принимаешь для себя, а не для других.'],
    en: ['Standing by your own choices', 'Old grudges or others\' expectations keep you from your own path.', 'Decide which choice you are making for yourself, not for others.'] },
  { ru: ['Пробовать новое', 'Страх нового держит в узких рамках.', 'Раз в неделю делай что-то совсем новое для себя.'],
    en: ['Trying new things', 'Fear of the new keeps you in a narrow frame.', 'Once a week, do something you have never done.'] },
  { ru: ['Ответственность за результат', 'Лёгкость без опоры превращается в хаос: многое начато, мало закончено.', 'Выбирай одно дело на неделю и отмечай, что оно сделано.'],
    en: ['Owning the result', 'Ease without structure turns into chaos: much started, little finished.', 'Pick one thing per week and mark it done.'] },
];

export function strengthText(e: number, lang: Lang) {
  const [title, text, apply] = (S[e - 1] ?? S[0])[lang];
  return { title, text, apply };
}

export function growthText(e: number, lang: Lang) {
  const [title, text, tip] = (G[e - 1] ?? G[0])[lang];
  return { title, text, tip };
}

/* ---------- профиль и ритм ---------- */

export const PROFILE_TEXT = {
  ru: {
    situation: { q: 'Что сейчас ближе всего к твоей ситуации?', o: ['Не понимаю, чем хочу заниматься', 'Занимаюсь не своим делом', 'Дело есть, но упёрся в потолок', 'Хочу попробовать новое направление'] },
    sphere: { q: 'Чем ты занимаешься сейчас?', o: ['Работаю по найму', 'Своё дело или фриланс', 'Учусь', 'В декрете или на паузе'] },
    minutes: { q: 'Сколько времени в день можешь уделять себе?', o: ['10 минут', '20 минут', '40 минут', 'Час'] },
    days: { q: 'Сколько дней в неделю это реально?', o: ['3 дня', '5 дней', 'Каждый день'] },
    mood: { q: 'Как ты оцениваешь своё состояние сейчас?', lo: 'плохо', hi: 'отлично' },
  },
  en: {
    situation: { q: 'What is closest to your situation right now?', o: ['I don\'t know what I want to do', 'I\'m doing work that isn\'t mine', 'I have my work but hit a ceiling', 'I want to try a new direction'] },
    sphere: { q: 'What do you do now?', o: ['Employed', 'My own business or freelance', 'Studying', 'On leave or taking a break'] },
    minutes: { q: 'How much time a day can you give yourself?', o: ['10 minutes', '20 minutes', '40 minutes', 'An hour'] },
    days: { q: 'How many days a week is that realistic?', o: ['3 days', '5 days', 'Every day'] },
    mood: { q: 'How do you rate how you feel right now?', lo: 'bad', hi: 'great' },
  },
};

export const MINUTES = [10, 20, 40, 60];
export const DAYS = [3, 5, 7];

/* ---------- тесты: 9 вопросов в трёх блоках, после каждого — мини-инсайт ---------- */

export const TEST_BLOCKS = [
  { id: 'abilities', questions: [0, 5, 4], title: { ru: 'Твои способности', en: 'Your abilities' }, why: { ru: 'Найдём, что у тебя уже получается лучше, чем у других', en: 'We find what you already do better than others' } },
  { id: 'energy', questions: [2, 7, 6], title: { ru: 'Твои силы', en: 'Your drive' }, why: { ru: 'Поймём, что тебя заряжает, а что выбивает из колеи', en: 'We see what charges you and what knocks you off track' } },
  { id: 'values', questions: [3, 1, 8], title: { ru: 'Твои ценности', en: 'Your values' }, why: { ru: 'Узнаем, ради чего тебе стоит двигаться', en: 'We learn what is worth moving toward for you' } },
] as const;

export type TestBlockId = (typeof TEST_BLOCKS)[number]['id'];

/** Мини-инсайт после блока: две выборки из ответов человека, связанные одной мыслью. */
const low = (x: string) => (x ? x.charAt(0).toLowerCase() + x.slice(1) : x);
export const INSIGHT: Record<Lang, Record<TestBlockId, (a: string, b: string) => string>> = {
  ru: {
    abilities: (a, b) => `Тебе легко даётся: ${low(a)}. А люди уже приходят к тебе с просьбой: ${low(b)}. Это и есть опора, на которой строится твой путь.`,
    energy: (a, b) => `Силы прибавляются, ${low(a)}. А забирает их ${low(b)}. План построим так, чтобы первого было больше, а второго меньше.`,
    values: (a, b) => `Прожить жизнь не зря для тебя значит: «${a}». А роль, в которой ты видишь себя: ${low(b)}. Цель поставим так, чтобы она вела к этому.`,
  },
  en: {
    abilities: (a, b) => `What comes easily to you: ${low(a)}. And people already come to you for: ${low(b)}. This is the foundation your path is built on.`,
    energy: (a, b) => `You gain strength when: ${low(a)}. What drains it: ${low(b)}. We will build the plan to give you more of the first and less of the second.`,
    values: (a, b) => `A life that mattered, for you, means: "${a}". And the role you see yourself in: ${low(b)}. We will set a goal that leads there.`,
  },
};

/* ---------- направление, цели и план по ситуации ---------- */

export const DIRECTION: Record<Lang, ((s: string) => string)[]> = {
  ru: [
    (s) => `Найти дело, в котором раскроется твоя сила: ${s}`,
    (s) => `Перейти к своему делу, опираясь на свою силу: ${s}`,
    (s) => `Выйти за свой потолок через свою силу: ${s}`,
    (s) => `Проверить новое направление, где работает твоя сила: ${s}`,
  ],
  en: [
    (s) => `Find work where your strength comes alive: ${s}`,
    (s) => `Move to work of your own, building on your strength: ${s}`,
    (s) => `Break through your ceiling with your strength: ${s}`,
    (s) => `Test a new direction where your strength works: ${s}`,
  ],
};

type Goal = [string, string]; // [цель, критерий]
/** Цели по ступеням: [ступень][ситуация] → три уровня. Ступень 0 — первый цикл, 1 — следующие после достигнутой цели. */
export const GOALS: Record<Lang, [Goal, Goal, Goal][][]> = {
  ru: [
    [
    [['Попробовать 3 занятия, где нужна твоя сила, и выбрать одно', '3 пробы и выбранное занятие'],
      ['Попробовать 2 направления по 3 раза и собрать отзывы 3 людей', '6 проб и 3 отзыва'],
      ['Выбрать направление и сделать в нём первый результат, который можно показать', 'Готовый результат, показанный 3 людям']],
    [['Понять, куда переходить: 3 разговора с людьми из нужной сферы', '3 разговора и выбранная сфера'],
      ['Сделать один проект в новой сфере параллельно с работой', 'Завершённый проект'],
      ['Получить первый заказ или предложение в новой сфере', '1 заказ или предложение']],
    [['Найти одну точку роста и работать над ней каждую неделю', 'Точка роста отработана 4 недели'],
      ['Сделать одно улучшение и проверить его на 5 людях', 'Улучшение и 5 отзывов'],
      ['Создать новое предложение и показать его 10 людям', 'Предложение и 10 показов']],
    [['Изучить направление и поговорить с 2 практиками', 'Изучены основы и 2 разговора'],
      ['Сделать первый учебный проект', 'Готовый учебный проект'],
      ['Сделать проект для реального человека и получить отзыв', 'Проект и отзыв']],
    ],
    [
    [['Заниматься выбранным делом 3 раза в неделю и вести дневник результатов', '12 занятий и дневник'],
      ['Сделать 3 результата в выбранном деле и показать их людям', '3 результата и 5 отзывов'],
      ['Найти первого человека, которому полезно твоё дело, и сделать для него результат', 'Готовый результат для 1 человека']],
    [['Выделить 3 часа в неделю на новое дело и вести учёт', '12 часов в новом деле'],
      ['Сделать второй проект в новой сфере и собрать портфолио', '2 проекта в портфолио'],
      ['Получить 3 заказа или собеседование в новой сфере', '3 заказа или собеседование']],
    [['Убрать одну задачу, которая тормозит рост: передать или упростить', 'Задача убрана, время освободилось'],
      ['Поднять один главный показатель своего дела', 'Показатель вырос и записан'],
      ['Запустить новое направление или продукт и получить первых клиентов', '3 первых клиента']],
    [['Практиковать новое направление 3 раза в неделю', '12 практик'],
      ['Сделать 2 проекта для реальных людей и собрать отзывы', '2 проекта и 2 отзыва'],
      ['Получить первую оплату в новом направлении', '1 оплата']],
    ],
  ],
  en: [
    [
    [['Try 3 activities that need your strength and pick one', '3 tries and one chosen activity'],
      ['Try 2 directions 3 times each and collect feedback from 3 people', '6 tries and 3 pieces of feedback'],
      ['Choose a direction and make a first result you can show', 'A finished result shown to 3 people']],
    [['Find where to move: 3 conversations with people in the field', '3 conversations and a chosen field'],
      ['Do one project in the new field alongside your job', 'A finished project'],
      ['Get a first order or offer in the new field', '1 order or offer']],
    [['Find one growth point and work on it every week', 'Growth point worked on for 4 weeks'],
      ['Make one improvement and test it with 5 people', 'An improvement and 5 pieces of feedback'],
      ['Create a new offer and show it to 10 people', 'An offer and 10 showings']],
    [['Study the direction and talk to 2 practitioners', 'Basics studied and 2 conversations'],
      ['Make a first practice project', 'A finished practice project'],
      ['Make a project for a real person and get feedback', 'A project and feedback']],
    ],
    [
    [['Do the chosen activity 3 times a week and keep a results log', '12 sessions and a log'],
      ['Make 3 results in the chosen activity and show them to people', '3 results and 5 pieces of feedback'],
      ['Find the first person your work helps and make a result for them', 'A finished result for 1 person']],
    [['Set aside 3 hours a week for the new work and track them', '12 hours in the new work'],
      ['Do a second project in the new field and build a portfolio', '2 projects in a portfolio'],
      ['Get 3 orders or an interview in the new field', '3 orders or an interview']],
    [['Remove one task that blocks growth: delegate or simplify it', 'Task removed, time freed up'],
      ['Raise one key metric of your work', 'The metric grew and is recorded'],
      ['Launch a new line or product and get first clients', '3 first clients']],
    [['Practice the new direction 3 times a week', '12 practice sessions'],
      ['Do 2 projects for real people and collect feedback', '2 projects and 2 pieces of feedback'],
      ['Get your first payment in the new direction', '1 payment']],
    ],
  ],
};

type Week = [string, string, string, string]; // [фокус недели, регулярное занятие, задача 1, задача 2]
/** Недели плана по ступеням: [ступень][ситуация] → 4 недели. */
export const WEEKS: Record<Lang, Week[][][]> = {
  ru: [
    [
    [['Исследую себя', 'Попробовать занятие, где нужна твоя сила', 'Выписать 10 занятий, где пригодится твоя сила', 'Выбрать из них 3 для проб'],
      ['Пробую', 'Проба одного из трёх занятий', 'Записать, что зарядило, а что утомило', 'Спросить одного человека, как ты выглядишь в этом деле'],
      ['Сравниваю', 'Углубиться в самое живое занятие', 'Оценить каждую пробу от 1 до 10', 'Найти человека, который уже этим занимается'],
      ['Выбираю', 'Сделать маленький результат в выбранном деле', 'Показать результат 3 людям', 'Записать решение и следующий шаг']],
    [['Определяю сферу', 'Изучать сферу, куда хочешь перейти', 'Выписать, что не устраивает в текущем деле', 'Составить список из 5 сфер под свою силу'],
      ['Разговариваю', 'Подготовка к разговору или изучение сферы', 'Найти 3 человек из нужной сферы', 'Провести первый разговор'],
      ['Пробую на практике', 'Работа над небольшим проектом в новой сфере', 'Выбрать проект на 2 недели', 'Провести ещё 2 разговора'],
      ['Закрепляю', 'Довести проект до результата', 'Показать проект людям из сферы', 'Составить план перехода на 3 месяца']],
    [['Нахожу точку роста', 'Разбор своей работы: что даёт больше всего результата', 'Записать, где ты упираешься в потолок', 'Выбрать одну точку роста'],
      ['Внедряю', 'Работа над точкой роста', 'Описать улучшение одним абзацем', 'Найти 5 человек для проверки'],
      ['Проверяю', 'Применять улучшение в работе', 'Собрать первые отзывы', 'Поправить по отзывам'],
      ['Закрепляю', 'Довести улучшение до привычки', 'Сравнить результат с началом', 'Выбрать следующую точку роста']],
    [['Изучаю', 'Изучать направление', 'Найти 3 источника: курс, книгу или канал', 'Выписать, что нужно уметь'],
      ['Учусь', 'Практика базового навыка', 'Найти 2 практиков направления', 'Задать им по 3 вопроса'],
      ['Делаю', 'Работа над первым проектом', 'Выбрать тему проекта', 'Показать черновик одному человеку'],
      ['Показываю', 'Довести проект', 'Получить отзыв', 'Решить, продолжать ли и как']],
    ],
    [
    [['Углубляюсь', 'Регулярная практика выбранного дела', 'Выбрать один навык, который подтянуть', 'Найти пример, на который равняться'],
      ['Делаю результат', 'Работа над результатом', 'Сделать первый результат', 'Показать его одному человеку'],
      ['Показываю', 'Улучшать по отзывам', 'Собрать 3 отзыва', 'Сделать второй результат'],
      ['Закрепляю', 'Довести практику до привычки', 'Сравнить с началом цикла', 'Записать, что дальше']],
    [['Освобождаю время', 'Работа в новой сфере по расписанию', 'Найти 3 часа в неделе', 'Убрать одно дело, которое крадёт время'],
      ['Собираю портфолио', 'Работа над вторым проектом', 'Описать первый проект как кейс', 'Показать кейс 3 людям'],
      ['Выхожу к людям', 'Работа над проектом и откликами', 'Откликнуться на 5 предложений', 'Попросить рекомендацию у знакомого'],
      ['Закрепляю', 'Довести проект до результата', 'Обновить план перехода', 'Записать, что дальше']],
    [['Считаю', 'Учёт времени и результатов', 'Найти задачу, которая отнимает больше всего', 'Выбрать один главный показатель'],
      ['Освобождаю', 'Работа над главным показателем', 'Передать или упростить одну задачу', 'Записать показатель на старте'],
      ['Расту', 'Действия, которые двигают показатель', 'Попробовать новый способ привлечь людей', 'Спросить 3 клиентов, за что они выбирают тебя'],
      ['Закрепляю', 'Сделать новый способ привычным', 'Сравнить показатель с началом', 'Записать, что дальше']],
    [['Практикую', 'Практика навыка', 'Найти задачу сложнее прошлой', 'Найти сообщество практиков'],
      ['Делаю для людей', 'Работа над проектом для человека', 'Найти человека, которому сделать проект', 'Договориться о сроке'],
      ['Получаю отзывы', 'Доводить проект', 'Отдать проект и получить отзыв', 'Предложить работу ещё одному человеку'],
      ['Закрепляю', 'Практика и второй проект', 'Решить, сколько стоит твоя работа', 'Записать, что дальше']],
    ],
  ],
  en: [
    [
    [['Exploring myself', 'Try an activity that needs your strength', 'List 10 activities where your strength helps', 'Pick 3 of them to try'],
      ['Trying', 'Try one of the three activities', 'Write down what charged you and what tired you', 'Ask one person how you come across doing it'],
      ['Comparing', 'Go deeper into the most alive activity', 'Rate each try from 1 to 10', 'Find someone who already does it'],
      ['Choosing', 'Make a small result in the chosen activity', 'Show the result to 3 people', 'Write down the decision and next step']],
    [['Choosing the field', 'Study the field you want to move to', 'Write down what does not suit you in your current work', 'List 5 fields that fit your strength'],
      ['Talking', 'Prepare for a conversation or study the field', 'Find 3 people in the field', 'Have the first conversation'],
      ['Trying it out', 'Work on a small project in the new field', 'Pick a 2-week project', 'Have 2 more conversations'],
      ['Locking it in', 'Bring the project to a result', 'Show the project to people in the field', 'Draft a 3-month transition plan']],
    [['Finding the growth point', 'Review your work: what brings the most results', 'Write down where you hit the ceiling', 'Pick one growth point'],
      ['Implementing', 'Work on the growth point', 'Describe the improvement in one paragraph', 'Find 5 people to test it with'],
      ['Testing', 'Apply the improvement in your work', 'Collect first feedback', 'Adjust based on feedback'],
      ['Locking it in', 'Turn the improvement into a habit', 'Compare the result with the start', 'Pick the next growth point']],
    [['Studying', 'Study the direction', 'Find 3 sources: a course, a book or a channel', 'List the skills you need'],
      ['Learning', 'Practice a basic skill', 'Find 2 practitioners in the field', 'Ask each of them 3 questions'],
      ['Doing', 'Work on the first project', 'Pick a project topic', 'Show a draft to one person'],
      ['Showing', 'Finish the project', 'Get feedback', 'Decide whether and how to continue']],
    ],
    [
    [['Going deeper', 'Regular practice of the chosen activity', 'Pick one skill to improve', 'Find an example to look up to'],
      ['Making a result', 'Work on the result', 'Make the first result', 'Show it to one person'],
      ['Showing', 'Improve based on feedback', 'Collect 3 pieces of feedback', 'Make a second result'],
      ['Locking it in', 'Turn the practice into a habit', 'Compare with the start of the cycle', 'Write down what is next']],
    [['Freeing up time', 'Scheduled work in the new field', 'Find 3 hours in your week', 'Drop one thing that steals time'],
      ['Building a portfolio', 'Work on the second project', 'Describe the first project as a case', 'Show the case to 3 people'],
      ['Going out to people', 'Work on the project and applications', 'Apply to 5 offers', 'Ask a friend for a referral'],
      ['Locking it in', 'Bring the project to a result', 'Update the transition plan', 'Write down what is next']],
    [['Measuring', 'Track time and results', 'Find the task that takes the most', 'Pick one key metric'],
      ['Freeing up', 'Work on the key metric', 'Delegate or simplify one task', 'Record the metric at the start'],
      ['Growing', 'Actions that move the metric', 'Try a new way to attract people', 'Ask 3 clients why they choose you'],
      ['Locking it in', 'Make the new way a habit', 'Compare the metric with the start', 'Write down what is next']],
    [['Practicing', 'Skill practice', 'Find a task harder than the last', 'Find a community of practitioners'],
      ['Doing it for people', 'Work on a project for a person', 'Find a person to make a project for', 'Agree on a deadline'],
      ['Getting feedback', 'Finish the project', 'Hand over the project and get feedback', 'Offer work to one more person'],
      ['Locking it in', 'Practice and a second project', 'Decide what your work is worth', 'Write down what is next']],
    ],
  ],
};

