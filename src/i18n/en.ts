/**
 * Строки интерфейса — английская локаль. Полный список того, что переведено
 * где и что остаётся русским намеренно, — в шапке ru.ts; здесь не повторяется,
 * чтобы два описания одного и того же не разъехались (ровно это и случилось
 * с прежней шапкой этого файла: она уверяла, что контент заданий русский,
 * ещё месяц после того, как все четыре пака были переведены целиком, и внешний
 * разбор приложения принял комментарий за состояние продукта).
 *
 * Английский тут не догоняющий: initialLocale() отдаёт 'en' всем, у кого
 * браузер не русский, — то есть это первая локаль для случайного посетителя.
 */
const langGenitive = (track: 'sql' | 'model' | 'python' | 'domain') => (track === 'python' ? 'Python' : 'SQL');

/** См. комментарий в ru.ts: одни границы периода на две подписи, тире здесь другое. */
const periodRange = (from: string, to: string) => `${from} – ${to}`;

/** См. комментарий в ru.ts: форма слова зависит от числа, поэтому число форматируется здесь. */
const rowCount = (n: number) => `${n.toLocaleString('en-US')} ${n === 1 ? 'row' : 'rows'}`;

export const en = {
  app: {
    name: 'Quaera',
    /** См. комментарий в ru.ts: вкладка — последнее русское место в английском интерфейсе. */
    documentTitle: 'Quaera: a data analyst trainer',
    back: 'Back',
    viewSettingsAria: 'Settings: account, font size, theme, language',
    exitHint: 'Press back again to exit',
    onThisPage: 'On this page',
    streakSuffix: (days: number) => `${days}-day streak`,
  },
  welcome: {
    headline: 'An analytics trainer: the query runs, the answer is checked against the data',
    stats: (tasks: number, tracks: number) => [
      `${tasks} ${tasks === 1 ? 'task' : 'tasks'}`,
      `${tracks} ${tracks === 1 ? 'track' : 'tracks'}`,
      'no sign-up',
      'works offline',
    ],
    showcase: {
      tab: 'a task from the SQL track',
      query: 'Query',
      result: 'Returned',
      fixed: 'Fixed',
      matches: 'matches the reference',
      note: 'Real output of the checker: this is how the trainer answers this mistake.',
      aria: 'Example: a wrong query, the checker explaining the mistake, and the fixed query',
    },
    body:
      "An FMCG and OTC-pharma trainer built on a realistic business dataset: a fictional distributor. Four tracks work through it: analytics as a profession, SQL, pandas, the data model. The tasks are the ones an analyst actually gets: find where a brand's distribution went, work out a warehouse overstock, explain a seasonal sales dip.",
    proofPoints: [
      {
        title: 'Your code actually runs',
        body: 'On your phone and offline: the query goes against real data, and what gets compared is what it returned, not how it was written.',
      },
      {
        /** См. комментарий в ru.ts: «build conditions» — слово автора, не читателя. */
        title: 'The writeup is checked like code',
        body: "If a number or a conclusion in a task's writeup drifts from the dataset, an automated check catches it.",
      },
      {
        title: 'One dataset, four tracks',
        body: 'The same case is worked through with a query, a dataframe, and a measure, and the answers have to agree.',
      },
    ],
    chainTitle: 'From question to decision',
    chainIntro: 'The same path for every business case, and each step has its own track.',
    chainSteps: ['business question', 'requirements', 'metric', 'data', 'analysis', 'model', 'insight', 'decision'],
    /** См. комментарий в ru.ts: вход от вопроса пришедшего, а не от названия раздела. */
    sandboxLink: 'Just try a query → Sandbox',
  },
  /** См. комментарий в ru.ts: боковая навигация существует только на десктопе. */
  nav: {
    ariaLabel: 'Sections',
    sectionsLabel: 'Learning',
    tracksLabel: 'Tracks',
    mapChip: 'Map',
    mapChipAria: 'Data map: the process from start to finish, roles on each layer',
    home: 'Home',
    /** См. комментарий в ru.ts: порядок пунктов повторяет порядок намерений. */
    story: 'Story line',
    storyMode: 'Story mode',
    reference: 'Reference',
    sandbox: 'Sandbox',
    data: 'Data',
    /** См. комментарий в ru.ts: пункт живёт в подвале меню, а не первым в «Обучении». */
    intro: 'What analytics is',
    career: 'Path to a role',
    onboarding: 'Where to start',
    about: 'About',
    account: 'Account and data',
    /** См. комментарий в ru.ts: подпись называет состояние, а не требует действия. */
    accountSignedOut: 'On this device only',
    trackProgress: (solved: number, total: number) => `${solved} / ${total}`,
    guide: 'How Quaera works',
    familyTitle: 'More in Quaera',
    familyModel: 'Model: database design',
    familyFlow: 'Flow: BPMN processes',
    familyPandas: 'Pandas: a Colab notebook',
    familyLab: 'Lab: SQL on your own files',
    familyLabKaiyo: 'Lab: Kaiyo tables',
    familyModelKaiyo: 'Model: Kaiyo star schema',
    familyFlowKaiyo: 'Flow: an order at Kaiyo',
    familyNameLab: 'Lab',
    familyNameModel: 'Model',
    familyNameFlow: 'Flow',
    familyNamePandas: 'Pandas',
    familyDescLab: 'SQL and Python on practice datasets and your own files, all in the browser',
    familyDescModel: 'Database design: from a sketch on the board to CREATE TABLE',
    familyDescFlow: 'A process in BPMN: who does what and where time is lost',
    familyDescPandas: 'Python (pandas) in Colab: 137 tasks on cloud data',
    familyWhoLab: 'data analyst, BI analyst',
    familyWhoModel: 'data engineer, data architect',
    familyWhoFlow: 'business analyst',
    familyWhoPandas: 'data analyst',
  },
  guide: {
    title: 'How Quaera works',
    lead: 'Five doors: pick the one that fits you',
    close: 'Close',
    show: 'Show me',
    later: 'Not now',
    never: 'Do not show again',
    inviteLine: 'Five ways in: roles, a live case, theory, practice, a hands-on build. A 30-second tour.',
    tourBtn: 'Show me step by step',
    stepOf: (n: number, total: number) => `${n} of ${total}`,
    next: 'Next',
    skip: 'Skip',
    done: 'Done',
    doors: {
      map: {
        situation: 'I do not get what an analyst does',
        where: 'The data path from source to decision, and the seven roles on it',
        btn: 'Open the map',
      },
      story: {
        situation: 'I want a live case',
        where: 'Five days at Kaiyo: brief, tasks, a takeaway for your manager',
        btn: 'Start the week',
      },
      tracks: {
        situation: 'I want to brush up on theory',
        where: 'SQL, Python (pandas), data modeling and BI, the profession: short lessons and tasks',
        btn: 'Go to tracks',
      },
      build: {
        situation: 'I want to build it all myself',
        where: 'From a file to a dashboard in Lab: cleaning, a model, tiles and an answer to the stakeholder',
        btn: 'Build it in Lab',
      },
      family: {
        situation: 'I want hands-on practice',
        where: 'Lab, Model, Flow, Pandas: your own data, schemas, processes, Colab',
        btn: 'Go to tools',
      },
    },
  },
  tracks: {
    ariaLabel: 'Tracks',
    readyBadge: (n: number) => `${n} tasks`,
    draftBadge: 'coming soon',
    names: {
      sql: 'SQL for analysts',
      domain: 'Analytics as a profession',
      python: 'Python for analysts (pandas)',
      model: 'Data model and BI',
    } as Record<'sql' | 'model' | 'python' | 'domain', string>,
    chainStage: {
      domain: 'question → requirements → metric · insight → decision',
      sql: 'data',
      python: 'analysis',
      model: 'model',
    } as Record<'sql' | 'model' | 'python' | 'domain', string>,
    solvedOf: (solved: number, total: number) => `${solved} / ${total} solved`,
    continueBtn: 'Continue →',
    startBtn: 'Start →',
    openBtn: 'Open skill map →',
    /** См. комментарий в ru.ts: метка ставится по Executor.runsCode, не по режиму задания. */
    runsCodeBadge: 'the code runs',
    recommendedBadge: 'start here',
    /** См. комментарий в ru.ts: укорочено, чтобы уместиться в 4 строки на 375px. */
    recommendedNote:
      'Not sure where to begin? Start with SQL: almost every analyst posting asks for it, it opens with no extra download, and the answer is checked against the result of your query. The other three tracks are open from the start, in any order.',
  },
  home: {
    introLink: 'New to data work? What the job is → 3 min',
    dueLabel: 'due for review',
    solvedLabel: 'solved',
    /**
     * Число сюда не подставляется, хотя и приходит аргументом: экран рисует
     * его крупно строкой выше (см. startedCount в Home). Прежняя редакция
     * повторяла его в подписи, и по-английски плитка читалась «3 / 3 of 16
     * topics started» — в русской такой ошибки не было.
     */
    startedOf: (_started: number, total: number) => `of ${total} topics started`,
    startBtnResume: 'Review and continue',
    startBtnBegin: 'Start session',
    resumeBtn: 'Back to your session',
    resumeNote: (step: string) => `Left unfinished: ${step.toLowerCase()}. Everything you did is still there.`,
    newSessionLink: 'or start a new session',
    newSessionNote: 'it replaces the unfinished one',
    loading: 'Loading data…',
    loadingRuntime: 'Loading Python with pandas…',
    loadingRuntimeNote: 'Downloaded once, then served from device cache and works offline.',
    loadingRuntimeCached: 'Starting Python from the device cache…',
    loadingRuntimeCachedNote: 'The files are already on your device; no internet needed.',
    heroNote:
      'Up to 5 tasks, 7–10 minutes. New techniques are introduced with a card before the first task. Your queries run against 2.5 years of FMCG and OTC-pharma distributor data.',
    heroNoteNoCode:
      "Up to 5 tasks, 7–10 minutes. New topics are introduced with a card before the first task. No code to write here: each task is a real situation where you pick a decision and see why the others don't hold up.",
    /** См. комментарий в ru.ts: видна только pandas без единого повторения в SQL. */
    pandasSqlNote: "This track is written as a continuation of SQL, and you haven't started that track yet: some explanations lean on things you haven't seen.",
    /** См. комментарий в ru.ts: подпись называет то, что меряется, а не долю сделанного. */
    overallProgressLabel: 'Memory strength in this track',
    /** См. комментарий в ru.ts: объяснение жило в `title=`, то есть на телефоне не жило вовсе. */
    overallProgressHint:
      'This is not the share of tasks solved: the bar grows as you come back to a topic over days and weeks, so one evening cannot fill it. A low number early on is by design.',
    skillMapTitle: 'Skill map',
    skipSchemaNote: 'Only reading data, not creating tables? You can skip this topic.',
    skipSchemaBtn: (title: string) => `Start with "${title}"`,
    /** См. комментарий в ru.ts: пройденные вехи целиком, из будущих только следующая. */
    milestoneNext: (title: string, n: number) => `Next: ${title}, ${n} ${n === 1 ? 'task' : 'tasks'} to go`,
    milestoneTag: 'Milestone',
    /** См. комментарий в ru.ts: подпись свёрнутой группы уровня. */
    tierSummary: (started: number, total: number) =>
      `${total} ${total === 1 ? 'topic' : 'topics'} · ${started} started`,
    /** См. комментарий в ru.ts: совет по порядку, а не запрет — карта открыта для любой темы. */
    unlockedAfter: (prereqs: string) => `Usually taken after: ${prereqs}`,
    /** Только значение — правило переехало в видимую overallProgressHint, см. ru.ts. */
    masteryAria: (pct: number) => `Memory strength: ${pct}%`,
    referenceBtn: 'Reference',
    sandboxBtn: 'Sandbox',
    schemaBtn: 'Data schema',
    spine: {
      frameKicker: 'Story mode',
      frameWhat: "One work week, one case: from the director's question to a letter to your manager.",
      weekOf: (n: number, total: number) => `Week ${n} of ${total}`,
      asks: (who: string) => `${who} asks`,
      dayAria: (n: number, state: 'done' | 'now' | 'ahead') =>
        `Day ${n}, ${state === 'done' ? 'done' : state === 'now' ? 'current' : 'ahead'}`,
      continueBtn: (step: string) => `Continue: ${step}`,
      startBtn: (step: string) => `Start: ${step}`,
      minutes: (n: number) => `~${n} min`,
      stepResume: (label: string) => `session, ${label.toLowerCase()}`,
      stepDayOne: 'day 1, the client brief',
      stepLayer: (layer: string, skill: string | null) => (skill ? `${layer}, ${skill}` : layer),
      introLead: 'New to data work?',
      introLink: 'What the job is → 3 min',
      storyContinueDay: (day: number) => `Resume the case: day ${day}`,
      storyDone: 'Open the letter to your manager',
      mapKicker: 'Data path',
      mapHere: 'you are here',
      layerState: { done: 'done', next: 'next', ahead: 'later' } as Record<'done' | 'next' | 'ahead', string>,
      mapOpen: 'Open the map',
      mapTrace: 'Walk the data path, 10 minutes',
      mapBuild: 'Build this path by hand in Lab, 40 minutes',
      toolsLabel: 'Tools here:',
      layerTools: {
        sources: 'ERP, CRM, Excel exports',
        bronze: 'Data Factory or Airflow, a data lake or Fabric Lakehouse',
        silver: 'Power Query or Dataflow Gen2, SQL, pandas',
        gold: 'warehouse SQL, dbt, a semantic model',
        serve: 'Power BI, Tableau',
        meeting: 'the report, a one-page memo',
      } as Record<string, string>,
      actionsLabel: 'What to do on this layer',
      actTopic: (title: string) => `Topic: ${title}`,
      actMapOnly: 'Open this layer on the map',
      actLab: 'Practice in Lab',
      actModel: 'Model it in Model',
      actFlow: 'Draw it in Flow',
      actBuild: 'Build it by hand in Lab',
      circleLearn: 'learn',
      circlePractice: 'practice',
      circleApply: 'apply',
      nowTitle: 'Where you are now',
      nowTopic: 'Topic now',
      nowTopicNone: 'not started yet',
      nowNoneHint: 'Pick a track or press Continue.',
      nowNext: 'Up next',
      nowOf: (done: number, total: number) => `${done} of ${total} tasks`,
      nowStrength: (track: string, pct: number) => `Retention, ${track}`,
      nowGoal: (role: string, met: number, total: number) => `${role}: ${met} of ${total} targets`,
      nowPickRole: 'Pick a role',
      reviewBtn: (n: number) => `Review ${n}`,
      reviewHint: 'due for review',
      tracksTitle: 'Tracks',
      tileOf: (solved: number, total: number) => `${solved} of ${total}`,
      tileStart: (topic: string) => `Start: ${topic}`,
      tileContinue: (topic: string) => `Next: ${topic}`,
      tileOpen: 'Open the track',
      tileTopics: (n: number) => `${n} ${n === 1 ? 'topic' : 'topics'}`,
      tileLearn: { domain: 'Read business and metrics', sql: 'SELECT, JOIN, window functions', python: 'Tables, grouping, pivots', model: 'Star schema, measures, report' } as Record<'sql' | 'model' | 'python' | 'domain', string>,
      letterTitle: 'Letter to your manager',
      letterShort: 'Letter',
      letterLocked: 'locked',
      letterAria: (open: boolean): string => (open ? 'Letter to your manager, open' : 'Letter to your manager, locked: opens after the Lab answer or day five'),
      /** Week 1 picture on the home frame (weeks 2-5: storyMode.weekScene). */
      sceneDesk: 'A morning office: a dark monitor, a notebook, a badge on a lanyard and a coffee cup on the desk; a city and Tokyo Tower outside the window.',
      linksLabel: 'Reference and tools',
      backToHome: '← Back to home',
      trackScreenKicker: 'Track',
    },
    draftNote: 'The skill graph is already designed; tasks will land in one of the upcoming sprints.',
    accountStatusSignedIn: (email: string) => `Progress is saved to ${email}`,
    accountStatusSignedOut: 'Progress is only on this device',
    accountStatusSignInBtn: 'Sign in',
    oldDomainNotice: 'The trainer moved to quaera.app. This link still works, but the new address is easier to remember.',
    oldDomainNoticeBtn: 'Go to quaera.app',
  },
  consent: {
    title: 'Python engine download needed',
    body: (mb: number) =>
      `Pandas tasks run right in the browser, and that needs a Python runtime with pandas, about ${mb} MB. Downloaded once, then served from the device cache; offline works just like the other tracks.`,
    note: 'Wi-Fi is best: on mobile data this is a noticeable chunk of traffic.',
    confirmBtn: 'Download and continue',
    /** См. комментарий в ru.ts: отказ должен быть таким же явным действием, как согласие. */
    laterBtn: 'Later',
    deferredNote:
      'The engine is not downloaded, so pandas code cannot run yet. The skill map and the reference work without it.',
    resumeBtn: (mb: number) => `Download the Python engine (~${mb} MB)`,
  },
  about: {
    title: 'About the trainer',
    entryLink: "What's in the trainer and how it works →",
    tracksStatLabel: 'tracks',
    skillsStatLabel: 'skills',
    tasksStatLabel: 'tasks',
    /** См. комментарий в ru.ts: заявленный вслух потолок честнее умолчания. */
    audienceTitle: 'Who this is for, and how far it goes',
    audienceWhoLabel: 'Who it suits',
    audienceWhoBody:
      "Anyone already working with data or heading that way: a product or commercial analyst, a reporting specialist, a finance person tired of waiting on someone else's export. There is no syntax-for-its-own-sake here: every task grew out of a question analysts get asked.",
    audienceStartLabel: 'Where it starts',
    audienceStartBody:
      'From zero on every track: SQL opens with SELECT, pandas with what a DataFrame even is, the data model with why a star schema exists at all. No prior knowledge assumed, with one exception: parts of pandas are explained through their SQL counterpart further in.',
    audienceCeilingLabel: 'Where it gets you',
    audienceCeilingBody:
      'To a confident mid-level: window functions with frames, CTEs and query decomposition, filter context and time intelligence in DAX, reshaping data in pandas. That is the level at which an analyst closes most business requests without handing them onward.',
    audienceVerbsLabel: 'In five verbs',
    audienceVerbsBody:
      'Ask: turning "build me a dashboard" into a question with a defined metric. Explore: reading tables, grain, keys, and what is missing before trusting a number. Analyse: testing a hypothesis through SQL, pandas or DAX. Explain: what the data actually shows versus what you assumed. Recommend: choosing between actions and saying why the others do not hold. That is what the five-week campaign gets you to.',
    audienceNotLabel: 'What is not here',
    audienceNotBody:
      'Database administration, query plan tuning, data engineering, and machine learning. Those are adjacent professions: they begin where this trainer ends, and promising them in passing would be a lie.',
    /** См. комментарий в ru.ts: карточка решений и их цены, а не свойств. */
    whyTitle: 'Why it is built this way',
    whyGenreBody:
      'This is not a course, and the difference is one of genre rather than size. A course walks you through a syllabus, sets the pace and eventually ends, and the reason to come back ends with it. A trainer leads nowhere: it does not know your schedule, checks nothing on your behalf and hands out no certificate. It is for people who are past watching and need to practise: regularly, in short sessions, over months. That is why there are no videos here, no lectures, no cohort and no deadline. What there is: tasks on real data, and an explanation of why your answer differed from the reference one.',
    whyAccountBody:
      'Signing in is not required, and that was decided before the first line of code rather than arrived at by accident. It came at a real price. The author sees none of your steps, neither the task where you got stuck nor how many people reached the end, and hears about it only when someone writes in. In exchange the whole trainer lives on your device: it works on a plane and in the metro, it cannot leak data it never receives, and it does not charge you an email address for the right to practise. An account arrived later and stayed optional, and it solves exactly one problem: keeping progress in sync between your phone and your laptop.',
    structureTitle: 'Structure',
    structureIntro: (skills: number, tasks: number) =>
      `Right now the tracks add up to ${skills} skills and ${tasks} tasks. The numbers grow with every sprint, and the counter on each track tile is always accurate.`,
    howTitle: 'How it works',
    howSrs:
      "The system decides on its own what to show: a new topic or one that's due for review. The interval is assigned to the skill, not the task, so if you just worked through one window-function problem, what comes back isn't that same task but a different one on the same technique. It guards against the illusion of understanding: remembering the wording of a task isn't the same as remembering the technique.",
    howModes:
      'Three input modes for different circumstances: predict the result (readable one-handed on the go), fill in the gaps in a query (an intermediate step), write it from scratch (for the desk). The same skill moves through all three as you master it.',
    howData:
      "The dataset is 156,000 rows over two and a half years, with a few dozen storylines beyond the ones already named above: a new SKU's rollout, a promo that cannibalised its own category, sell-in and sell-out drifting apart. Every skill is trained on its own concrete situation, not an abstract example.",
    privacyTitle: 'Privacy',
    /**
     * См. довод в ru.ts: здесь краткий ответ, подробный — на «Аккаунте
     * и данных» (account.dataTitle). Разделение вынужденное дважды:
     * полный текст ломает балансир about-columns, и он же отвечает
     * на вопросы, которые задают у кнопки входа, а она на том экране.
     */
    privacyBody:
      'The account is optional: without one the trainer works in full and offline, and all your progress stays in this browser. There is no analytics here, no visit counters and no ads, and not one query you write ever leaves the device, with an account or without one. If you do sign in, what goes to the server is your progress and your Google account email; exactly what, where to, and how to remove it is spelled out under Account and data.',
    /** См. довод в ru.ts: ссылка стоит под «Приватностью» и называет действия, а не раздел. */
    accountLink: 'Sign-in, backup and reset →',
    /** См. комментарий в ru.ts: карточка видна только когда beforeinstallprompt пришёл. */
    installTitle: 'Install the app',
    installBody:
      'You can install the trainer on your device like a regular app: its own icon, its own entry in the app list, no browser tabs around it.',
    installBtn: 'Install',
    /** См. комментарий в ru.ts. */
    updateTitle: 'Updates',
    updateBody:
      'The app updates itself when it finds a new version. After a release, the new version shows up within a few minutes: GitHub Pages keeps files cached for up to 10 minutes.',
    updateBtn: 'Check for updates',
    updateChecking: 'Checking…',
    updateLatest: 'You have the latest version.',
    updateInstalling: 'A new version was found, the page is about to reload.',
    updateFailed: 'Could not check: you are probably offline. Try again when you are back online.',
    updateDev: 'Updates work only in the published version, not in the development server.',
    authorTitle: 'Author and licence',
    authorBody:
      'Quaera was built by Stanislav Sidorovich, an analyst who made this trainer first of all to keep their own SQL, Power BI and Python in working shape. If you found an error in a task, disagree with an explanation, or just want to get in touch, both links below work.',
    linkedinBtn: "Author's LinkedIn",
    repoBtn: 'Source code on GitHub',
    licenseBody:
      'The application code is under Apache-2.0. The learning content (tasks, explanations, technique cards, the dataset storylines) is under CC BY-NC-SA 4.0: you may reuse it with attribution to the author, for non-commercial purposes, and keeping the same licence on anything derived from it.',
    /** См. комментарий в ru.ts и в App.tsx: страница `?overview` для рассылки, ссылка тихая и последняя на экране. */
    overviewLink: 'Printable page: Quaera at a glance →',
    tracksWhyTitle: 'Why these tracks, in this order',
    /** См. комментарий в ru.ts: единственное место, где цепочка объяснена прозой, а не нарисована. */
    chainBody:
      'Every working task travels the same path, drawn above. The tools cover the middle; the path breaks at its ends, and the start is the more dangerous of the two: a misread question yields a flawlessly computed wrong answer, and no later step will catch it, because every one of them adds up perfectly. The middle has something to check it against: the query result is visible at once. The ends are checked only by the questions you ask the person who requested the work.',
    tracksWhyBody:
      "The tracks run in the order of learning. SQL comes first: it is where data is pulled from a source system, it is asked for most often, and it shows a result from the very first task. Then pandas, for the transforms and analysis that go beyond what a single query comfortably expresses. Then data modeling and BI: a BI model is built on top of data that has already been extracted and shaped, and modeling it before that exists would put the roof on before the walls. The profession track comes last, because it covers what people trip on once the syntax is already there. The order of the work itself is different: it is drawn above and begins with the question from the requester, so the profession track can be opened earlier, alongside SQL.",
  },
  /** См. комментарий в ru.ts: свой экран, потому что здесь не читают, а делают. */
  account: {
    title: 'Account and data',
    /** См. довод в ru.ts: заголовок карточки называет пользу, а не механику. */
    syncTitle: 'Your progress on every device',
    syncBody:
      'Signing in ties your progress to your Google account: sessions from your phone and your laptop merge into one, and clearing site data stops being the end of the story.',
    /** Три факта у кнопки входа: каждый подтверждён кодом (sync/client.ts: только signInWithOAuth google; см. dataServerBody). */
    signInFacts: [
      'Signing in is optional: everything in the trainer works without it.',
      'Without it your progress stays on this device. Signing in only carries it over to a second one.',
      'Sign-in goes through Google only: you type your password on a Google page, and it never reaches the trainer. The server stores your progress and your email, and the code you write never leaves the tab.',
    ],
    signInBtn: 'Sign in with Google',
    signOutBtn: 'Sign out',
    signedInAs: (email: string) => `Signed in as ${email}`,
    syncing: 'Merging progress…',
    synced: 'Progress merged and saved',
    /** См. довод в ru.ts: отказ сети не потеря, и текст обязан это сказать. */
    syncError: 'Could not reach the server. Your progress is saved on this device, and we will try again later',
    signInError: 'Could not start sign-in. Check your connection and try again',
    /** См. довод в ru.ts: текст называет границу удаления, а не только последствие. */
    deleteTitle: 'Delete account',
    deleteBody:
      'Your Google account is unlinked from the trainer, and the server copy of your progress goes with it. Practice on this device stays: deleting removes what sits on the server, not what is in the browser. For the local copy there is the reset in the card below.',
    deleteBtn: 'Delete account',
    deleteConfirm: 'Delete the account for good? The server copy cannot be brought back, and signing in again means starting a new account from scratch.',
    deleteConfirmBtn: 'Yes, delete',
    deleteCancelBtn: 'Cancel',
    deleting: 'Deleting the account…',
    deleteDone: 'Account deleted. Your progress on this device is still here',
    deleteError: 'Could not delete the account. Check your connection and try again',
    /** См. довод в ru.ts: обратное действие, своя карточка. */
    guestTitle: 'Guest preview',
    guestBody:
      'Show the trainer the way a brand new visitor sees it: the campaign from day one, every counter at zero, without opening a separate window and without touching your own progress. It only affects this tab: your sign-in and your progress on this device and in the cloud stay untouched, and anything done during the preview disappears with the tab.',
    guestEnableBtn: 'Show as a new visitor',
    guestActiveNote: 'Guest preview is on in this tab. Nothing done right now will be saved.',
    guestExitBtn: 'Back to my progress',
    backupTitle: 'Backup',
    backupBody:
      'Without signing in, progress lives only in this browser: clearing site data, reinstalling the app, or switching phones wipes it with no way back. The file is a safeguard that works without an account too.',
    exportBtn: 'Download progress file',
    importBtn: 'Load progress from file',
    importSuccess: 'Progress loaded from file',
    importError: "Doesn't look like a Quaera progress file. Check you picked the right one",
    /** См. комментарий в ru.ts: текст называет обе границы, что исчезнет и что останется. */
    resetTitle: 'Reset progress',
    resetBody:
      'Start from a clean slate: the streak, the review history and every solved-task mark go away, and so does an unfinished session. Sandbox scripts, settings and the Python runtime you already downloaded stay where they are, so there are no 52 MB to fetch again. A reset cannot be undone, so download the progress file first.',
    resetBtn: 'Reset progress',
    resetConfirm: 'Reset for good? The only way back is the progress file.',
    resetConfirmBtn: 'Yes, reset',
    resetCancelBtn: 'Cancel',
    resetDone: 'Progress reset',
    /*
     * См. развёрнутый довод в ru.ts: три вещи обязаны быть сказаны
     * до нажатия, потому что разрешение необратимо из приложения.
     * Тире не ставить — бюджет en.ts нулевой (test:prose-en).
     */
    pushTitle: 'Review reminders',
    pushBody:
      'The review schedule is built on coming back after days and weeks, and so far the only nudge was the number on the app icon, which you can see only while the app is open. A reminder arrives when topics come due and the app is closed. No account is needed: what goes to the server is the address your browser issued for this device plus a timestamp saying when to wake it, not your topics, answers or progress.',
    pushExample: 'It looks like this: "Time to review. 3 topics are due. A session takes 7 to 10 minutes."',
    pushEnableBtn: 'Turn on reminders',
    pushDisableBtn: 'Turn off reminders',
    pushOn: 'Reminders are on for this device',
    pushOnNote:
      'You will get at most one reminder at a time: the next one is scheduled only when you open the app again.',
    pushDenied:
      'Notifications are blocked for this site in your browser. The app cannot ask again; the permission comes back only through the site settings in your browser.',
    pushUnsupported: 'This browser cannot deliver notifications to a closed app.',
    pushIosNote:
      'On iPhone and iPad notifications work only in an app added to the Home Screen: open Share, then Add to Home Screen, launch Quaera from there and come back to this page.',
    pushFailed: 'Could not turn reminders on. Check your connection and try again',
    /**
     * См. развёрнутый довод в ru.ts: четыре подраздела на четыре вопроса,
     * каждый задаётся до нажатия кнопки входа. Правило письма оттуда же:
     * гейта у этой прозы нет, поэтому каждое утверждение проверяемо
     * по репозиторию. Тире не ставить вовсе — бюджет en.ts нулевой
     * (test:prose-en).
     */
    dataTitle: 'What happens to your data',
    dataDeviceTitle: 'What stays on the device',
    dataDeviceBody:
      'Progress, an unfinished session, saved sandbox scripts, settings and the Python runtime you downloaded are all kept by the browser itself. Answers are checked in the same place: both SQL and pandas run inside this tab, so not one query you write ever leaves the device, with an account or without one.',
    dataServerTitle: 'What goes to the server if you sign in',
    dataServerBody:
      'One row: that same progress file, meaning skills, review intervals and marks for the tasks you solved. Next to it the sign-in machinery keeps your Google account email and its identifier, because without them there is no telling whose progress this is. The database is Supabase, on a server in Frankfurt. From Google the trainer asks for the email and nothing else: no contacts, no drive, no other access; your password is typed on a Google page and never reaches this one.',
    dataNoneTitle: 'What is not here',
    dataNoneBody:
      'No analytics, no visit counters, no ads, no tracking pixels: not a single one, and the source code shows it. Three outside addresses appear in the code, and all three are the sign-in server, the GitHub repository and the author’s LinkedIn. The page pulls no fonts and no scripts from elsewhere, sets no cookies of its own, and the running app contains no language model at all: an answer is compared against the reference result, not against an AI.',
    dataKeepTitle: 'How long it is kept, and how to remove it',
    dataKeepBody:
      'The row on the server lives until you delete it: the Delete account button removes the sign-in record, and the progress goes with it, at once and with no way back. The local copy goes with a reset or by clearing site data. And two honest boundaries: the access rules close your row to other learners but not to whoever owns the database, which is how any hosting works and cannot be undone from here; and the server takes no backups at all, so the safeguard against loss is the progress file, not the server copy.',
    mapTitle: 'Where your data lives',
    mapDeviceTitle: 'This browser',
    mapDeviceItems: [
      'progress and an unfinished session',
      'saved sandbox scripts',
      'settings',
      'the downloaded Python runtime',
    ],
    mapDeviceRun: 'Queries and code run right here and go nowhere',
    mapLink: 'only if you sign in · one row',
    mapServerTitle: 'Supabase, Frankfurt',
    mapServerItems: ['the progress row: skills, intervals, solved tasks', 'your Google account email and ID'],
    mapNone: 'Not here at all: analytics, visit counters, ads, a language model',
    mapSignedIn: 'You are signed in: progress from this device goes into that row',
    mapSignedOut: 'You are not signed in: nothing leaves this device',
  },
  /**
   * См. комментарий в ru.ts: онбординг ничего не пересказывает, он выбирает
   * и советует. Английская версия здесь не догоняющий перевод — initialLocale()
   * отдаёт en всем, у кого браузер не русский, и на этот экран приходит
   * прежде всего случайный посетитель с LinkedIn.
   */
  onboarding: {
    title: 'Where to start',
    entryLink: 'First time here? Where to start →',
    mapHint:
      'Not sure which role suits you, or how work with data fits together? Start with the data map: it shows the path from source files to the meeting where the decision is made.',
    mapLink: 'Open the data map →',
    intro:
      "The trainer doesn't march you down a single road: the tracks are independent, a session assembles itself, and the order is yours to pick. But freedom only helps once it's clear what you're choosing between. This page is about that choice: how the four tools differ and when each one is cheaper, what pace to work at, and what isn't here even though the job will ask for it.",

    toolsTitle: 'Four tools, and how to choose between them',
    toolsIntro:
      "The tracks are named after tools, but they all teach the same thing: a working question can almost always be answered several ways, and picking the way is a skill in itself. One and the same case, brand «Nettora»'s revenue falling by almost half, is worked through on all four tracks, because the data is the same and the answers have to agree. When they don't, it isn't that \"the tools count differently\": it's that someone made a mistake.",
    toolsWhenLabel: 'When this is your tool',
    /** См. довод у toolsCostLabel в ru.ts: подпись про отказы, а не про цену. */
    toolsCostLabel: 'Where it lets you down',
    toolsWhen: {
      domain:
        "Before everything else. Before counting sales you have to know whose: shipments to the distributor or sales at the till, before discounts or after. This track isn't about a tool: it's about what the number you computed means and who needs it.",
      sql:
        "The answer is needed once and the data sits in a database. Pull, join, group: the shortest path from question to numbers, and the first line of requirements in analyst job ads.",
      python:
        "A calculation that takes several steps (intermediate states, branching, statistics), which is exactly where a single query stops being comfortable. The result stays an object in memory you can keep working with.",
      model:
        "The same number is needed every day and under different slices. You build the model once, and from then on the report recalculates itself, with no new query for each new question.",
    } as Record<'sql' | 'model' | 'python' | 'domain', string>,
    /** См. комментарий в ru.ts: код и пояснения к нему живут в content/tools-compare.json, здесь только облицовка. */
    compareTitle: 'One question, three answers',
    compareIntro:
      'Here is the same task in three tools. The thing to watch is not the syntax but what turned out to be the essential part of each answer.',
    compareQuestionLabel: 'Question',
    compareRunnable: 'runs in the trainer',
    compareNotRunnable: 'cannot be run',
    compareFooter:
      'The build executes the first two fragments and checks their results against each other: had they disagreed, this page would not have built. For the third there is nothing to check against, and that is exactly the difference between the tools worth knowing in advance.',
    compareResultLabel: 'SQL and pandas returned the same table',
    compareBriefTitle: 'One dataset, three tools',
    compareBriefIntro:
      'One question to the dataset, written three ways. The build really runs the SQL query and the pandas code and checks them against each other, which is why there is a single table below them.',
    toolsCost: {
      domain:
        'Not a line of code, and no automatic checking: no engine will confirm that a judgement about the business is right. Everything expressible as a number is reconciled against the dataset, but a conclusion stays a conclusion.',
      sql:
        "A mistake in SQL rarely breaks the query. More often it runs without a single complaint and returns the wrong thing. And dialects diverge: a technique is worth remembering together with the engine it works on.",
      python:
        'The data is held in memory in full, so on large extracts it hits the limits of the machine long before a database would. This is a tool for exploration and one-off calculations, not for a report people open every day.',
      model:
        'DAX outside a model is meaningless: the formula leans on the relationships between tables. And the model itself is not free: an extra relationship or an extra high-cardinality column slows the report down.',
    } as Record<'sql' | 'model' | 'python' | 'domain', string>,

    stepsTitle: 'How to work through it',
    stepsIntro:
      "None of this is required: any step can be skipped, and the trainer imposes no gates. It's the order that saves time, not a condition of entry.",
    steps: [
      {
        title: "Start with whatever is on fire",
        /* См. комментарий в ru.ts: шаг советует, а не пересказывает about.audienceStartBody и about.chainBody. */
        body: 'There are no formal prerequisites between tracks: nothing is locked, and any of them is a valid start. One caveat: pandas is written as a continuation of SQL, so you can work through it without SQL, but a good part of the explanations rest on the comparison and will pass you by. If nothing is on fire, take them in the order they are listed above: it follows the path from question to decision.',
      },
      {
        title: "Read the track's intro",
        body: "Five fields: what it is, where it comes up on the job, the main idea, what the track doesn't give you, and how it connects to the others. Two minutes of reading settles the \"why am I doing this\" question that otherwise catches up with you around task ten.",
      },
      {
        title: 'A session is up to five tasks, 7–10 minutes',
        body: "That's how long attention holds for working through an explanation rather than scrolling past it. More in one evening is not better: the system brings a topic back when it's due, so there's no point grinding the same one now.",
      },
      {
        title: 'Forgot a technique? Open the reference',
        body: "Every technique is there with its minimal form, a worked example and the mistake people usually make, and the example runs right inside the card. Looking it up mid-session isn't cheating: on the job you open the documentation too.",
      },
      {
        title: 'Test your own hunch in the sandbox',
        body: "Free mode on the same data: any query, no task and no hints, with a list of questions beside it for when you have nothing to ask. It's the one place in the trainer where the answer is checked against nothing, so check it yourself.",
      },
      {
        title: 'Come back tomorrow',
        body: 'The "memory strength" bar grows from returning to a topic across days, not from how much you cleared in one evening. One evening cannot fill it, by design: three short days do more than one long one.',
      },
    ],
    /** См. довод в ru.ts: приватность и бэкап сказаны на «О тренажёре», здесь — что делать. */
    stepsNote:
      'If you switch devices or clear site data, sign in with Google or download the progress file from the Account and data page: without one of the two it will not survive the move.',
    /** См. комментарий в ru.ts: не пересказываем механику, только называем адрес действия. */
    installNote:
      'You can install the trainer as an app from the About page, and download the Python runtime for offline pandas ahead of time, on the Python track itself, without waiting for the first task.',

    extraTitle: 'What to learn elsewhere',
    extraIntro:
      "The trainer covers four tools and a way of thinking around them, and an analyst's job is not exhausted by that. An honest list of what isn't here: first the gaps next door, the ones you'll be asked about in the same role, then the adjacent professions this trainer does not lead to.",
    /** См. комментарий в ru.ts: зона без описаний, она нужна ради границы, а не содержимого. */
    extraInsideLabel: 'The trainer covers',
    extraNearLabel: "Next door: asked for on the job, absent here",
    extraNear: [
      {
        title: 'Python as a language',
        body: 'The pandas track is not "Python from scratch": it is about dataframes and is built on comparison with SQL. Functions, loops, working with files, virtual environments and pip stay outside the boundary, and without them you cannot assemble anything more complex than a single table.',
      },
      {
        title: 'Spreadsheets',
        body: 'Excel and Google Sheets are the language everyone else uses to talk to an analyst. Pivot tables and a cleanly formatted extract come up more often at work than window functions, and neither appears here at all.',
      },
      {
        title: 'Power BI by hand',
        body: "On the model track you read finished measures and predict their result, but you never write one: the DAX engine is closed and does not port to a browser. Install Power BI Desktop and build a model on your own data: mistakes in relationships and in filter direction only become visible by hand.",
      },
      {
        title: 'Statistics',
        body: 'Significance, confidence intervals, outliers, A/B tests: none of it is in the trainer yet, and BI and DA interviews ask about it. The place to start is not the formulas but the question "is this difference distinguishable from noise at all?"',
      },
      {
        title: 'Visualisation',
        body: 'Results here are shown as a table and a simple chart, but choosing the form, the scale and the labels is a craft of its own. A mistake there is not in the number: the number is right, and what people read off it is not.',
      },
    ],
    extraAdjacentLabel: 'Adjacent professions: this trainer does not lead there',
    extraAdjacent: [
      {
        title: 'Database administration and query plans',
        body: 'Indexes, execution plans, server tuning. It helps an analyst to understand why a query takes twenty minutes, but fixing it is other people with other instruments.',
      },
      {
        title: 'Data engineering',
        body: 'Pipelines, orchestration, warehouse layers. The analyst consumes that layer; building it is a separate profession with a separate toolkit.',
      },
      {
        title: 'Machine learning',
        body: 'Features, models, quality metrics. A neighbouring road from the same junction: the maths partly overlaps, the day-to-day work does not.',
      },
    ],
    /* См. комментарий в ru.ts: не повтор хвоста about.audienceNotBody, а ответ на вопрос «что с этим списком делать». */
    extraClosing:
      'The list is not a curriculum: close these gaps one at a time, and when the work runs into them. Otherwise it turns into a permanent "let me prepare first". And the two lists are not equally expensive: what sits next door is learned on top of what you already have, while an adjacent profession is a door you open deliberately.',

    startBtn: 'Pick a track and begin →',
  },
  trackIntro: {
    entryLink: 'About this track →',
    whatTitle: 'What this is',
    whereTitle: 'Where it comes up on the job',
    ideaTitle: 'The main idea',
    limitsTitle: "What it doesn't give you",
    bridgeTitle: 'How it connects to the other tracks',
    /** См. комментарий в ru.ts. */
    sampleTitle: 'What a task looks like',
    startBtn: 'Start session',
    skipBtn: 'Skip',
  },
  reference: {
    title: 'Reference',
    intro:
      'For each technique: why it matters on the job, the minimal way to write it, a worked example, and a common mistake. Both queries can be run right in the card.',
    introNoCode:
      "For each topic: why it matters on the job, what it's made of, a worked example, and a common mistake. Nothing to run here: the examples show situations, not code.",
    notSeen: 'Not covered yet',
    openBtn: 'open',
    nextBtn: 'next',
    emptyNote: "Technique cards will appear together with this track's tasks.",
    trackFilterAria: 'Track',
    searchPlaceholder: 'Search techniques…',
    searchAria: 'Search the reference',
    noResults: (query: string) => `Nothing found for "${query}"`,
  },
  /** См. комментарий в ru.ts: экран без эталона, весь блок написан вокруг двух рисков — пустого поля и ложной уверенности. */
  sandbox: {
    title: 'Sandbox',
    intro:
      'Free mode: any query against the same "Kaiyo Trading" data, with no task, no hints and no reference answer. The schema is one click away; results come as a table or a chart.',
    envLabel: 'Environment',
    envSql: 'SQL',
    envPython: 'Python (pandas)',
    runBtn: 'Run',
    running: 'Running…',
    clearBtn: 'Clear',
    errorTitle: 'Execution failed',
    emptyResult: 'Results will show up here. Hit Run: nothing can break, the data is read-only.',
    disclaimerTitle: 'Nothing here checks your answer',
    disclaimerBody:
      '"The query ran" is not the same as "the number is right". The engine will report a syntax error, but it stays silent when a join has multiplied your rows and tripled the total, or when you have averaged something that was already an average. This is the only place in the trainer where a discrepancy is caught by neither a reference answer nor a writeup: check the result yourself, against the order of magnitude, a control total, a second way of counting.',
    /** См. комментарий в ru.ts: «что тут вообще есть» — вопрос более ранний, чем «что спросить». */
    tablesTitle: 'What tables are here',
    tablesIntro:
      'Where any query starts: what is in the database and what one row of each table stands for. Tap a table to see its columns, its links and three real rows.',
    tableOpenAria: (table: string) => `Open the schema for ${table}`,
    questionsTitle: 'Where to start',
    questionsIntro:
      'Questions analysts genuinely get asked, and every one of them has an answer in this data. Clicking inserts the question into the editor as a comment.',
    /** Подписи групп из SandboxGroup (content/sandbox.ts) — порядок задан там же, не здесь. */
    groups: {
      overview: 'Get oriented',
      trend: 'Trend and season',
      distribution: 'Distribution',
      stock: 'Stock and flow',
      promo: 'Promo and price',
      people: 'Targets and territory',
      quality: 'Data quality',
    } as Record<'overview' | 'trend' | 'distribution' | 'stock' | 'promo' | 'people' | 'quality', string>,
    questionTablesLabel: 'Where to look:',
    insertAria: (title: string) => `Insert the question "${title}" into the editor`,
    /** См. довод в ru.ts: рецепты — зеркало вопросов и живут только в песочнице. */
    recipesTitle: 'Ready-made queries',
    recipesIntro:
      'Working queries for the questions that come up most. Editing one to fit your own question is the point, and each says what to change.',
    /** Подписи групп из RecipeGroup (content/recipes.ts). */
    recipeGroups: {
      slice: 'Slices and tops',
      trend: 'Over time',
      compare: 'Comparison',
      join: 'Joining tables',
      quality: 'Data quality',
    } as Record<'slice' | 'trend' | 'compare' | 'join' | 'quality', string>,
    recipeKnobsLabel: 'What to change',
    recipePitfallLabel: 'Where people slip',
    recipeInsertBtn: 'To the editor',
    recipeInsertAria: (title: string) => `Insert the query "${title}" into the editor`,
    recipeEnvSql: 'A click gives you the SQL version.',
    recipeEnvPython: 'A click gives you the pandas version.',
    historyTitle: 'Runs in this session',
    historyEmpty: 'Nothing has been run yet.',
    historyRestoreAria: (n: number) => `Restore run #${n} into the editor`,
    /** См. комментарий в ru.ts: если приложение предлагает что-то сохранить, оно обязано сказать, где это лежит и когда исчезнет. */
    saveBtn: 'Save script',
    saveNamePlaceholder: 'A name you will recognise later',
    saveConfirmBtn: 'Save',
    saveCancelBtn: 'Cancel',
    savedTitle: 'Saved scripts',
    savedEmpty: 'Empty. A query worth keeping can be saved, and it stays on this device.',
    savedNote: 'Scripts live in this browser, just like your progress, and disappear the same way if you clear site data.',
    /** См. комментарий в ru.ts: сообщение о факте, а не вопрос задним числом. */
    replacedNote: 'Previous code replaced',
    undoBtn: 'Undo',
    savedOpenAria: (name: string) => `Open the script "${name}"`,
    savedDeleteAria: (name: string) => `Delete the script "${name}"`,
    savedDeleteBtn: 'Delete',
  },
  session: {
    title: 'Session',
    taskProgressOf: (i: number, total: number) => `Task ${i} of ${total}`,
    lessonStep: 'Theory',
    doneTitle: 'Session done',
    milestoneNew: 'New milestone',
    doneBody: (n: number) =>
      `Tasks completed: ${n}. The skills they touched will come back for review, and the interval depends on how confidently you got them.`,
    moreBtn: 'Another session',
    homeBtn: 'Home',
    prevAria: 'Previous step',
    stepAria: (i: number) => `Step ${i}`,
    /** См. комментарий в ru.ts: пропуск не пишет попытку в SRS, в отличие от «Дальше» после решения. */
    skipAria: 'Skip',
    /** См. комментарий в ru.ts: возврат на линию вместо главной, когда занятие было миссией. */
    lineBtn: 'Back to the line',
    careerBtn: 'Back to the path',
  },
  story: {
    title: 'Story line',
    /** См. комментарий в ru.ts: число стоит в самой ссылке, чтобы «где я» читалось до перехода. */
    entryLink: (current: number, total: number) => `Story line: mission ${current} of ${total} →`,
    entryLinkDone: 'Story line: complete →',
    entryLinkStart: (total: number) => `Story line: ${total} missions to the base →`,
    progressLabel: (current: number, total: number) => `Mission ${current} of ${total}`,
    progressDone: (total: number) => `Line complete: ${total} missions`,
    /** См. комментарий в ru.ts: подпись называет статус, номер уже стоит кружком слева. */
    statusDone: 'Done',
    statusCurrent: 'You are here',
    statusAhead: 'Ahead',
    meta: (tasks: number, minutes: number) => `Tasks: ${tasks} · ~${minutes} min`,
    solvedOf: (solved: number, total: number) => `Solved ${solved} of ${total}`,
    /** См. комментарий в ru.ts: подпись отдельной строкой, чтобы сам итог остался предложением. */
    outcomeLabel: 'What you can do now',
    startBtn: 'Start the mission',
    continueBtn: 'Continue the mission',
    againBtn: 'Run it again',
    /** См. комментарий в ru.ts: порядок здесь рекомендация, а не замок. */
    openBtn: 'Open',
    /** См. комментарий в ru.ts: заголовок называет вопрос, а не действие. */
    openingSummary: 'Where you are and what the company is',
    endingTitle: 'Line complete',
    emptyTrack: 'This track has no tasks yet, so it has no line either. The skill map is worth a look: the graph is already designed.',
  },
  avatar: {
    names: {
      aoki: 'Aoki-san',
      manager: 'Your manager',
      mori: 'Mori-san',
      ito: 'Ito-san',
      tanaka: 'Tanaka-san',
      narrator: 'Narrator',
    },
    initials: { aoki: 'A', manager: 'Mgr', mori: 'M', ito: 'I', tanaka: 'T', narrator: '' },
  },
  storyMode: {
    headerTitle: 'Story mode',
    badge: 'Beta',
    /** См. довод в ru.ts: на главной обещают неделю работы, а не «режим». */
    homeTitle: 'An analyst work week',
    homeBody:
      'One case a week: the client comes in with a question, you answer with data.',
    /** См. комментарий в ru.ts. */
    weekShort: (n: number) => `Week ${n}`,
    homeStartBtn: 'Start day one',
    /** См. комментарий в ru.ts. */
    dayOneTitle: 'Your first day',
    dayOneDay: 'day',
    dayOneEvening: 'evening',
    dayOneTasks: (n: number) =>
      `${n} task${n === 1 ? '' : 's'} on the data: first you read someone else's query, then you write your own`,
    dayOneFound: 'Finding of the day',
    /** См. комментарий в ru.ts. */
    whereTitle: 'Where you are now',
    whereWeekAria: (n: number, state: 'done' | 'now' | 'ahead') =>
      `Week ${n}, ${state === 'done' ? 'done' : state === 'now' ? 'current' : 'ahead'}`,
    whereNow: (week: number, day: number, days: number) => `Week ${week}, day ${day} of ${days}`,
    /** См. комментарий в ru.ts. */
    retTitle: 'Story mode',
    retWhere: (week: number, day: number) => `Week ${week}, day ${day}`,
    retContinue: 'Continue →',
    retStart: 'Five weeks as an analyst →',
    retNext: (title: string | null, n: number) => `Next: ${title ? `"${title}" · ` : ''}${n} task${n === 1 ? '' : 's'}`,
    retFirst: (title: string | null, n: number) => `Day one: ${title ? `"${title}" · ` : ''}${n} task${n === 1 ? '' : 's'}`,
    whereStepsAria: 'Steps of the day',
    whereStepBrief: 'Brief',
    whereStepTasks: (n: number) => `${n} task${n === 1 ? '' : 's'}`,
    whereStepWrap: 'Verdict',
    /** См. комментарий в ru.ts: подпись выводится из следующего экрана. */
    next: 'Next',
    /** Voice trial (?voice=1): the browser voice reads the English lines. */
    voiceListen: '▶ Listen',
    voiceStop: '■ Stop',
    /** Кнопка записанной реплики (только английская локаль, пока записей на русском нет). */
    clipPlay: 'Play this line',
    clipStop: 'Stop',
    playAll: '▶ Play all',
    playAllStop: '■ Stop',
    dimFact: { aria: 'Two tables linked by product_id', dimCap: 'directory: what we have', factCap: 'facts: what happened' },
    sellFigure: {
      alt: 'Left: a distributor warehouse and a truck delivering boxes to a shop. Right: the shop back room full of boxes and a customer taking a product from the shelf.',
      caption: 'Left, sell-in: the distributor sells to the shop. Right, sell-out: the shop sells to the customer. The boxes in the back room are shipped but not yet sold.',
    },
    weekScene: {
      w2: 'An empty office desk: a switched-off monitor, printouts with charts and colored sticky notes, a coffee cup; rain and Tokyo Tower outside the window.',
      w3: 'Two colleagues at one desk looking at a laptop with a rising chart; evening light, the city and Tokyo Tower outside.',
      w4: 'An analyst at two monitors with a table and charts in the evening, a desk lamp and a badge on a lanyard; dusk and Tokyo Tower outside.',
      w5: 'A quiet morning office: a closed laptop, a sheet of text and a badge on the desk; a clear day and Tokyo Tower outside.',
    } as Record<string, string>,
    toTask: 'Take on the task',
    backToTask: 'Back to the task',
    /** См. комментарий в ru.ts: слово принадлежит сюжету, а не интерфейсу. */
    caseLabel: 'Case',
    stepOf: (n: number, total: number) => `Task ${n} of ${total}`,
    dayDone: 'Day closed',
    dayAria: (n: number, total: number) => `Day ${n} of ${total}`,
    /** См. довод в ru.ts. */
    dayBack: (short: string) => `Back to ${short}`,
    known: 'What we know so far',
    /** См. комментарий в ru.ts: счётчик для свёрнутой папки дела. */
    knownCount: (n: number) => `${n} finding${n === 1 ? '' : 's'}`,
    weekPreview: 'By Saturday you will be able to',
    weekPreviewCount: (n: number) => `${n} technique${n === 1 ? '' : 's'}`,
    /** The end of the part, not of the campaign: "7 more weeks" on day one scares a beginner off. */
    partWeeksLeft: (n: number, part: string) => `The ${part} part has ${n} more week${n === 1 ? '' : 's'} after this one.`,
    partLastWeek: (part: string) => `This is the last week of the ${part} part.`,
    partDone: 'Part closed',
    finishTitle: (n: number, part: string) => `Part ${n} (${part}) complete`,
    finishStats: (weeks: number, tasks: number) =>
      `${weeks} week${weeks === 1 ? '' : 's'}, ${tasks} task${tasks === 1 ? '' : 's'}.`,
    continueBtn: 'Continue',
    entryTitle: 'Already know some of this?',
    entryPart2: (title: string) => `I know SELECT, WHERE and JOIN: start at part 2, "${title}"`,
    entryPart2Sub: (weeks: number) => `${weeks} week${weeks === 1 ? '' : 's'} · LEFT JOIN, empty values, CASE, CTE, defining a metric`,
    entryPart3: (title: string) => `I know SQL and want pandas: start at part 3, "${title}"`,
    entryPart3Sub: (weeks: number) => `${weeks} week${weeks === 1 ? '' : 's'} · dataframe, mask, groupby, rolling average`,
    recapTitle: 'What came before, in short',
    trackName: { sql: 'SQL', python: 'pandas', model: 'data modelling', domain: 'the business domain' } as Record<string, string>,
    reflectionTitle: 'Before you move on',
    /** См. комментарий в ru.ts: единица кампании — день. */
    nextMission: 'Next day',
    nextWeek: 'Next week',
    /** См. комментарий в ru.ts: заголовок свёрнутого списка прошлых недель. */
    pastCases: 'Past cases',
    toBeContinued: 'To be continued',
    finish: 'Home',
    /** См. довод в ru.ts: состояния приёма словами, а не процентом. */
    weekDone: 'Week closed',
    /** See ru.ts: same screen after the campaign's last day. */
    campaignDone: 'Campaign closed',
    summaryTitle: 'The week in review',
    /** See ru.ts: same summary after day 25, scoped to every week at once. */
    summaryTitleCampaign: 'The campaign in review',
    summaryFound: 'What the case established',
    summarySkills: 'What you can do now',
    skillDue: 'due for review',
    /** See ru.ts: a stricter bar than "holding", reached only in the campaign summary. */
    skillAnchored: 'anchored',
    skillHolds: 'holding',
    skillBack: (date: string) => `back on ${date}`,
    summarySkillsNote:
      'A technique keeps coming back for review until it holds on its own: first after a couple of days, then less and less often. One day with it is not enough for anyone.',
    summaryWeek: 'How the week went',
    summaryTally: (total: number, clean: number, helped: number, shown: number) => {
      const parts = [`${clean} on the first try without hints`];
      if (helped) parts.push(`${helped} with a hint or after a wrong attempt`);
      if (shown) parts.push(`${shown} via the breakdown`);
      return `${total} task${total === 1 ? '' : 's'} this week: ${parts.join(', ')}.`;
    },
    hardLead:
      'This is where it was hardest. These techniques come back for review before the others, on purpose: what was hard gets repeated sooner.',
    hardShown: 'via the breakdown',
    hardAttempt: (n: number) => `on attempt ${n}`,
    noneHard: 'No task needed the breakdown or a second attempt.',
    summaryNext: 'What comes next',
    nextDueToday: (n: number) =>
      `You can review today: ${n} technique${n === 1 ? '' : 's'} from this week ${n === 1 ? 'is' : 'are'} due.`,
    nextDue: (date: string, n: number) =>
      `Next review: ${date}, when ${n} technique${n === 1 ? '' : 's'} from this week come${n === 1 ? 's' : ''} back.`,
    nextWhere:
      'Reviews run as a regular session from the home screen: there techniques come back when they are due, while the campaign moves on to a new case.',
    remindBtn: 'Remind me when it is due',
  },
  lesson: {
    pill: 'Technique',
    formTitle: 'How it is written',
    exampleTitle: 'Example on our data',
    wrongTitle: 'Common mistake',
    selfCheckTitle: 'How to check yourself',
    continueBtn: 'Go to the task',
    practiceBtn: 'Practice this topic',
    runExample: 'Run the example',
    runWrong: 'See what it returns',
    running: 'Running…',
    errorTitle: 'Run failed',
  },
  task: {
    levelLabel: (n: number) => `Level ${n}`,
    /** См. комментарий в ru.ts: пилюля передышки и её tooltip. */
    restLabel: 'Breather',
    restLabelTitle: 'A task you already solved, placed here on purpose so the skill feels solid, not by mistake.',
    modePredict: 'Predict the result',
    modeOrder: 'Put the steps in order',
    /** См. комментарий в ru.ts. */
    orderNote: 'The order is scrambled. Rearrange it with the arrows.',
    orderWrongTitle: 'Not the right order',
    /** См. довод в handleCheck: количество верных позиций не называется. */
    orderWrongBody: 'We do not show which items sit correctly, because that turns the task into trial and error. Open a hint if you are stuck.',
    moveUp: (n: number) => `Move item ${n} up`,
    moveDown: (n: number) => `Move item ${n} down`,
    /* Waves view (mode waves): its own block of keys, do not reorder others. */
    modeWaves: 'Arrange into waves',
    wavesNote: 'Tap a card, then tap a wave: the card moves there. Order inside a wave does not matter. For every arrow choose when to go on. Not every card is needed.',
    wavesColumn: (n: number) => `Wave ${n}`,
    wavesPool: 'Cards',
    wavesPutHere: 'Put here',
    wavesPutBack: 'Put back on the table',
    wavesEmpty: 'Empty',
    wavesPoolEmpty: 'All placed',
    wavesSelected: (label: string) => `Card selected: ${label}`,
    wavesGateLabel: 'Next wave starts',
    wavesGateSuccess: 'on success',
    wavesGateComplete: 'on completion',
    wavesGateUnset: 'choose',
    wavesGateAria: (from: number, to: number) => `Condition between wave ${from} and wave ${to}`,
    wavesRun: 'Run',
    wavesRunAgain: 'Run again',
    wavesRunLocked: 'Place the needed cards into waves and choose a condition for every arrow',
    wavesLogTitle: 'Run log',
    wavesLogHead: ['Step', 'Wave', 'Status', 'Result'],
    wavesStatus: { queued: 'Queued', running: 'In progress', succeeded: 'Succeeded', failed: 'Failed', skipped: 'Skipped' },
    wavesRowsWritten: (n: number) => `rows written: ${n.toLocaleString('en-US')}`,
    wavesStressTitle: 'What a failure would do',
    wavesStressIntro: 'This run is green, but an "on completion" arrow would start the next wave even after a failure. A trial failure:',
    wavesWrongTitle: 'The run showed this setup does not work',
    wavesWrongEarly: 'A step does not come after what it depends on, and the log shows what that costs.',
    wavesWrongExtra: 'One of the cards is not needed: this work does not belong in the load.',
    wavesWrongGate: 'An "on completion" arrow starts the next wave even after a failure. A load needs "on success".',
    wavesWrongTail: 'We do not name the guilty cards: look for them in the log. Open a hint if you are stuck.',
    /* Relationships view (mode relate): its own block of keys. No dashes here, the en.ts budget is zero. */
    modeRelate: 'Draw the relationships',
    relateNote: 'Tap a column in one table, then a column in another: a relationship appears. Tapping the same pair again removes it. At each end choose "1" or "many".',
    relateNoteNarrow: 'Pick a column in each of the two lists and press "Add relationship". The diagram draws the result. At each end choose "1" or "many".',
    relateMapAria: 'Model tables with columns: tap columns to draw relationships',
    relatePicked: (col: string) => `Column ${col} selected. Tap a column in another table.`,
    relateRowAria: (col: string, picked: boolean, linked: boolean) => `Column ${col}${picked ? ', selected' : ''}${linked ? ', has a relationship' : ''}`,
    relateOne: '1',
    relateMany: 'many',
    relateEndAria: (col: string, card: string) => `Relationship end at ${col}: ${card}. Press to switch`,
    relateListTitle: 'Relationships',
    relateEmpty: 'No relationships yet',
    relateEndLabel: (col: string) => `End at ${col}`,
    relateRemove: 'Remove',
    relateRemoveAria: (a: string, b: string) => `Remove the relationship between ${a} and ${b}`,
    relateFrom: 'From column',
    relateTo: 'To column',
    relateChoose: 'choose',
    relateAdd: 'Add relationship',
    relateCheck: 'Check',
    relateDirOne: 'one',
    relateDirBoth: 'both',
    relateDirLabel: 'Filter',
    relateDirGroup: (a: string, b: string) => `Filter direction of the relationship ${a} and ${b}`,
    relateDirAria: (a: string, b: string, dir: string) => `Filter of the relationship ${a} and ${b}: ${dir}. Press to switch`,
    relateReportTitle: 'Report fragment',
    relateNoteDefect: 'The model is built, but it has one defect. Find it from the report and fix it: remove the extra relationship or draw the missing one.',
    relateNoteDir: 'In the middle of each relationship choose where the filter goes: "one" (from "1" to "many") or "both".',
    relateWrongDirs: 'The relationships are in place, but one of them filters both ways.',
    relateBuilt: 'The model you built: fact column to dimension column',
    relateWrongTitle: 'The model does not add up yet',
    relateWrongMissing: 'A needed relationship is missing.',
    relateWrongExtra: 'There is a relationship this model should not have.',
    relateWrongCards: 'A relationship is in place, but "1" and "many" sit on the wrong ends.',
    relateWrongTail: 'We do not say which one. Open a hint if you are stuck.',
    relateTrapsTitle: 'What you would see in the report',
    relateAllTraps: 'Common mistakes and what they cause',
    relateSymptom: 'Symptom in the report',
    relateCause: 'Cause',
    relateFix: 'How to fix it',
    relateBusiness: 'For the business',
    /* Spot the defect view (mode spot): its own block of keys. No dashes here, the en.ts budget is zero. */
    modeSpot: 'Spot the defect',
    spotNote: 'Tap a cell to mark it; tap again to unmark. If there is nothing wrong, press "All good".',
    spotCodeSql: 'The query behind the report',
    spotCodePy: 'The code behind the report',
    spotFixedSql: 'The corrected query',
    spotFixedPy: 'The corrected code',
    spotCheck: 'Check',
    spotAllOk: 'All good',
    spotMarked: (n: number) => (n === 0 ? 'Nothing marked' : `Marked: ${n}`),
    spotFooterRows: (n: string) => `Rows: ${n}`,
    spotFooterTotal: (column: string, value: string) => `Total (${column}): ${value}`,
    spotCellAria: (column: string, value: string, marked: boolean, state?: string) =>
      `${column}: ${value}${marked ? ', marked' : ''}${state === 'hit' ? ', defect found' : state === 'miss' ? ', missed defect' : state === 'extra' ? ', extra mark' : ''}`,
    spotFooterAria: (text: string, marked: boolean, state?: string) =>
      `${text}${marked ? ', marked' : ''}${state === 'hit' ? ', defect found' : state === 'miss' ? ', missed defect' : state === 'extra' ? ', extra mark' : ''}`,
    spotWrongTitle: 'This report is not ready to send',
    spotWrongAllOk: 'You said everything was fine, but the report has a defect.',
    spotWrongMissed: 'Some defects went unnoticed.',
    spotWrongExtra: 'Some marks landed on correct cells.',
    spotWrongTail: 'A review of each cell is below.',
    spotReviewTitle: 'What was in the report',
    spotFound: 'Found',
    spotMissed: 'Missed',
    spotExtraTitle: 'Extra mark',
    spotExtraGeneral: 'This cell is correct. Every extra mark is a question from the director that you will have to answer, and it costs trust in your other reports.',
    spotDecoyTitle: 'Looks odd, but it is correct',
    spotCleanNote: 'This report had no defects. A check that found nothing is also a result.',
    modeFill: 'Fill in the query',
    modeWrite: 'Write the query',
    /** См. комментарий в ru.ts: переключатель для write/fill на узком экране. */
    mobileTabBrief: 'Brief',
    mobileTabWork: 'Code',
    mobileTabResults: 'Result',
    /** См. комментарий в ru.ts: кнопка перехода к вкладке «Код» на узком экране. */
    continueToQuery: 'To the query →',
    schemaBtn: 'Data schema',
    checkBtn: 'Check',
    runBtn: 'Run',
    runNote: '"Run" just shows the result. Try things: mistakes cost nothing here.',
    /** См. комментарий в ru.ts у openInLab. */
    openInLab: 'Open in Lab',
    openInLabTitle: 'Your code opens in Quaera Lab on the same data',
    labNote: (track: string): string =>
      track === 'python'
        ? 'In Lab the tables come from DuckDB: dates there are already datetime, not strings as here.'
        : 'Lab runs the query in DuckDB, where dates are DATE values. So that substr(date, 1, 7) works as here, the query opens there with SET old_implicit_casting on its first line.',
    /** См. комментарий в ru.ts: показывается на зачтённом задании. */
    solvedRunNote: 'Task passed. You can still change the query and run it: neither the verdict nor the review schedule changes.',
    /** См. комментарий в ru.ts: граница проверки там, где движка нет. */
    checkTextNote:
      'Nothing runs here: your answer is compared with the reference formula as text. Case and extra spaces do not matter.',
    blanksWrongTitle: (n: number) => (n === 1 ? 'One blank does not match' : `${n} blanks do not match`),
    blanksWrongBody: (positions: number[]) =>
      positions.length === 1 ? `Check blank ${positions[0]}.` : `Check blanks: ${positions.join(', ')}.`,
    placeholder: (track: 'sql' | 'model' | 'python' | 'domain'): string =>
      track === 'python' ? 'Write your code…' : 'Write your query…',
    hintWait: (s: number) => `Hint unlocks in ${s}s (try it yourself first)`,
    hintShow: (shown: number, total: number) => `Show hint (${shown} of ${total})`,
    /** Label above the reflexive question, between the diagnosis and the hint button. */
    reflexiveLabel: 'Before you look at the hint',
    correctTitle: 'Correct',
    reRunDiffersTitle: 'Credit stands, this run differs',
    reRunDiffersLead: 'The earlier answer is credited and that stays true. But this particular run gives a different result:',
    wrongOptionTitle: 'Not quite',
    wrongOptionBody: 'The breakdown of every option is below.',
    giveUpTitle: "Let's break it down",
    giveUpBody: "Below is the breakdown and the reference solution. The skill will come back for review today, on a different task.",
    trapTitle: "A familiar mistake",
    giveUpBtn: "Stuck? Show the breakdown",
    explainTitle: 'Breakdown',
    resultInsetTitle: 'What the query returns',
    resultInsetEmpty: 'No rows.',
    resultVisualTitle: 'What the visual shows',
    resultMeasureTitle: 'What the measure returns',
    resultTotal: 'Total',
    resultBlank: '(Blank)',
    resultVisualEmpty: 'The visual is empty: no rows with data.',
    resultMore: (n: number) => `${n} more ▾`,
    resultLess: 'collapse ▴',
    resultAllRows: (n: number) => `Total rows: ${n.toLocaleString('en-US')}`,
    resultNote: 'There is no Power BI in the browser: the numbers were precomputed with the same calculation in SQL on Kaiyo.',
    solutionSummary: 'Show reference solution',
    nextBtn: 'Next',
    /** См. комментарии в ru.ts. */
    stepLabel: (n: number, total: number) => `Step ${n} of ${total}`,
    nextStepBtn: 'Next step',
    prevStepBtn: 'Back to the previous step',
    interpretOnReference: 'The calculation did not match, so the interpretation below is about the reference result.',
    interpretLoading: 'Computing the result of the previous step…',
    columnNameNote: (cols: string) =>
      `The result matches, but the column names differ from what's expected (${cols}). In a real report this matters: a column should be named the way the requester would name it.`,
    yourResult: 'Your result',
    expectedResult: (shown: number, total: string) => `This is what the reference looks like (first ${shown} of ${total})`,
    blankAriaLabel: (n: number) => `Blank ${n}`,
  },
  allTasks: {
    open: 'All tasks',
    title: 'All tasks',
    closeBtn: 'Close',
    filterAria: 'Show tasks',
    filterAll: 'All',
    filterInteractive: 'Interactive',
    modes: {
      predict: 'Predict',
      fill: 'Complete',
      write: 'Write',
      order: 'Order',
      waves: 'Waves',
      relate: 'Relate',
      spot: 'Spot errors',
    },
    tileAria: (n: number, title: string, mode: string, solved: boolean) =>
      `${n}. ${title}. ${mode}${solved ? '. Solved' : ''}`,
    legend: '✓ solved. Icons: ? predict, ↕ order, ≋ waves, ⇄ relate, ◎ spot errors. The task you pick opens together with the rest of its skill.',
  },
  schema: {
    title: 'Data schema',
    loading: 'Loading schema…',
    /** См. комментарий в ru.ts: в списке таблиц песочницы объём не нужен, формулировка одна на оба места. */
    grainLabel: (grain: string, rows?: number) =>
      rows === undefined ? `One row = ${grain}` : `One row = ${grain} · ${rowCount(rows)}`,
    closeBtn: 'Close',
    ariaLabel: 'Data schema',
    /* See ru.ts: the same tap either copies or inserts into the active query field (insertTarget.ts), so the label stays neutral either way. */
    copyAria: (name: string) => `"${name}": copy or insert into the query`,
    copied: 'Copied',
    inserted: 'Inserted',
    keyTitle: 'Join key: tables connect through this column',
    periodLabel: (from: string, to: string) => `Data period: ${periodRange(from, to)}`,
    /** См. комментарий в ru.ts: те же границы без подписи — для паспорта датасета. */
    periodRange,
    sampleCaption: (n: number) => `${n} rows from different parts of the table: what the data looks like in practice`,
  },
  /** См. комментарий в ru.ts: деление на факты и справочники названо словами, а не отдано префиксу имени. */
  data: {
    title: 'Data',
    intro: (tables: number) =>
      `${tables} tables from one fictional distributor. Every track runs on them: a SQL task, a pandas walkthrough and a data-model question all pull the same rows. Open a table to see its columns and three real rows, enough to show the date format, the order of magnitude and where values go missing.`,
    /** См. комментарий в ru.ts: колонка названа первой — их 96, а таблиц двенадцать. */
    searchPlaceholder: 'Search columns and tables…',
    /** См. комментарий в ru.ts: подписи паспорта датасета, без числа таблиц. */
    size: {
      period: 'Data period',
      rows: 'Rows',
      columns: 'Columns',
    },
    /** См. комментарий у oneSale в ru.ts. Без тире: бюджет en.ts нулевой. */
    oneSale: {
      title: 'One sale, end to end',
      lead: 'This is how one line from an outlet weekly report looks once it lands in the tables. Four tables, one sale.',
      report: (outlet: string, city: string, week: string, units: number, product: string, revenue: string) =>
        `Outlet ${outlet}, ${city}: in the week of ${week}, ${units} packs of ${product} sold for ¥${revenue}.`,
      reportLabel: 'Line from the weekly report',
      question: 'Where is the region name of this sale?',
      tapHint: 'Tap a cell.',
      more: 'more columns',
      refTo: (table: string) => `points to ${table}`,
      reset: 'Try again',
      right: (region: string) => `Correct: ${region}. Two hops along keys: sale, outlet, region.`,
      pathLabel: 'Path',
      hints: {
        fact: 'The fact holds no names, only keys and numbers. Names live in the dimension tables.',
        product: 'That is the product. It has no say in the region: the region depends on the outlet.',
        city: 'That is the outlet city, not the region. The region is stored as a key, and its name sits in another table.',
        outlet: 'That describes the outlet. Its region is stored as the key region_id.',
        regionKey: 'That is the region key, not the name. The name sits in the table this key points to.',
        regionKeyHere: 'That is a key, not a name. The name is in the next cell.',
        macro: 'That is the macro region, a group of regions. You need the region of the sale itself.',
      },
    },
    searchAria: 'Search the data schema',
    searchFound: (n: number) => `Found ${n} ${n === 1 ? 'table' : 'tables'}`,
    searchEmpty: (query: string) => `Nothing found for "${query}"`,
    tableCount: (n: number) => `${n} ${n === 1 ? 'table' : 'tables'}`,
    incomingLabel: (n: number) => `Referenced by ${n} ${n === 1 ? 'table' : 'tables'}`,
    /** См. довод у mapTitle в ru.ts: подписи колонок здесь, геометрия — в schemaMap.ts. */
    mapTitle: 'How the tables connect',
    mapIntro:
      'An arrow runs from a fact to a lookup: many event rows for one row of description. That is a star, and there is more than one here: several facts sharing the same lookups, which is exactly why sales, shipments and stock line up on the same names.',
    /** Приглашение нажать — только там, где нажатие действительно работает (см. SchemaMap). */
    mapIntroOpen: 'Click a table to open its description below.',
    /** См. довод у mapDesign в ru.ts. */
    mapDesign: 'See how this database was designed, from the conceptual model to the SQL tables, in Quaera Model',
    /** See openInLab in ru.ts. */
    openInLab: 'Open in Quaera Lab',
    downloadCsv: 'Download tables (CSV, 2 MB)',
    mapAria: 'Diagram of the links between tables',
    mapFactsLabel: 'Facts',
    mapDimsLabel: 'Lookups',
    mapOpenAria: (table: string) => `Open the description of ${table}`,
    mapLegendStar:
      'A fact points at a lookup, the ordinary link of a star: the event stores the key, the description lives in the lookup and is edited in one place.',
    mapLegendSnowflake:
      'A lookup points at another lookup, a snowflake: an outlet stores the region key, not the region name. The name is still edited in one place, at the cost of one more hop.',
    mapLegendSelf:
      '↻ marks a table pointing at itself: a hierarchy inside a lookup (an outlet has its distributor, a rep has a manager). Such a link does not affect the fact-or-lookup split.',
    mapLegendStandalone:
      'The raw layer stands apart: it has no keys at all, and it can only be joined to the rest once it has been put in order.',
    groups: {
      fact: {
        title: 'Facts: what happened',
        body: 'Events and measurements: a shipment, a sale, stock on hand, a target. One row is one fact, and almost everything in them is numbers and keys. This is where the totals in a report come from; the lookups explain what those totals are about.',
      },
      dimension: {
        title: 'Lookups: who and what',
        body: 'Products, customers, regions, staff, promotions, the calendar. No totals here, only descriptions: a brand name, an outlet city, an opening date. They join onto facts by key, and without them a number has no name.',
      },
      standalone: {
        title: 'Raw layer: before cleaning',
        body: 'An export as it arrived, tied to nothing by keys: dates as text in several formats, numbers with a comma, one chain spelled three ways. This is how data shows up at work, and putting it in order is a skill of its own.',
      },
    },
  },
  result: {
    stdoutLabel: 'print() output',
    noColumns: 'The query returned no columns.',
    /** Скрытая подпись к подсвеченному значению: смысл не должен держаться на цвете. */
    namedInReply: 'named in the reply',
    namedRows: (n: number) => (n === 1 ? '1 row is named in the reply' : `${n} rows are named in the reply`),
    rowsSuffix: (n: number) => rowCount(n),
    truncatedSuffix: (n: number) => ` · showing the first ${n}`,
    tableTab: 'Table',
    chartTab: 'Chart',
  },
  ctx: {
    copySelection: 'Copy selection',
    copyCode: 'Copy code',
    copyTable: 'Copy table (TSV, for Excel)',
    copyMarkdown: 'Copy as Markdown',
    copyCell: 'Copy value',
    copyName: (name: string) => `Copy ${name}`,
    copySelectAll: 'Copy SELECT * … LIMIT 100',
    openInLab: 'Open in Lab',
  },
  editor: {
    symbolsAria: (track: 'sql' | 'model' | 'python' | 'domain') => `${langGenitive(track)} symbols`,
    keywordsAria: (track: 'sql' | 'model' | 'python' | 'domain') => `${langGenitive(track)} keywords`,
    chipsAria: 'Tables and columns',
    backspaceAria: 'Erase character',
    digitsAria: 'Digits',
    keyboardShow: 'Show keyboard',
    keyboardHide: 'Hide keyboard',
    /** См. комментарий в ru.ts: видны только на десктопе. */
    tokensShow: 'Show insert panel',
    tokensHide: 'Hide insert panel',
  },
  loadError: {
    title: 'Failed to load data',
    /** См. комментарий в ru.ts: своя фраза вместо служебной метки WORKER_FAILURE. */
    workerBody: 'The engine stopped without reporting a reason. Reloading the page usually clears it.',
    reloadBtn: 'Reload',
  },
  locale: {
    switchAriaLabel: 'Language',
    /** См. комментарий в ru.ts: строка сторожевая, показывается только при частичном переводе пака. */
    partialNote:
      "Part of this track's content is not translated yet: task wording and breakdowns show in Russian. The translation is catching up with the content; the interface itself is fully in English.",
  },
  appearance: {
    button: 'Aa',
    buttonAria: 'Appearance: text size, theme, language, borders',
    dialogAria: 'Appearance settings',
    size: 'Text size',
    theme: 'Theme',
    themeSystem: 'System',
    themeLight: 'Light',
    themeDark: 'Dark',
    language: 'Language',
    borders: 'Borders',
    bordersSoft: 'Soft',
    bordersStrong: 'Strong',
    contrast: 'Text contrast',
    contrastNames: { standard: 'Standard', darker: 'Darker', max: 'Maximum' } as Record<'standard' | 'darker' | 'max', string>,
    reset: 'Reset',
    searchAria: 'Search the reference',
    moreAria: 'More: help, text size, theme, language',
    helpAria: 'Help: about the trainer',
  },
  career: {
    lessonLink: 'Path to a role: who does what and what you are missing →',
    title: 'Path to a role',
    lead: 'From a business question to a decision: who does what, and what you are missing for the role you picked. Levels are counted from what you solved in the trainer and built by hand, not from self-assessment. Meeting the role targets does not yet mean you are ready for an interview.',
    targetLabel: 'Target role',
    bands: {
      start: 'Getting to know it',
      prejunior: 'On the way to junior',
      nearly: 'Nearly there',
      ready: 'Targets met',
    },
    bandAria: (label: string, step: number) => `${label}, step ${step} of 4`,
    bandCaption: (met: number, total: number) => `${met} of ${total} role targets met`,
    gapsTitle: 'What to work on',
    gapsEmpty: 'Every target of the role is met. What is left is being able to talk about work you did yourself.',
    gapLine: (axis: string, have: string, need: string) => `${axis}: now "${have}", need "${need}"`,
    practice: (skill: string) => `Practise: ${skill}`,
    beyondTrainer: 'The trainer cannot raise this axis above that step. It is closed by work outside it:',
    evidenceToCheck: 'Tick it below in "Where you are now" once done:',
    weekTitle: 'This week',
    weekNone: 'Axis levels did not change.',
    weekChange: (axis: string, from: number, to: number) => `${axis} ${from} → ${to}`,
    stagesTitle: 'The path of a task',
    stagesLead: 'Ten stages from question to decision. Tap a stage to see who is busy with it, what the market uses, what AI does and what you can try here.',
    stageWho: 'Who is involved',
    stageTools: 'Market tools',
    stageAi: 'What AI does',
    stageCourse: 'Course topic',
    stageSkills: 'Trainer skills',
    stageApps: 'Try outside the trainer',
    stageNoSkills: 'No trainer skills for this stage yet.',
    stageOpen: (n: number, title: string) => `Stage ${n}: ${title}`,
    skillLevelAria: (level: number) => ['not solved', 'solved at least once', 'solved alone and remembered'][level],
    rolesTitle: 'Seven roles',
    roleDoes: 'What they do',
    roleStages: 'Stages',
    roleTargets: 'Targets by axis',
    roleHybrid: 'Overlaps',
    roleAi: 'AI in the role',
    roleChoose: 'Make it the target',
    roleChosen: 'Current target',
    nowTitle: 'Where you are now',
    nowLead: 'Eight axes. The level comes from solved tasks; the ticks below raise it where the trainer barely sees the axis.',
    levels: ['Not started', 'Familiar', 'Confident', 'Proven by work'],
    axisLevel: (level: string, target: string | null) => (target ? `${level}, target "${target}"` : `${level}, not needed by the role`),
    axisCount: (solved: number, total: number, sure: number) => `${solved} of ${total} skills solved, ${sure} confidently`,
    compare: {
      summary: 'Compare roles by axis',
      lead: 'Three marks on the level scale: you, the chosen target and a second role of your choice. No mark for a role means it does not need that axis.',
      pickLabel: 'Second role',
      pickNone: 'None',
      legendAria: 'Legend',
      tableAria: 'Levels by axis: you and role targets',
      axis: 'Axis',
      you: 'You',
      notNeeded: 'not needed',
      scale: (l: string[]) => `Scale: 0 ${l[0].toLowerCase()}, 1 ${l[1].toLowerCase()}, 2 ${l[2].toLowerCase()}, 3 ${l[3].toLowerCase()}.`,
    },
    evidenceTitle: 'Ticks',
    evidenceNote: 'You tick these yourself, so a tick raises an axis at most one step above the tasks.',
    evidenceCapped: 'Not counted yet: raise the axis with tasks first.',
    storageNote: 'Ticks and weekly snapshots are stored only on this device.',
    sourceNote: (n: number, linkedin: number, boards: number, roleTotal: number) =>
      `Role targets come from the ${roleTotal} of ${n} ads that map to the seven roles. Based on ${n} job ads from Portugal: ${linkedin} from LinkedIn picked by hand and ${boards} from Portuguese job boards collected by a script with BI and data analyst searches. Ads posted from early 2026, collected in November 2026. Not a random sample of the market: a guide, not statistics.`,
    /* Career overview: radar, role tiles, your goal. */
    ov: {
      radarAria: (rows: string) => `Radar of the eight axes, your level. ${rows}`,
      axisRow: (axis: string, level: string) => `${axis}: ${level}.`,
      barCell: (axis: string, level: string) => `${axis}: ${level}`,
      miniLegend: 'Fill: you. Dashed line: the role target.',
      nowLead: 'The eight axes are the same for every role. Your level comes from solved tasks; where the trainer barely sees an axis, check marks raise it.',
      pickAxis: 'Tap an axis, in the radar or in the bars below: what your level means and what to do next.',
      pickGoal: 'Know your role? Pick a goal',
      goalLegend: (role: string) => `Target: ${role}`,
      axisPanel: (axis: string) => `Axis: ${axis}`,
      close: 'Collapse',
      nowLevel: (level: string) => `Now: ${level}`,
      nextLevel: (level: string) => `Next: ${level}`,
      notStarted: 'This axis is not touched yet.',
      top: 'This is the top level of the axis. What is left is being able to talk about what you made.',
      stepsHeading: 'How to get there',
      marksHeading: 'Check marks',
      marketHeading: 'In the ads',
      rolesLead: 'Each role has its own targets and its own page: what companies ask for, the gap on every axis and where to catch up. On a tile the fill is you and the dashed line is the role target.',
      stepsLeft: (n: number) => (n === 0 ? 'all role targets met' : `${n} ${n === 1 ? 'step' : 'steps'} to the role`),
      stepsNote: 'A step is an axis where you are still below the role target.',
      asked: 'Most often asked for',
      openRole: 'Role page',
      tileAria: (role: string, left: string) => `${role}: ${left}`,
      goalTitle: 'Your goal',
      goalNone: 'No goal chosen yet. Pick a role on a tile below: the gap and the date are counted from it.',
      goalOpen: 'What to catch up on for this role',
      focusNote: 'The three axes with the biggest gap to the role target. The rest are folded below.',
      focusClosed: 'Role targets met',
      allAxes: 'All 8 axes',
    },
    /* Role page. */
    rp: {
      back: 'Back to the overview',
      aboutTitle: 'About the role',
      asksTitle: 'What companies ask for (number of ads)',
      asksLead: (n: number) => `Skills most often named as required. The number shows in how many of the ${n} ${n === 1 ? 'ad' : 'ads'} for this role in Portugal a skill is named.`,
      askLine: (label: string, n: number, total: number) => `${label}: in ${n} of ${total} ${total === 1 ? 'ad' : 'ads'}`,
      gradesTitle: 'By seniority',
      gradeNames: { entry: 'Entry (intern, junior)', mid: 'Mid', senior: 'Senior' },
      gradeN: (n: number) => `${n} ${n === 1 ? 'ad' : 'ads'}`,
      lowData: 'Little data',
      gradeNote: 'Seniority comes from the ad or from the required experience; ads with neither are left out. Groups under three ads are not analysed.',
      gapsTitle: 'The gap on each axis',
      gapsLead: 'For every axis: what each level means, where you are and what to do on the steps up to the target.',
      youHere: 'you are here',
      goalHere: 'role target',
      reached: 'reached',
      stepLevel: (n: number, name: string) => `Step ${n}: ${name}`,
      counted: 'What counts',
      trainerSolved: (need: number, total: number) => `trainer: ${need} of ${total} skills of the axis solved at least once`,
      trainerSure: (need: number, total: number) => `trainer: ${need} of ${total} skills of the axis at "confident", solved by typing the code`,
      trainerNo: 'the trainer does not give this level',
      marksOnly: (titles: string) => `check mark: ${titles}`,
      needMark: 'above this step only a check mark raises the axis',
      axisMet: (have: string) => `target met: ${have}`,
      axisGap: (have: string, need: string) => `now ${have}, target ${need}`,
      notNeededList: (axes: string) => `Not needed for this role: ${axes}.`,
      compareTitle: 'Compare with a neighbouring role',
      emptyGaps: 'All targets of the role are met. What is left is being able to talk about what you made with your own hands.',
      kindApp: 'Open',
      kindTasks: 'Open the tasks',
      kindStory: 'Story mode',
      kindQuiz: 'Take the self-check',
      choose: 'Make it my goal',
    },
    lowDataNote: (n: number) => `Little data: ${n} ads for this role in the sample, so the targets are set with care.`,
    evidenceCappedWhy: (level: string) => `It counts in full once the trainer raises this axis to "${level}".`,
    ceilingLab: { text: 'Level 2 here comes from building in Lab.', link: 'Build in Lab' },
    legacyNote: (name: string) => `The old rules counted level "${name}" here. Level 2 now needs code you wrote yourself or something built in Lab.`,
    labMark: { done: 'Counted: passed in Lab', got: 'Lab has sent the mark', todo: 'This mark arrives on its own once Lab confirms it is passed.', open: 'Open in Lab' },
    sourceRole: (n: number) => (n === 0 ? 'no ads for this role in the sample, the targets are set by judgement' : `from ${n} ${n === 1 ? 'ad' : 'ads'} for this role`),
    outsideTitle: 'Also needed outside Quaera',
    outsideLead: 'These are not axes but requirements the trainer does not teach. The share of ads that list them as required.',
    outsideItems: { excel: 'Excel', english: 'English', comms: 'Stakeholder communication' },
    outsideShare: (n: number, total: number) => `in ${n} of ${total} ${total === 1 ? 'ad' : 'ads'}`,
    outsideBasisRole: (n: number) => `Ads for this role: ${n}.`,
    learnPrefix: 'Where to build this:',
    plannedPrefix: 'In the works in Quaera:',
    excelNote: (hit: number, of: number) => `Excel is named in about half of Data Analyst ads and in ${hit} of ${of} entry DA and BI ads. It is the family's biggest gap: nothing here teaches Excel, Lab only reads xlsx files.`,
    excelLearn: 'Microsoft Learn, Excel courses',
    targetNote: (axis: string, text: string) => `${axis}: ${text}`,
    outsideBasisAll: (n: number) => `This role has few ads in the sample, so the shares use all ${n} ads.`,
    radarTitle: 'Target and you',
    radarYou: 'You now',
    radarGoal: 'Role target',
    radarDue: 'Due for review',
    radarAria: (role: string, rows: string) => `Radar chart over eight axes for the role ${role}. ${rows}`,
    radarRow: (axis: string, have: string, need: string, due: number) => `${axis}: now "${have}", target ${need}${due ? `, due for review: ${due}` : ''}.`,
    radarNoGoal: 'not needed for the role',
    radarRings: 'Rings',
    stripGoal: (role: string, met: number, total: number) => `Toward ${role}: ${met} of ${total} targets met`,
    stripAllMet: (role: string) => `Toward ${role}: all targets met`,
    stripPick: 'No career goal chosen yet',
    stripPickLink: 'Choose a goal',
    stripLink: 'Path to a role',
    radarBarsAria: 'Levels by axis',
    radarCellAria: (axis: string, level: string, goal: string | null) => `${axis}: ${level}${goal ? `, target "${goal}"` : ', not needed by the role'}`,
    dueNote: (n: number) => `${n} ${n === 1 ? 'skill is' : 'skills are'} due for review. The level stays, a pause does not lower it.`,
    dueButton: 'Review',
    goalLabel: 'The date I want to be ready by',
    goalOptional: 'optional',
    goalClear: 'Clear the date',
    goalPace: (weeks: number, perWeek: number) =>
      `${weeks} ${weeks === 1 ? 'week' : 'weeks'} to the date. To close the gap, about ${perWeek} ${perWeek === 1 ? 'skill' : 'skills'} a week.`,
    goalNoSkills: 'No gaps the trainer can close are left: what remains lives outside it.',
    goalPast: 'This date has passed. Pick a new one.',
    goalMore: 'Add a reason and a plan (optional)',
    whyLabel: 'Why I want this',
    whyHint: 'One sentence: what you are going to this role for.',
    obstacleLabel: 'What might get in the way and what I will do then',
    obstacleHint: 'For example: if I have no energy in the evening, I do one skill in the morning.',
    notesTitle: 'In your words',
    notesSaved: 'These notes are stored with your progress.',
    tabsAria: 'Screen sections',
    tabPath: 'Path to a role',
    tabMap: 'Data map',
    map: {
      lead: 'How data travels through a company, from sources to the meeting, and where each role sits on the way. Pick a layer to see what happens in it, who is busy and what you can try here.',
      layersAria: 'Layers of the data path',
      hereBadge: 'you are here',
      lensesAria: 'What the map shows',
      nodeProgress: (done: number, total: number) => `${done} of ${total} ${total === 1 ? 'skill' : 'skills'}`,
      nodeDescribed: 'described only',
      kaiyoTitle: 'On the Kaiyo dataset',
      whatTitle: 'What happens',
      rolesTitle: 'Roles',
      stagesTitle: 'Stages of the task path',
      toolsTitle: 'Market tools',
      toolAbout: (name: string) => `What ${name} is`,
      toolLearn: {
        quaera: 'First in Quaera',
        open: 'Open',
        download: 'Download',
        tryIt: 'Try it',
        learn: 'Learn it',
        carries: 'What carries over',
        relearn: 'Learned anew',
        sameWork: (family: string, peers: string) => `Same work (${family}): ${peers}`,
        checked: (date: string) => `Terms checked on ${date}; they may change.`,
      },
      moneyTitle: 'Who pays for what',
      practiceTitle: 'Try it in Quaera',
      modeHands: 'hands on',
      modeDescribed: 'described only',
      skillsTitle: 'Skills',
      appsTitle: 'Apps',
      traceStop: 'Close the route',
      traceStep: (n: number, total: number) => `Step ${n} of ${total}`,
      traceDots: 'Steps of the route',
      traceGoto: (n: number) => `Go to step ${n}`,
      back: 'Back',
      next: 'Next',
      done: 'Done',
      showSql: 'Show the query',
      hideSql: 'Hide the query',
      openLab: 'Open in Lab',
      openLabTitle: 'The query opens in Quaera Lab on the same Kaiyo data',
      roleLink: (role: string) => `What the role does: ${role}`,
      roleNote: {
        stages: 'Stages it works on',
        tools: 'Tools',
        small: 'In a small company',
        more: 'More about the role',
      },
      backToMap: 'Back to the data map',
      teaserTitle: 'How data becomes a decision',
      teaserLead: 'The path data takes through a company, from an order in the ERP to the management meeting. The trainer teaches you to work on one of these layers.',
      teaserWho: (roles: string) => `Who works here: ${roles}`,
      teaserHint: 'Point at a layer to see who works on it',
      teaserTrace: 'Walk the data path, 10 min',
      teaserOpen: 'Open the map',
      teaserLayer: (layer: string) => `Open the map on the ${layer} layer`,
      project: {
        stationOf: (n: number, total: number) => `Station ${n} of ${total}`,
        minutes: (n: number) => `about ${n} minutes`,
        question: 'asks',
        dots: 'Stations of the route',
        goto: (n: number, title: string) => `Go to station ${n}: ${title}`,
        skip: (title: string) => `Skip: ${title}`,
        role: 'Works here',
        also: 'Alongside',
        receivedFrom: (role: string) => `Received from ${role}`,
        receivedBusiness: 'Received from the business',
        continues: 'Continues',
        carriesOn: 'Carries on',
        does: 'Does',
        tools: 'Tools',
        handedTo: (role: string) => `Handed to ${role}`,
        handedBusiness: 'Handed to the business',
        labelTitle: 'Station label',
        actionTitle: 'What to do with it',
        checked: (date: string) => `Checked ${date}`,
        unconfirmed: 'Not confirmed',
        conditions: 'Conditions',
        openApp: (app: string) => `Open ${app} ↗`,
        openLink: 'Open the page ↗',
        download: 'Download the Kaiyo data (CSV, zip)',
        queriesTitle: 'Queries of this station',
        lessonsTitle: 'What to watch for',
        source: 'source',
        bigFile: 'How to inspect and shrink a big file',
        bigFileLab: 'Lab limit',
        methodWhen: 'When',
        figureTitle: 'Target and actual 2025 by month',
        finishTitle: 'End of the route',
        finishPick: 'Mark the stations',
        finishNone: 'No station is marked, so no role is highlighted.',
        finishRoles: 'Roles that fit',
        finishOpen: (role: string) => `What the role does: ${role}`,
        finishNext: 'What next',
        close: 'Close the route',
      },
    },
    quiz: {
      title: (axis: string) => `Self-check: ${axis}`,
      rules: (size: number, pass: number, days: number) =>
        `A round has ${size} questions and passes at ${pass} correct. The axis counts after two passed rounds at least ${days} days apart. One round per day.`,
      progress: (n: number, total: number) => `Question ${n} of ${total}`,
      optionsAria: 'Answer options',
      tagCorrect: 'Correct answer. ',
      tagWrong: 'Your answer. ',
      next: 'Next',
      back: 'Back to the path',
      empty: 'There are no questions for this axis yet.',
      score: (score: number, total: number) => `${score} of ${total} correct.`,
      resultPassed: 'Round passed',
      resultFailed: 'Round not passed',
      start: 'Start',
      gapNote: 'The trainer barely measures this axis. The first step comes from a self-check:',
      gapButton: (axis: string) => `Take the self-check: ${axis}`,
      statusNone: 'Not started',
      statusOpen: 'No passed rounds yet',
      statusOne: (date: string) => `Passed 1 of 2, the next counting round is from ${date}`,
      statusOneReady: 'Passed 1 of 2, the pause is over: the next passed round counts the axis',
      statusDone: 'Counted',
      statusToday: (date: string) => `You already did a round today, the next one is from ${date}`,
    },
  },
  /* Return from Lab (#lab-done=...): a toast and a mark on the pipeline card. */
  labDone: {
    toast: {
      pipeline: 'Pipeline built in Lab.',
      practiceSql: 'The SQL practice in Lab is counted.',
      practicePython: 'The Python practice in Lab is counted.',
    },
    mark: 'Built in Lab ✓',
    buildTitle: 'Build it by hand in Lab: from a file to a dashboard',
    buildLead: 'The same path with no scaffolding: a file, cleaning, a model, a dashboard and an answer to the stakeholder question.',
    buildOpen: 'Open the build in Lab',
    buildDone: 'Passed ✓',
    card: {
      buildTitle: 'The hands-on build is counted',
      moreTitle: 'More is counted',
      refreshTitle: 'Refresh is counted',
      moved: 'On Path to a role these axes moved:',
      nextBuild: 'See how far you are from your role, or practise JOIN and GROUP BY first: More needs them.',
      nextPath: 'See how far you are from your role.',
      startGroupBy: 'Practise GROUP BY',
      startJoin: 'Practise JOIN',
      openPath: 'Path to a role',
      openPathFull: 'Open the path to a role',
      close: 'Close',
    },
    mdlBuild: 'Build it by hand in Lab: file, cleaning, model, dashboard, answer',
    open: 'Open the pipeline in Lab',
  },
  trackShort: {
    domain: 'Career',
    sql: 'SQL',
    python: 'pandas',
    model: 'Model',
  },
  fontSize: {
    aria: 'Font size: tap to switch',
  },
  theme: {
    aria: (current: 'system' | 'light' | 'dark') =>
      `Theme: ${current === 'system' ? 'system default' : current} (tap to switch)`,
  },
};
