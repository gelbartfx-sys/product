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
  { ru: ['Сила и смелость', 'В тебе много внутренней силы: ты берёшься за сложное и доводишь до результата.', 'Бери задачи, от которых другие отказываются. Движение и спорт для тебя — источник сил для всего остального.'],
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
  { ru: ['Доводить начатое до конца', 'Запала на старте много, а на финише его не хватает: дела остаются сделанными на 70%.', 'Перед новым делом закрой одно старое. Отмечай в трекере не начатое, а законченное.'],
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
    abilities: (a, b) => `Тебе легко даётся «${low(a)}», а люди уже приходят с просьбой «${low(b)}». То, за чем к тебе идут без всякой рекламы, — навык, который ты, скорее всего, недооцениваешь. На нём и построим путь.`,
    energy: (a, b) => `Силы прибавляются, ${low(a)}, а забирает их ${low(b)}. Это правило не только для отдыха: дело, где первого больше, чем второго, можно делать годами без выгорания. По нему и соберём план.`,
    values: (a, b) => `Прожить жизнь не зря для тебя значит «${a}», а видишь ты себя в роли «${low(b)}». Роль — это способ, а смысл — первое: если роль однажды перестанет радовать, смысл подскажет следующую. Цель поставим так, чтобы она работала на смысл.`,
  },
  en: {
    abilities: (a, b) => `"${a}" comes easily to you, and people already come to you for "${low(b)}". What people seek you out for without any advertising is a skill you most likely underrate. That is what we will build your path on.`,
    energy: (a, b) => `You gain strength from "${low(a)}" and lose it with "${low(b)}". This is not just about rest: work with more of the first than the second can be done for years without burning out. We will build the plan on that rule.`,
    values: (a, b) => `A life that mattered, for you, means "${a}", and you see yourself as "${low(b)}". The role is the way, the meaning comes first: if the role ever stops feeling right, the meaning will point to the next one. We will set a goal that serves the meaning.`,
  },
};

/* ---------- направление, цели и план по ситуации ---------- */

