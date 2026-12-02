import type { Locale } from './i18n/context';

/**
 * Сцены Gemini на отдельных шагах сюжета (разговор между делом и вступление
 * к заданию), не на первом дне недели: там `StoryWeekScene`. Ключ:
 * `<id дня>/<intro|interlude>/<номер шага>`. Файл лежит в `public/story/`
 * (1376×768), уходит в precache service worker (postbuild-sw.mjs). Подписи
 * нет, только alt. Манифест в коде, а не проба сети: офлайн-PWA не дёргает 404.
 *
 * Картинка на шаге заменяет старую SVG-сцену этого шага (если она была),
 * поэтому на шаге всегда одна сцена. Выбор шагов: аудит
 * `shots/gemini/2026-11-17-b2/story-image-audit.md`, пункты 2, 4, 7, 8, 9, 12
 * (пункт 12: день 25, вступление py-046, вариант v2 выбран хозяином 2026-11-19).
 * Пачка 4 (`shots/gemini/2026-12-01-pack/`, v1, 2026-12-02): шаг по полю «Зачем»;
 * там, где у вступления своя учебная SVG-схема (дни 16, 17), сцена встала на
 * следующий шаг без схемы, а на дне 8 вступление 0 занято рисунком TwoStepFigure.
 */
export const STORY_STEP_SCENES: Readonly<Record<string, { file: string; alt: Record<Locale, string> }>> = {
  'day-5-shelf-or-demand/intro/0': {
    file: 'scene-shelf-vs-demand',
    alt: {
      ru: 'Две витрины с напитками. Слева почти пустая полка с несколькими бутылками бренда и покупатель, который не может его взять. Справа полный ряд тех же бутылок на уровне глаз и покупатель, который проходит мимо.',
      en: 'Two drink aisles. Left: an almost empty shelf with a few bottles of the brand and a shopper who cannot buy it. Right: a full row of the same bottles at eye level and a shopper walking past.',
    },
  },
  'day-7-promo-or-price/interlude/2': {
    file: 'scene-private-label',
    alt: {
      ru: 'Магазинная полка: почти всё занято одинаковыми бутылками собственной марки сети, бренд сдвинут в угол нижней полки, продавец ставит рядом новый лоток.',
      en: 'A store shelf: most of it holds identical private-label bottles, the brand is pushed to the corner of the lower shelf, and a clerk slides a new tray in beside it.',
    },
  },
  'day-11-what-they-decide/intro/0': {
    file: 'scene-three-users',
    alt: {
      ru: 'Три человека, три кадра: торговый представитель у входа в магазин с планшетом, закупщик на складе с папкой, руководитель у экрана с растущим графиком.',
      en: 'Three people, three frames: a field rep at a shop entrance with a tablet, a purchaser in a warehouse with a binder, a manager at a screen with a rising chart.',
    },
  },
  'day-14-raw-layer/intro/0': {
    file: 'scene-raw-exports',
    alt: {
      ru: 'К одному лотку на столе стекаются разные источники: чековая лента, складской сканер, стопка накладных, ноутбук с таблицей. Сбоку аккуратная папка с готовыми таблицами.',
      en: 'Different sources pour into one tray on a desk: a receipt roll, a warehouse scanner, a stack of delivery slips, a laptop with a table. Aside, a tidy binder of finished tables.',
    },
  },
  'day-15-conclusion-first/intro/0': {
    file: 'scene-car-two-lines',
    alt: {
      ru: 'Руководитель на заднем сиденье машины между встречами смотрит на экран телефона; за окном размытый город.',
      en: 'A director in the back seat of a car between meetings looks at a phone screen; a blurred city outside the window.',
    },
  },
  'w2-sat-list-for-ito/intro/0': {
    file: 'scene-field-team',
    alt: {
      ru: 'Проход небольшого супермаркета: женщина в оливковой полевой куртке с планшетом слушает продавщицу в фартуке, а та показывает на полку с напитками, где в среднем ряду пустует место.',
      en: 'An aisle of a small supermarket: a woman in an olive field jacket with a tablet listens to a clerk in an apron, who points at a drinks shelf with an empty gap in the middle row.',
    },
  },
  'day-8-two-steps/intro/1': {
    file: 'scene-warehouse-vs-kiosk',
    alt: {
      ru: 'Две половины кадра. Слева огромный склад интернет-магазина: бесконечные стеллажи, конвейер с коробками, грузовик у ворот. Справа крошечный уличный ларёк с продавцом и покупателем, а дальше по улице ещё несколько таких же.',
      en: 'Two halves of one frame. Left: a huge online-shop warehouse with endless racks, a conveyor of boxes and a truck at the dock. Right: a tiny street kiosk with a shopkeeper and a customer, and a few more like it down the street.',
    },
  },
  'day-12-three-answers/intro/0': {
    file: 'scene-two-numbers',
    alt: {
      ru: 'Переговорная утром: женщина в тёмном жакете и седой мужчина в костюме сидят друг напротив друга, каждый держит палец на своём отчёте, и отчёты разные; вежливый, но напряжённый спор.',
      en: 'A meeting room in the morning: a woman in a dark jacket and a grey-haired man in a suit sit across from each other, each with a finger on their own report, and the reports differ; a polite but tense dispute.',
    },
  },
  'day-13-against-what/interlude/2': {
    file: 'scene-two-signs',
    alt: {
      ru: 'Тихая улица: два одинаковых магазина одной сети стоят рядом, но узоры на вывесках у них разные. Женщина в оливковой куртке с планшетом смотрит на вывески и озадаченно наклоняет голову.',
      en: 'A quiet street: two identical shops of the same chain stand side by side, but the patterns on their signs differ. A woman in an olive jacket with a tablet looks up at the signs, head tilted, puzzled.',
    },
  },
  'day-16-another-tool/intro/1': {
    file: 'scene-setouchi-partner',
    alt: {
      ru: 'Двор склада дистрибьютора у тихой гавани: молодой менеджер в рубашке пожимает руку пожилому владельцу в рабочей куртке и кепке; за ними открытые ворота склада с паллетами, фургон и рабочий с тележкой.',
      en: 'The yard of a distributor warehouse by a quiet harbour: a young manager in a shirt shakes hands with an older owner in a work jacket and cap; behind them open warehouse doors with pallets, a van and a worker with a hand truck.',
    },
  },
  'day-17-masks/intro/1': {
    file: 'scene-promo-cancelled',
    alt: {
      ru: 'Один угол офиса дважды. Осенью молодой менеджер с воодушевлением показывает вперёд, на стене промо-плакаты. Через несколько недель стена пустая, плакаты скатаны в тубус на столе, а он сидит со скрещёнными руками и грустной полуулыбкой.',
      en: 'The same office corner twice. In autumn a young manager points ahead with energy, promo posters on the wall. A few weeks later the wall is bare, the posters are rolled up in a tube on the desk, and he sits with arms crossed and a rueful half-smile.',
    },
  },
  'day-20-whose-spike/intro/0': {
    file: 'scene-spike-trucks',
    alt: {
      ru: 'Осенний двор склада дистрибьютора: очередь грузовиков к открытым воротам, двор заставлен паллетами с коробками больше обычного, между ними погрузчики и рабочие; мужчина с планшетом задумчиво смотрит на поставку.',
      en: 'A distributor warehouse yard in autumn: a queue of trucks at the open doors, the yard crowded with more pallets of cartons than usual, forklifts and workers among them; a man with a clipboard watches the delivery thoughtfully.',
    },
  },
  'w5-sat-five-months-of-what/intro/0': {
    file: 'scene-dusty-corner',
    alt: {
      ru: 'Склад дистрибьютора днём: посередине аккуратные паллеты в плёнке, рабочий увозит коробки на тележке. В дальнем углу у стены забытая стопка пыльных коробок с выцветшей бирюзовой полосой и метла рядом.',
      en: 'A distributor warehouse in the afternoon: tidy wrapped pallets in the middle and a worker wheeling cartons away. In the far corner by the wall, a forgotten stack of dusty cartons with a faded teal stripe and a broom beside it.',
    },
  },
  'day-25-flow-and-level/intro/0': {
    file: 'scene-flow-vs-level',
    alt: {
      ru: 'Склад дистрибьютора: слева рабочий вкатывает на тележке небольшую стопку коробок, справа другой вывозит такую же к фургону, а посреди склада стоят высокие паллеты с нетронутым запасом.',
      en: 'A distributor warehouse: on the left a worker wheels in a small stack of cases, on the right another wheels out an equal stack to a van, and in the middle stand tall pallets of untouched stock.',
    },
  },
};

/**
 * Широкие версии двух растровых кадров (StoryPhoto): `desk-morning-wide.webp` и
 * `desk-evening-wide.webp` в `public/story/`, 21:9. От 1024px браузер берёт их через
 * `<picture>`, на телефоне всегда обычный 16:9. Включается флагом, а не пробой сети:
 * пока файла нет, флаг false, запроса и 404 нет, края кадра размыты, как раньше.
 * Положил файл, поставил true: гейт test:story-scenes проверяет, что файл на месте.
 */
export const STORY_PHOTO_WIDE: Readonly<Record<'morning' | 'evening', boolean>> = {
  morning: true,
  evening: true,
};

export const stepSceneKey = (missionId: string, kind: string, step: number): string => `${missionId}/${kind}/${step}`;