export const DIRECTION: Record<Lang, ((s: string) => string)[]> = {
  ru: [
    (s) => `Найти дело, в котором раскроется твоя сильная сторона «${s}»`,
    (s) => `Перейти к своему делу, где пригодится твоя сильная сторона «${s}»`,
    (s) => `Выйти за свой потолок, опираясь на сильную сторону «${s}»`,
    (s) => `Проверить новое направление, где работает твоя сильная сторона «${s}»`,
  ],
  en: [
    (s) => `Find work where your strength "${s}" comes alive`,
    (s) => `Move to work of your own where your strength "${s}" pays off`,
    (s) => `Break through your ceiling with your strength "${s}"`,
    (s) => `Test a new direction where your strength "${s}" works`,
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
      ['Сделать один проект в новой сфере параллельно с работой', 'Проект готов и показан 3 людям'],
      ['Получить первый заказ или предложение в новой сфере', '1 заказ или предложение']],
    [['Найти одну точку роста и работать над ней каждую неделю', '4 недели работы над точкой роста и замер «было → стало»'],
      ['Сделать одно улучшение и проверить его на 5 людях', 'Улучшение и 5 отзывов'],
      ['Создать новое предложение и показать его 10 людям', 'Предложение и 10 показов']],
    [['Изучить направление и поговорить с 2 практиками', 'Конспект основ и 2 разговора с практиками'],
      ['Сделать первый учебный проект', 'Учебный проект готов и показан 2 людям'],
      ['Сделать проект для реального человека и получить отзыв', 'Проект отдан человеку и получен 1 отзыв']],
    ],
    [
    [['Заниматься выбранным делом 3 раза в неделю и вести дневник результатов', '12 занятий и дневник'],
      ['Сделать 3 результата в выбранном деле и показать их людям', '3 результата и 5 отзывов'],
      ['Найти первого человека, которому полезно твоё дело, и сделать для него результат', 'Готовый результат для 1 человека']],
    [['Выделить 3 часа в неделю на новое дело и вести учёт', '12 часов в новом деле'],
      ['Сделать второй проект в новой сфере и собрать портфолио', '2 проекта в портфолио'],
      ['Получить 3 заказа или собеседование в новой сфере', '3 заказа или собеседование']],
    [['Убрать одну задачу, которая тормозит рост: передать или упростить', 'Задача передана или упрощена, освобождён 1 час в неделю'],
      ['Поднять один главный показатель своего дела', 'Показатель записан в начале и вырос к концу 4-й недели'],
      ['Запустить новое направление или продукт и получить первых клиентов', '3 первых клиента']],
    [['Практиковать новое направление 3 раза в неделю', '12 практик'],
      ['Сделать 2 проекта для реальных людей и собрать отзывы', '2 проекта и 2 отзыва'],
      ['Получить первую оплату в новом направлении', '1 оплата']],
    ],
    [
    [['Сделать своё дело привычкой и найти единомышленников', '4 недели практики по плану и 1 сообщество, где ты участвуешь'],
      ['Сделать 3 результата для разных людей и узнать, за что тебя ценят', '3 результата и 3 ответа «за что ценят»'],
      ['Получить первую оплату или предложение за своё дело', '1 оплата или предложение']],
    [['Выйти на 5 часов в неделю в новом деле', '20 часов в новом деле за 4 недели'],
      ['Получить 2 заказа или пройти 2 собеседования в новой сфере', '2 заказа или 2 собеседования'],
      ['Договориться о первой постоянной работе или клиенте в новой сфере', '1 договорённость о постоянной работе или клиенте']],
    [['Передать ещё одну регулярную задачу и закрепить новый распорядок', 'Задача передана, освобождено 2 часа в неделю'],
      ['Поднять второй показатель, не уронив первый', 'Оба показателя выше, чем в начале цикла'],
      ['Найти партнёра или канал, который приводит людей без твоего участия', '5 человек пришли через новый канал']],
    [['Сделать навык регулярным: практика и разбор ошибок каждую неделю', '16 практик и 4 разбора ошибок'],
      ['Сделать 3 проекта для людей и собрать портфолио', '3 проекта в портфолио'],
      ['Получить 3 оплаты в новом направлении', '3 оплаты']],
    ],
    [
    [['Собрать свою историю за 3 месяца и решить, куда дальше', 'Записанная история и план на 3 месяца'],
      ['Запустить регулярный формат: результат для людей каждую неделю', '4 результата подряд, по одному в неделю'],
      ['Получить 3 оплаты или постоянного клиента за своё дело', '3 оплаты или 1 постоянный клиент']],
    [['Составить план перехода и проверить его с людьми из сферы', 'План перехода, обсуждённый с 2 людьми из сферы'],
      ['Получать заказы в новой сфере каждую неделю', 'Заказ или оплата 3 недели подряд'],
      ['Перейти: новое дело занимает больше времени, чем старое', 'Неделя, где новое дело заняло больше часов, чем старое']],
    [['Описать своё дело как систему и передать одну задачу по инструкции', 'Карта процессов и 1 задача, переданная по инструкции'],
      ['Улучшить своё предложение и проверить его на 10 людях', 'Новое предложение и 10 ответов'],
      ['Запустить продукт для новой аудитории', '5 человек из новой аудитории воспользовались']],
    [['Найти наставника или сообщество и получить разбор своей работы', '2 разбора от опытных практиков'],
      ['Выбрать узкую специализацию и сделать в ней 2 проекта', 'Специализация и 2 проекта в ней'],
      ['Получить постоянного клиента или работу в новом направлении', '1 постоянный клиент или предложение работы']],
    ],
  ],
  en: [
    [
    [['Try 3 activities that need your strength and pick one', '3 tries and one chosen activity'],
      ['Try 2 directions 3 times each and collect feedback from 3 people', '6 tries and 3 pieces of feedback'],
      ['Choose a direction and make a first result you can show', 'A finished result shown to 3 people']],
    [['Find where to move: 3 conversations with people in the field', '3 conversations and a chosen field'],
      ['Do one project in the new field alongside your job', 'The project is done and shown to 3 people'],
      ['Get a first order or offer in the new field', '1 order or offer']],
    [['Find one growth point and work on it every week', '4 weeks on the growth point and a before/after check'],
      ['Make one improvement and test it with 5 people', 'An improvement and 5 pieces of feedback'],
      ['Create a new offer and show it to 10 people', 'An offer and 10 showings']],
    [['Study the direction and talk to 2 practitioners', 'Notes on the basics and 2 talks with practitioners'],
      ['Make a first practice project', 'The practice project is done and shown to 2 people'],
      ['Make a project for a real person and get feedback', 'The project is handed over and 1 piece of feedback received']],
    ],
    [
    [['Do the chosen activity 3 times a week and keep a results log', '12 sessions and a log'],
      ['Make 3 results in the chosen activity and show them to people', '3 results and 5 pieces of feedback'],
      ['Find the first person your work helps and make a result for them', 'A finished result for 1 person']],
    [['Set aside 3 hours a week for the new work and track them', '12 hours in the new work'],
      ['Do a second project in the new field and build a portfolio', '2 projects in a portfolio'],
      ['Get 3 orders or an interview in the new field', '3 orders or an interview']],
    [['Remove one task that blocks growth: delegate or simplify it', 'The task is delegated or simplified, 1 hour a week freed'],
      ['Raise one key metric of your work', 'The metric is recorded at the start and higher by the end of week 4'],
      ['Launch a new line or product and get first clients', '3 first clients']],
    [['Practice the new direction 3 times a week', '12 practice sessions'],
      ['Do 2 projects for real people and collect feedback', '2 projects and 2 pieces of feedback'],
      ['Get your first payment in the new direction', '1 payment']],
    ],
    [
    [['Make your work a habit and find like-minded people', '4 weeks of practice by plan and 1 community you take part in'],
      ['Make 3 results for different people and learn what they value you for', '3 results and 3 answers on what they value'],
      ['Get your first payment or offer for your work', '1 payment or offer']],
    [['Reach 5 hours a week in the new work', '20 hours in the new work over 4 weeks'],
      ['Get 2 orders or go through 2 interviews in the new field', '2 orders or 2 interviews'],
      ['Agree on your first steady job or client in the new field', '1 agreement on a steady job or client']],
    [['Hand off one more regular task and settle into the new routine', 'The task is handed off, 2 hours a week freed'],
      ['Raise a second metric without dropping the first', 'Both metrics higher than at the start of the cycle'],
      ['Find a partner or channel that brings people without you', '5 people came through the new channel']],
    [['Make the skill regular: practice and review mistakes every week', '16 practice sessions and 4 mistake reviews'],
      ['Do 3 projects for people and build a portfolio', '3 projects in the portfolio'],
      ['Get 3 payments in the new direction', '3 payments']],
    ],
    [
    [['Write down your 3-month story and decide where next', 'A written story and a 3-month plan'],
      ['Launch a regular format: a result for people every week', '4 results in a row, one a week'],
      ['Get 3 payments or a steady client for your work', '3 payments or 1 steady client']],
    [['Draft a transition plan and test it with people in the field', 'A transition plan discussed with 2 people in the field'],
      ['Get orders in the new field every week', 'An order or payment 3 weeks in a row'],
      ['Make the switch: the new work takes more time than the old', 'A week where the new work took more hours than the old']],
    [['Describe your work as a system and hand off one task by instructions', 'A process map and 1 task handed off by instructions'],
      ['Improve your offer and test it with 10 people', 'A new offer and 10 responses'],
      ['Launch a product for a new audience', '5 people from the new audience used it']],
    [['Find a mentor or community and get your work reviewed', '2 reviews from experienced practitioners'],
      ['Choose a narrow specialty and do 2 projects in it', 'A specialty and 2 projects in it'],
      ['Get a steady client or a job in the new direction', '1 steady client or job offer']],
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
    [
    [['Закрепляю ритм', 'Регулярная практика выбранного дела', 'Расписать практику на 4 недели', 'Найти сообщество по своему делу'],
      ['Делаю для людей', 'Работа над результатом для человека', 'Найти 3 человек, которым полезно твоё дело', 'Сделать первый результат'],
      ['Узнаю ценность', 'Улучшать по ответам людей', 'Спросить 3 человек, за что они ценят результат', 'Предложить своё дело за оплату'],
      ['Подвожу итог', 'Довести результат до готового', 'Записать, что изменилось за цикл', 'Проверить критерий цели']],
    [['Расширяю время', 'Работа в новой сфере по расписанию', 'Найти ещё 2 часа в неделе', 'Договориться с близкими о времени'],
      ['Выхожу на рынок', 'Работа над портфолио и откликами', 'Обновить описание себя и кейсы', 'Откликнуться на 7 предложений'],
      ['Прохожу разговоры', 'Подготовка к собеседованиям или заказам', 'Провести 2 разговора о работе', 'Записать, что спрашивали и что ты ответил'],
      ['Договариваюсь', 'Работа над заказом или тестовым заданием', 'Выбрать лучшее предложение', 'Проверить критерий цели']],
    [['Освобождаю ещё', 'Учёт времени и задач', 'Найти вторую задачу, которую можно передать', 'Написать к ней инструкцию'],
      ['Передаю', 'Работа над вторым показателем', 'Передать или автоматизировать задачу', 'Записать второй показатель на старте'],
      ['Ищу канал', 'Действия, которые двигают оба показателя', 'Найти 3 партнёров или канала для людей', 'Договориться с одним о пробе'],
      ['Закрепляю', 'Сделать новый распорядок привычным', 'Сравнить показатели с началом', 'Проверить критерий цели']],
    [['Ставлю практику', 'Практика навыка', 'Расписать практику на 4 недели', 'Найти задачу на ступень сложнее'],
      ['Разбираю ошибки', 'Практика и разбор', 'Записать 3 типичные ошибки', 'Спросить практика, как он их обходит'],
      ['Делаю для людей', 'Работа над проектом для человека', 'Найти 2 человек для проектов', 'Отдать первый проект и получить отзыв'],
      ['Подвожу итог', 'Практика и портфолио', 'Собрать работы в портфолио', 'Проверить критерий цели']],
    ],
    [
    [['Смотрю назад', 'Регулярная практика дела', 'Выписать, что получилось за 3 месяца', 'Выписать, что не получилось и почему'],
      ['Выбираю формат', 'Работа над регулярным форматом', 'Выбрать формат: результат для людей каждую неделю', 'Найти первых 3 участников'],
      ['Запускаю', 'Первые выпуски формата', 'Сделать и показать 2 выпуска', 'Собрать отзывы'],
      ['Решаю, куда дальше', 'Довести формат до привычки', 'Составить план на 3 месяца', 'Проверить критерий цели']],
    [['Проверяю план', 'Работа в новом деле', 'Составить план перехода по шагам', 'Обсудить план с 2 людьми из сферы'],
      ['Ищу постоянное', 'Работа и поиск постоянного заказа', 'Выписать, где берут людей на постоянной основе', 'Откликнуться на 5 таких предложений'],
      ['Укрепляюсь', 'Работа над заказами', 'Попросить отзыв у каждого заказчика', 'Предложить продолжение одному из них'],
      ['Перехожу', 'Новое дело по расписанию', 'Сравнить часы в новом и старом деле', 'Проверить критерий цели']],
    [['Описываю систему', 'Разбор своего дела по процессам', 'Нарисовать карту процессов', 'Отметить, что может делать другой'],
      ['Пишу инструкции', 'Работа над инструкциями', 'Описать одну задачу так, чтобы её сделал другой', 'Найти, кому её передать'],
      ['Улучшаю предложение', 'Работа над новым предложением', 'Описать улучшенное предложение', 'Показать его 10 людям'],
      ['Закрепляю', 'Сделать систему привычной', 'Сравнить время и показатели с началом', 'Проверить критерий цели']],
    [['Ищу опору', 'Практика навыка', 'Найти наставника или сильное сообщество', 'Подготовить работу на разбор'],
      ['Получаю разбор', 'Практика по итогам разбора', 'Получить разбор от опытного практика', 'Записать 3 главных вывода'],
      ['Сужаю фокус', 'Работа в выбранной специализации', 'Выбрать узкую специализацию', 'Сделать в ней первый проект'],
      ['Делаю второй', 'Работа над вторым проектом', 'Показать оба проекта людям', 'Проверить критерий цели']],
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
    [
    [['Setting the rhythm', 'Regular practice of the chosen activity', 'Schedule practice for 4 weeks', 'Find a community around your work'],
      ['Doing it for people', 'Work on a result for a person', 'Find 3 people your work helps', 'Make the first result'],
      ['Learning the value', 'Improve based on what people say', 'Ask 3 people what they value in the result', 'Offer your work for payment'],
      ['Wrapping up', 'Bring the result to done', 'Write down what changed over the cycle', 'Check the goal criterion']],
    [['Making more time', 'Scheduled work in the new field', 'Find 2 more hours in your week', 'Agree on the time with the people close to you'],
      ['Going to market', 'Work on the portfolio and applications', 'Update your profile and cases', 'Apply to 7 offers'],
      ['Having the talks', 'Prepare for interviews or orders', 'Have 2 work conversations', 'Write down what they asked and what you answered'],
      ['Closing the deal', 'Work on an order or a test task', 'Pick the best offer', 'Check the goal criterion']],
    [['Freeing up more', 'Track time and tasks', 'Find a second task you can hand off', 'Write instructions for it'],
      ['Handing off', 'Work on the second metric', 'Hand off or automate the task', 'Record the second metric at the start'],
      ['Finding a channel', 'Actions that move both metrics', 'Find 3 partners or channels for people', 'Agree on a trial with one of them'],
      ['Locking it in', 'Make the new routine a habit', 'Compare the metrics with the start', 'Check the goal criterion']],
    [['Setting up practice', 'Skill practice', 'Schedule practice for 4 weeks', 'Find a task one step harder'],
      ['Reviewing mistakes', 'Practice and review', 'Write down 3 typical mistakes', 'Ask a practitioner how they avoid them'],
      ['Doing it for people', 'Work on a project for a person', 'Find 2 people for projects', 'Hand over the first project and get feedback'],
      ['Wrapping up', 'Practice and portfolio', 'Gather your work into a portfolio', 'Check the goal criterion']],
    ],
    [
    [['Looking back', 'Regular practice of your work', 'Write down what worked over 3 months', 'Write down what did not and why'],
      ['Choosing a format', 'Work on a regular format', 'Pick a format: a result for people every week', 'Find the first 3 participants'],
      ['Launching', 'The first issues of the format', 'Make and show 2 issues', 'Collect feedback'],
      ['Deciding what is next', 'Turn the format into a habit', 'Draft a 3-month plan', 'Check the goal criterion']],
    [['Testing the plan', 'Work in the new field', 'Draft a step-by-step transition plan', 'Discuss the plan with 2 people in the field'],
      ['Looking for steady work', 'Work and search for a steady order', 'List where people are hired on a steady basis', 'Apply to 5 such offers'],
      ['Getting stronger', 'Work on orders', 'Ask every client for feedback', 'Offer one of them a follow-up'],
      ['Making the switch', 'Scheduled work in the new field', 'Compare hours in the new and old work', 'Check the goal criterion']],
    [['Describing the system', 'Break your work into processes', 'Draw a process map', 'Mark what someone else could do'],
      ['Writing instructions', 'Work on instructions', 'Describe one task so someone else can do it', 'Find who to hand it to'],
      ['Improving the offer', 'Work on the new offer', 'Describe the improved offer', 'Show it to 10 people'],
      ['Locking it in', 'Make the system a habit', 'Compare time and metrics with the start', 'Check the goal criterion']],
    [['Finding support', 'Skill practice', 'Find a mentor or a strong community', 'Prepare a piece of work for review'],
      ['Getting a review', 'Practice based on the review', 'Get a review from an experienced practitioner', 'Write down the 3 main takeaways'],
      ['Narrowing the focus', 'Work in the chosen specialty', 'Choose a narrow specialty', 'Do the first project in it'],
      ['Doing the second', 'Work on the second project', 'Show both projects to people', 'Check the goal criterion']],
    ],
  ],
};


/* ---------- как выполнить задачу: руководство, которое открывается по касанию ---------- */

export type TaskKind =
  | 'list' | 'choose' | 'record' | 'ask' | 'find' | 'talk' | 'show'
  | 'compare' | 'make' | 'plan' | 'time' | 'outreach' | 'learn' | 'check';

/**
 * Вид каждой задачи плана — по тем же индексам, что WEEKS: [ступень][ситуация][неделя] → [задача 1, задача 2].
 * Вторая задача 4-й недели всегда «проверить критерий цели».
 */
export const TASK_KINDS: [TaskKind, TaskKind][][][] = [
  [
    [['list', 'choose'], ['record', 'ask'], ['compare', 'find'], ['show', 'check']],
    [['record', 'list'], ['find', 'talk'], ['choose', 'talk'], ['show', 'check']],
    [['record', 'choose'], ['plan', 'find'], ['ask', 'make'], ['compare', 'check']],
    [['learn', 'list'], ['find', 'talk'], ['choose', 'show'], ['ask', 'check']],
  ],
  [
    [['choose', 'learn'], ['make', 'show'], ['ask', 'make'], ['compare', 'check']],
    [['time', 'time'], ['plan', 'show'], ['outreach', 'talk'], ['plan', 'check']],
    [['time', 'choose'], ['time', 'record'], ['outreach', 'ask'], ['compare', 'check']],
    [['learn', 'find'], ['find', 'talk'], ['show', 'outreach'], ['plan', 'check']],
  ],
  [
    [['plan', 'find'], ['find', 'make'], ['ask', 'outreach'], ['record', 'check']],
    [['time', 'talk'], ['plan', 'outreach'], ['talk', 'record'], ['choose', 'check']],
    [['time', 'plan'], ['time', 'record'], ['find', 'talk'], ['compare', 'check']],
    [['plan', 'choose'], ['record', 'ask'], ['find', 'show'], ['show', 'check']],
  ],
  [
    [['record', 'record'], ['choose', 'find'], ['make', 'ask'], ['plan', 'check']],
    [['plan', 'talk'], ['list', 'outreach'], ['ask', 'outreach'], ['compare', 'check']],
    [['plan', 'record'], ['plan', 'find'], ['make', 'outreach'], ['compare', 'check']],
    [['find', 'make'], ['ask', 'record'], ['choose', 'make'], ['show', 'check']],
  ],
];

export interface Guide { why: string; steps: string[]; tip: string; minutes: number }
type GuideTpl = Omit<Guide, 'minutes'> & { minutes: number | null };

/** Подстановки: {strength} — главная сильная сторона, {criterion} — критерий цели, {session} — занятие недели. */
export const GUIDES: Record<Lang, Record<TaskKind | 'session', GuideTpl>> = {
  ru: {
    session: {
      why: 'Регулярное занятие — основа цели: небольшими шагами, но каждый раз.',
      steps: ['Первые 2 минуты реши, что именно сделаешь сегодня.', 'Основное время: {session}.', 'Последние 2 минуты запиши одну мысль: что получилось и что прибавило сил.'],
      tip: 'Нет сил на всё занятие — сделай хотя бы 5 минут. Серия важнее объёма.',
      minutes: null,
    },
    list: {
      why: 'Сначала нужен широкий выбор: из длинного списка легче найти своё, чем угадать с первого раза.',
      steps: ['Поставь таймер на 15 минут и пиши всё подряд, не оценивая. Сейчас важно количество.', 'Застрял — вспомни, за что тебя благодарили, что делаешь без усилий, чем занимался бы бесплатно.', 'Добавь пару смелых вариантов, которые кажутся «не для тебя».', 'В конце отметь 2–3 пункта, от которых появляется интерес.'],
      tip: 'Держи в голове свою сильную сторону «{strength}» и спрашивай себя, где она пригодилась бы.',
      minutes: 15,
    },
    choose: {
      why: 'Выбор превращает идеи в действие: пока всё открыто, сил хватает только на раздумья.',
      steps: ['Перечитай варианты и вычеркни те, что не тянут совсем.', 'Оставшиеся проверь двумя вопросами: интересно ли мне это и можно ли попробовать за неделю.', 'Выбери то, где оба ответа «да». Колеблешься между двумя — бери то, что проще начать.', 'Запиши выбор одной фразой и почему именно он.'],
      tip: 'Выбор не навсегда: это проба на ближайшие недели, поменять её можно на недельной отметке.',
      minutes: 10,
    },
    record: {
      why: 'Записанное наблюдение — это факт, на который можно опереться, а не смутное ощущение.',
      steps: ['Открой заметки и пройдись по последним дням по порядку.', 'Пиши коротко и конкретно: что делал и что было после — прилив сил или усталость.', 'Ищи повторения: то, что встречается дважды и чаще, — сигнал.', 'Закончи одной фразой: «Главное, что я вижу: …».'],
      tip: 'Записывай сразу, пока свежо: через день детали стираются.',
      minutes: 10,
    },
    ask: {
      why: 'Взгляд со стороны показывает то, чего не видно изнутри: и сильные стороны, и слепые зоны.',
      steps: ['Выбери человека, который видел тебя в деле и скажет честно.', 'Задай конкретный вопрос, а не «как тебе?»: «Что у меня получилось лучше всего? Что стоит улучшить в первую очередь?»', 'Слушай и записывай, не спорь и не оправдывайся: сейчас ты собираешь сведения.', 'Поблагодари и выпиши одну мысль, которую возьмёшь в работу.'],
      tip: 'Проще всего спросить сообщением: в переписке людям легче ответить честно.',
      minutes: 15,
    },
    find: {
      why: 'Нужные люди сокращают путь: один разговор с тем, кто уже прошёл дорогу, заменяет недели поиска.',
      steps: ['Начни с ближнего круга: спроси знакомых, кто этим занимается или знает такого человека.', 'Загляни в профильные чаты, каналы и сообщества: там люди открыты к общению.', 'Собери контакты в одном месте с пометкой, чем человек может помочь.', 'Первому из списка напиши коротко: кто ты и о чём хочешь спросить.'],
      tip: 'Попросить 15 минут разговора — нормально: многим приятно поделиться опытом.',
      minutes: 20,
    },
    talk: {
      why: 'Живой разговор даёт то, чего нет в статьях: как всё устроено на самом деле.',
      steps: ['Подготовь три вопроса: что нравится в этом деле, что в нём сложно, с чего стоит начать новичку.', 'Договорись о времени и предупреди, что разговор займёт 15–20 минут.', 'Больше слушай и уточняй: «А как именно?»', 'Сразу после разговора запиши три главные мысли и поблагодари человека.'],
      tip: 'В конце спроси: «Кого ещё мне стоит расспросить?» — так один разговор ведёт к следующему.',
      minutes: 25,
    },
    show: {
      why: 'Показ проверяет идею реальностью: отклик людей точнее любых догадок.',
      steps: ['Подготовь результат так, чтобы его можно было понять за минуту: фото, ссылка или пара фраз.', 'Отправь тем, чьё мнение важно, и попроси ответить на один вопрос.', 'Не жди идеала: показывать черновик — нормально и полезно.', 'Запиши реакции дословно: что понравилось, что вызвало вопросы.'],
      tip: 'Волнение перед показом значит, что дело для тебя важно. Начни с самого доброжелательного человека.',
      minutes: 15,
    },
    compare: {
      why: 'Сравнение показывает реальный сдвиг и даёт честную опору для следующего решения.',
      steps: ['Найди записи с начала: с чем ты стартовал, какие были цифры и ощущения.', 'Опиши, что есть сейчас, так же конкретно.', 'Отметь, что изменилось, что осталось прежним и почему.', 'Сделай вывод одной фразой: что продолжать, а что поменять.'],
      tip: 'Маленький сдвиг — тоже результат. Замечай его, а не только большие перемены.',
      minutes: 15,
    },
    make: {
      why: 'Готовый результат, даже маленький, двигает дальше, чем идеальный план.',
      steps: ['Определи самый маленький законченный вариант результата, который можно сделать сегодня.', 'Поставь таймер и работай без отвлечений: телефон — в другую комнату.', 'Доведи до конца, даже если выходит неидеально.', 'Сохрани результат и отметь, что получилось лучше, чем ожидалось.'],
      tip: 'Опирайся на свою сильную сторону «{strength}»: делай так, как удобно именно тебе.',
      minutes: 30,
    },
    plan: {
      why: 'Ясное описание на бумаге превращает намерение в шаги, которые можно сделать.',
      steps: ['Опиши одним предложением, к чему хочешь прийти.', 'Разбей это на 3–5 шагов с примерными сроками.', 'Для первого шага назови день, когда начнёшь.', 'Отметь, что может помешать, и как ты это обойдёшь.'],
      tip: 'Хороший план помещается на один экран. Длиннее — упрости.',
      minutes: 20,
    },
    time: {
      why: 'Время на своё дело не появляется само — его освобождают.',
      steps: ['Посмотри на прошлую неделю: куда ушло время и что было лишним.', 'Найди 1–2 дела, которые можно убрать, сократить или передать.', 'Поставь освободившиеся часы в календарь как встречу с собой.', 'Если нужно, предупреди близких, чтобы это время не трогали.'],
      tip: 'Короткий регулярный отрезок лучше редкого длинного.',
      minutes: 15,
    },
    outreach: {
      why: 'Предложения приходят к тем, кто заявляет о себе: каждый отклик — шанс и опыт.',
      steps: ['Выбери, куда обращаться: объявления, знакомые, сообщества.', 'Подготовь короткий текст о себе: что умеешь и чем полезен, 3–4 предложения.', 'Отправь сразу в несколько мест, подстраивая первую фразу под каждое.', 'Запиши, куда отправлено, и через 3 дня напомни о себе.'],
      tip: 'Отказ — ответ на конкретное предложение, а не оценка тебя. Считай отклики, а не отказы.',
      minutes: 25,
    },
    learn: {
      why: 'Хороший источник экономит месяцы проб и ошибок.',
      steps: ['Ищи то, что советуют практики, а не реклама: спроси в сообществе или у знакомых.', 'Полистай каждый вариант 5 минут: понятно ли объясняют, есть ли практика.', 'Оставь лучший и запиши, с чего начнёшь.', 'Назначь время для первого занятия.'],
      tip: 'Одного хорошего источника, пройденного до конца, достаточно. Не собирай коллекцию.',
      minutes: 20,
    },
    check: {
      why: 'Это финиш цикла: здесь видно, достигнута ли цель и что дальше.',
      steps: ['Вспомни критерий цели: {criterion}.', 'Честно сравни с тем, что есть сейчас: да, частично или пока нет.', 'Запиши, что помогло и что мешало.', 'Подумай, какой будет следующая цель.'],
      tip: 'Любой итог полезен: даже «пока нет» подсказывает, что подстроить в следующем цикле.',
      minutes: 15,
    },
  },
  en: {
    session: {
      why: 'The regular session is the backbone of the goal: small steps, but every time.',
      steps: ['First 2 minutes: decide exactly what you will do today.', 'Main time: {session}.', 'Last 2 minutes: write down one thought: what worked and what gave you strength.'],
      tip: 'No strength for the whole session? Do at least 5 minutes. The streak matters more than the volume.',
      minutes: null,
    },
    list: {
      why: 'You need a wide choice first: it is easier to find yours in a long list than to guess the first time.',
      steps: ['Set a 15-minute timer and write everything down without judging. Quantity matters now.', 'Stuck? Recall what people thank you for, what you do effortlessly, what you would do for free.', 'Add a couple of bold options that feel "not for you".', 'At the end, mark the 2–3 items that spark interest.'],
      tip: 'Keep your strength "{strength}" in mind and ask where it would help.',
      minutes: 15,
    },
    choose: {
      why: 'Choosing turns ideas into action: while everything is open, all your strength goes into thinking.',
      steps: ['Reread the options and cross out the ones that do not pull you at all.', 'Check the rest with two questions: does this interest me, and can I try it within a week?', 'Pick the one with two yeses. Torn between two? Take the easier one to start.', 'Write the choice in one sentence and why it is this one.'],
      tip: 'The choice is not forever: it is a trial for the coming weeks, and you can change it at the weekly check-in.',
      minutes: 10,
    },
    record: {
      why: 'A written observation is a fact you can lean on, not a vague feeling.',
      steps: ['Open your notes and go through the last few days in order.', 'Write short and specific: what you did and what came after: a lift or tiredness.', 'Look for repeats: anything that shows up twice or more is a signal.', 'Finish with one line: "The main thing I see: …".'],
      tip: 'Write it down right away while it is fresh: details fade within a day.',
      minutes: 10,
    },
    ask: {
      why: 'An outside view shows what you cannot see from inside: strengths and blind spots alike.',
      steps: ['Pick someone who has seen you in action and will be honest.', 'Ask a specific question, not "what do you think?": "What did I do best? What should I improve first?"', 'Listen and take notes; do not argue or justify yourself: you are gathering information.', 'Say thanks and write down one idea you will put to work.'],
      tip: 'The easiest way is to ask in a message: people find it easier to be honest in writing.',
      minutes: 15,
    },
    find: {
      why: 'The right people shorten the path: one talk with someone who has walked it replaces weeks of searching.',
      steps: ['Start with your circle: ask friends who does this or knows someone who does.', 'Check relevant chats, channels and communities: people there are open to talk.', 'Keep the contacts in one place with a note on how each person can help.', 'Message the first one briefly: who you are and what you would like to ask.'],
      tip: 'Asking for 15 minutes of someone\'s time is normal: many people enjoy sharing their experience.',
      minutes: 20,
    },
    talk: {
      why: 'A live conversation gives you what articles do not: how things really work.',
      steps: ['Prepare three questions: what they enjoy about it, what is hard, where a beginner should start.', 'Agree on a time and mention it will take 15–20 minutes.', 'Listen more and ask follow-ups: "How exactly?"', 'Right after, write down three key takeaways and thank the person.'],
      tip: 'At the end ask: "Who else should I talk to?" — one conversation leads to the next.',
      minutes: 25,
    },
    show: {
      why: 'Showing tests the idea against reality: people\'s response is more accurate than any guess.',
      steps: ['Prepare the result so it can be understood in a minute: a photo, a link or a couple of sentences.', 'Send it to people whose opinion matters and ask them one question.', 'Do not wait for perfect: showing a draft is normal and useful.', 'Write down reactions word for word: what they liked, what raised questions.'],
      tip: 'Nerves before showing mean the work matters to you. Start with the friendliest person.',
      minutes: 15,
    },
    compare: {
      why: 'Comparing shows the real shift and gives an honest footing for the next decision.',
      steps: ['Find your notes from the start: where you began, what the numbers and feelings were.', 'Describe where you are now just as specifically.', 'Note what changed, what stayed the same and why.', 'Draw a one-line conclusion: what to keep doing and what to change.'],
      tip: 'A small shift is a result too. Notice it, not just the big changes.',
      minutes: 15,
    },
    make: {
      why: 'A finished result, even a small one, moves you further than a perfect plan.',
      steps: ['Define the smallest complete version of the result you can make today.', 'Set a timer and work without distractions: phone in another room.', 'Finish it, even if it is not perfect.', 'Save the result and note what turned out better than expected.'],
      tip: 'Lean on your strength "{strength}": do it the way that suits you.',
      minutes: 30,
    },
    plan: {
      why: 'A clear description on paper turns an intention into steps you can take.',
      steps: ['Describe in one sentence where you want to get to.', 'Break it into 3–5 steps with rough dates.', 'For the first step, name the day you will start.', 'Note what might get in the way and how you will get around it.'],
      tip: 'A good plan fits on one screen. Longer? Simplify.',
      minutes: 20,
    },
    time: {
      why: 'Time for your own work does not appear by itself: you free it up.',
      steps: ['Look at last week: where the time went and what was unnecessary.', 'Find 1–2 things you can drop, shorten or hand off.', 'Put the freed hours in your calendar as a meeting with yourself.', 'If needed, let the people close to you know not to take that time.'],
      tip: 'A short regular slot beats a rare long one.',
      minutes: 15,
    },
    outreach: {
      why: 'Offers come to those who put themselves out there: every application is a chance and experience.',
      steps: ['Choose where to reach out: listings, friends, communities.', 'Prepare a short text about yourself: what you can do and how you help, 3–4 sentences.', 'Send it to several places at once, tailoring the first line to each.', 'Note where it went, and follow up in 3 days.'],
      tip: 'A no is an answer to a specific offer, not a judgment of you. Count the replies, not the refusals.',
      minutes: 25,
    },
    learn: {
      why: 'A good source saves months of trial and error.',
      steps: ['Look for what practitioners recommend, not ads: ask in a community or among friends.', 'Skim each option for 5 minutes: is it clear, is there practice?', 'Keep the best one and note where you will start.', 'Schedule your first session.'],
      tip: 'One good source finished to the end is enough. Do not collect them.',
      minutes: 20,
    },
    check: {
      why: 'This is the finish of the cycle: here you see whether the goal is reached and what is next.',
      steps: ['Recall the goal criterion: {criterion}.', 'Compare honestly with where you are now: yes, partly or not yet.', 'Write down what helped and what got in the way.', 'Think about what the next goal will be.'],
      tip: 'Any outcome is useful: even "not yet" shows what to adjust in the next cycle.',
      minutes: 15,
    },
  },
};

/** Руководство к задаче с подстановками. */
export function guideFor(kind: TaskKind | 'session', lang: Lang, v: { strength: string; criterion: string; session: string; minutes: number }): Guide {
  const g = GUIDES[lang][kind];
  const fill = (s: string) => s.replace('{strength}', v.strength).replace('{criterion}', v.criterion).replace('{session}', v.session);
  return { why: g.why, steps: g.steps.map(fill), tip: fill(g.tip), minutes: g.minutes ?? v.minutes };
}
