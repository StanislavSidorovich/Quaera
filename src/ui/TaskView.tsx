import { Fragment, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import type { Task, TaskStep, Trap } from '../content/types';
import { taskLiterals, taskTables } from '../content';
import type { Executor, GradeResult, Preview, SchemaDoc } from '../engine/types';
import { gradeBlanks } from '../engine/textGrade';
import { useI18n } from '../i18n/context';
import { labShare, labUrl, openLab, tablesInCode } from '../labLink';
import { LAB_BUILD, openFamilyLink } from '../links';
import { CodeEditor } from './CodeEditor';
import { renderFeedback, type FeedbackSource } from './feedback';
import { clearInsertTarget, insertViaTarget, setInsertTarget } from './insertTarget';
import { CodeBlock, hangLead, hangStyle } from './CodeBlock';
import { ResultTable } from './ResultTable';
import { PredictResult } from './PredictResult';
import { ResultInset } from './ResultInset';
import { AfterReply } from './AfterReply';
import { ProseText } from './ProseOps';
import { TokenPanel, useKeyboardOpen, useTokensOpen } from './TokenPanel';
import { RunLogFigure } from './RunLogFigure';
import { WavesStep, blankWavesState, type WavesState } from './WavesStep';
import { RelateStep, blankRelateState, type RelateState, type RelateStepDef } from './RelateStep';
import { SpotStep, blankSpotState, type SpotState } from './SpotStep';
import { flowOf } from '../engine/relate';

/**
 * Экран задания.
 *
 * Три режима ввода — не украшение, а адаптация к обстоятельствам: predict
 * читается одной рукой в дороге, fill даёт строительные леса на новом приёме,
 * write требует полного восстановления из памяти. Один и тот же навык
 * проходит все три ступени по мере освоения.
 *
 * Экран разделён на две части, и граница между ними — не косметика.
 * `TaskView` — оболочка задания: шапка, счётчик шагов, разбор и переход
 * дальше; она же держит состояние **между** шагами. `StepView` — один шаг:
 * редактор или варианты ответа, проверка, подсказки, сдача. Одношаговое
 * задание — тот же массив на один элемент (см. resolveSteps), поэтому двух
 * реализаций одного экрана не существует: 232 существующих задания
 * и двухэтапное проигрываются одним и тем же кодом.
 */

/** Первая подсказка открывается не сразу: пауза на самостоятельную попытку. */
const HINT_DELAY_SEC = 20;

/** Сколько секунд паузы осталось до первой подсказки — считается от первого показа шага, а не от монтирования. */
const remainingWait = (startedAt: number) =>
  Math.max(0, HINT_DELAY_SEC - Math.floor((Date.now() - startedAt) / 1000));

export interface TaskOutcome {
  correct: boolean;
  wrongAttempts: number;
  hintsUsed: number;
}

/**
 * Черновик одного шага — всё, что человек успел сделать на нём и что обязано
 * пережить уход на карточку теории и возврат обратно.
 *
 * Хранится не здесь, а в App (см. taskDrafts): экран задания перемонтируется
 * на каждом переходе по шагам занятия, и любое состояние внутри него уходит
 * вместе с набранным запросом. Пока вернуться на шаг было нельзя, этого не
 * было видно; с появлением возврата это стало главным способом потерять работу.
 *
 * `running` в черновик не входит намеренно: незавершённый запрос к исполнителю
 * уезжает вместе с экраном, и восстановленное «идёт проверка» было бы враньём
 * про процесс, которого уже нет.
 */
export interface StepDraft {
  code: string;
  blanks: string[];
  chosen: number | null;
  /**
   * Текущий порядок пунктов шага `order` — индексы `step.items` слева направо.
   *
   * Пустой массив у всех прочих шагов, и он же — «порядок ещё не разложен».
   * Восстановление из хранилища и правка контента лечатся одним и тем же
   * условием на экране (длина не сошлась — разложить заново), поэтому
   * версия хранилища не двигается и старое незаконченное занятие не теряется.
   */
  arrangement: number[];
  /** Раскладка шага `waves`: карточки по колонкам, условия стрелок, запущен ли журнал. */
  waves?: WavesState;
  /** Связи шага `relate`: проведённые пары, выбранная колонка, результат последней проверки. */
  relate?: RelateState;
  /** Отметки шага `spot`: ключи клеток и «Всё в порядке». */
  spot?: SpotState;
  preview: Preview | null;
  expected: Preview | null;
  feedback: FeedbackSource | null;
  solved: boolean;
  wasCorrect: boolean;
  wrongAttempts: number;
  hintsShown: number;
  /** Момент первого показа шага: пауза перед первой подсказкой не начинается заново при возврате. */
  startedAt: number;
  mobilePanel: 'brief' | 'work' | 'results';
}

/**
 * Черновик задания: где человек внутри задания и что он сделал на каждом шаге.
 *
 * Массив, а не одно состояние на задание, — ровно то, ради чего заводился
 * многошаговый тип: шаг интерпретации обязан видеть результат расчётного шага,
 * а возврат назад — застать свой запрос там, где его оставили. Шаги, до
 * которых человек не дошёл, в массиве отсутствуют: черновик заводится
 * в момент первого входа на шаг, иначе двадцатисекундная пауза перед
 * подсказкой оказалась бы уже истёкшей к моменту, когда шаг наконец открыли.
 */
export interface TaskDraft {
  stepIndex: number;
  steps: StepDraft[];
  /**
   * Попытка уже отдана наверх (onSettle). Флаг в черновике, а не только
   * множество у родителя: черновик живёт столько же, сколько само решение
   * (занятие, ход кампании), и при возврате на решённое задание или после
   * перемонтирования экрана второй записи не будет, даже если родительский
   * счётчик «уже зачёл» успел обнулиться (StoryMode держит его в ref).
   */
  recorded?: boolean;
}

export interface TaskDraftStore {
  read: (taskId: string) => TaskDraft | undefined;
  write: (taskId: string, draft: TaskDraft) => void;
}

/**
 * Шаги задания. Одношаговое поднимается в тот же массив на один элемент.
 *
 * Подъём, а не развилка «если steps есть — новый экран, иначе старый»:
 * развилка означала бы две реализации проверки, подсказок и черновика,
 * и они разошлись бы молча — тем же способом, каким в этом проекте уже
 * расходились бы второй счёт мастерства и второй список связей таблиц.
 */
export function resolveSteps(task: Task): TaskStep[] {
  if (task.steps?.length) return task.steps;
  if (task.mode === 'order') {
    return [
      {
        kind: 'order',
        question: task.orderQuestion ?? '',
        items: task.items ?? [],
        scenario: task.scenario,
        figure: task.figure,
        hints: task.hints,
      },
    ];
  }
  if (task.mode === 'waves') {
    return [
      {
        kind: 'waves',
        question: task.orderQuestion ?? '',
        items: task.waveItems ?? [],
        waves: task.waves ?? 3,
        scenario: task.scenario,
        hints: task.hints,
      },
    ];
  }
  if (task.mode === 'relate') {
    return [
      {
        kind: 'relate',
        question: task.orderQuestion ?? '',
        relate: task.relate ?? { tables: [], traps: [] },
        scenario: task.scenario,
        hints: task.hints,
      },
    ];
  }
  if (task.mode === 'spot') {
    return [
      {
        kind: 'spot',
        question: task.orderQuestion ?? '',
        spot: task.spot ?? { sql: '', head: [], rows: [], mutate: [], decoys: [] },
        hints: task.hints,
      },
    ];
  }
  if (task.mode === 'predict') {
    return [
      {
        kind: 'interpret',
        question: task.predictQuestion ?? '',
        options: task.options ?? [],
        hints: task.hints,
        predictSql: task.predictSql,
        scenario: task.scenario,
        figure: task.figure,
      },
    ];
  }
  return [
    {
      kind: 'compute',
      mode: task.mode,
      goal: '',
      starter: task.starter,
      template: task.template,
      blanks: task.blanks,
      blankHints: task.blankHints,
      solution: task.solution ?? '',
      orderMatters: task.orderMatters,
      hints: task.hints,
      traps: task.traps,
    },
  ];
}

/**
 * Раскладка пунктов на экране: перестановка, детерминированная от id задания.
 *
 * Детерминированная — чтобы возврат на шаг не перетасовывал список заново
 * (человек запомнил, где что лежало, и второй показ обязан выглядеть так же).
 *
 * **И заведомо не тождественная**: последней строкой перестановка, случайно
 * совпавшая с правильной, поворачивается на один. Иначе существовал бы
 * класс заданий, решаемых бездействием, и ловить его пришлось бы гейтом —
 * то есть проверять свойство, которое дешевле сделать невозможным.
 */
export function shuffledOrder(seed: string, n: number): number[] {
  const idx = [...Array(n).keys()];
  // FNV-1a по строке id — нужна воспроизводимость, а не качество хеша.
  let h = 2166136261;
  for (let i = 0; i < seed.length; i++) {
    h ^= seed.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  const rnd = () => {
    h = Math.imul(h ^ (h >>> 15), 2246822507);
    h ^= h >>> 13;
    return (h >>> 0) / 4294967296;
  };
  for (let i = n - 1; i > 0; i--) {
    const j = Math.floor(rnd() * (i + 1));
    [idx[i], idx[j]] = [idx[j], idx[i]];
  }
  if (n > 1 && idx.every((v, i) => v === i)) idx.push(idx.shift() as number);
  return idx;
}

/** Пустой черновик шага — то самое состояние, с которого шаг начинается впервые. */
export function blankStepDraft(step: TaskStep): StepDraft {
  const template = step.kind === 'compute' ? step.template : undefined;
  return {
    code: step.kind === 'compute' ? step.starter ?? '' : '',
    blanks: new Array(template ? template.split('___').length - 1 : 0).fill(''),
    chosen: null,
    arrangement: [],
    preview: null,
    expected: null,
    feedback: null,
    solved: false,
    wasCorrect: false,
    wrongAttempts: 0,
    hintsShown: 0,
    startedAt: Date.now(),
    mobilePanel: 'brief',
  };
}

/** Пустой черновик задания: первый шаг заведён, остальные — по мере входа на них. */
export function blankDraft(task: Task): TaskDraft {
  return { stepIndex: 0, steps: [blankStepDraft(resolveSteps(task)[0])] };
}

interface Props {
  task: Task;
  executor: Executor;
  schema: SchemaDoc | null;
  /** Хранилище черновиков занятия — см. TaskDraft. */
  drafts: TaskDraftStore;
  /** Название навыка задания — для пилюли рядом с уровнем. */
  skillTitle: string;
  /**
   * Задание закрыто (последний шаг решён или разобран): попытку пора писать
   * в прогресс и SRS. Зовётся в момент «Верно», а не по кнопке «Дальше»:
   * до 2026-12-02 запись висела на кнопке, и человек, увидевший «Верно»
   * и ушедший на главную, терял попытку целиком (аудит Gemini 12-02, п.7).
   * Один раз на черновик (см. TaskDraft.recorded); родитель всё равно
   * стережёт дубли по id задания: в dev StrictMode эффект идёт дважды.
   */
  onSettle: (o: TaskOutcome) => void;
  /** Кнопка «Дальше» на последнем шаге: только переход, запись уже сделана в onSettle. */
  onDone: () => void;
  /** Открывает шторку схемы; с именем таблицы — сразу раскрытой на ней (чип). */
  onOpenSchema: (table?: string) => void;
  /**
   * Открыть карточку приёма этого навыка. Отсутствует, если в очереди
   * занятия её не было (навык уже введён раньше), — тогда пилюля навыка
   * остаётся текстом без клика, а не ведёт наружу из занятия.
   */
  onOpenLesson?: () => void;
  /**
   * Реплика персонажа про сданный результат — только у заданий режима
   * истории (см. StoryStep.after). Стоит рядом с разбором, потому что это
   * то же место разговора: разбор объясняет решение, реплика показывает,
   * что с ним стало дальше. Своего экрана ей не дают намеренно — в дне
   * из семи экранов восьмой ради одной фразы читался бы как заминка.
   */
  afterNote?: { from: string; text: string };
  /** Кнопка озвучки реплики после задания (проба ?voice=1) и подсветка, пока она звучит. */
  afterVoice?: ReactNode;
  afterSpeaking?: boolean;
  /** Слот записи реплики после задания в манифесте озвучки. */
  afterClipId?: string;
  /**
   * Не показывать метку уровня. В кампании ступень задаёт день, а не уровень
   * трека: L5 на пятнице новичка пугает, L2 на субботе после него читается
   * откатом. В обычном занятии метка остаётся — там она и есть ступень.
   */
  hideLevel?: boolean;
  /**
   * Слова панели вставки, встреченные в кампании к этому шагу (storyPanelWords
   * в App.tsx). Только из StoryMode: в кампании ступень задаёт день, и панель
   * по уровню задания показывала бы слова следующих частей.
   */
  panelWords?: string[];
  /** Это задание — передышка занятия (см. isRest в App.tsx), не обычный шаг. */
  isRest?: boolean;
  /** Это задание вернуло навык, проваленный раньше в этом занятии (см. isRetry в App.tsx). */
  isRetry?: boolean;
  /**
   * `task.brief`/`task.goal`, уже размеченные глоссарием (см. GlossaryText.tsx),
   * — приходят только из StoryMode, где есть понятие «дня» и состояние
   * «показано сегодня». В обычном занятии (App.tsx зовёт TaskView без этих
   * пропсов) текст остаётся обычной строкой — дня без кампании не бывает,
   * подчёркивать там нечего.
   */
  glossaryBrief?: ReactNode;
  glossaryGoal?: ReactNode;
  /**
   * Исполнитель ещё не готов запускать код (ждёт согласия на скачивание
   * или качает рантайм) — строка, почему. Пока она есть, «Выполнить» и
   * «Проверить» у расчётного шага выключены, а строка стоит под ними
   * вместо обычной подписи: иначе клик уходит в init(), который ждёт
   * согласия, и кнопка висит на «…» без объяснения. Шаги interpret и
   * order рантайм не трогают и остаются рабочими.
   */
  notReadyNote?: string;
}

export function TaskView({
  task,
  executor,
  schema,
  drafts,
  skillTitle,
  onSettle,
  onDone,
  onOpenSchema,
  onOpenLesson,
  afterNote,
  afterVoice,
  afterSpeaking,
  afterClipId,
  hideLevel,
  panelWords,
  isRest,
  isRetry,
  glossaryBrief,
  glossaryGoal,
  notReadyNote,
}: Props) {
  const { t } = useI18n();
  const steps = useMemo(() => resolveSteps(task), [task]);
  /**
   * Стартовое состояние берётся из черновика этого задания, а не из пустоты:
   * человек, ушедший на карточку теории и вернувшийся, застаёт свой запрос,
   * открытые подсказки и результат проверки ровно там, где их оставил.
   */
  const [draft, setDraft] = useState<TaskDraft>(() => drafts.read(task.id) ?? blankDraft(task));

  /**
   * Смена задания без перемонтирования. Сейчас её не бывает — App рендерит
   * экран с `key={task.id}`, — но компонент не должен на это полагаться:
   * состояние принадлежит заданию, а не позиции в дереве. Эффект нарочно
   * ничего не делает на монтировании (сравнение с shownTaskId): иначе он
   * затирал бы только что восстановленный черновик пустыми значениями.
   */
  const shownTaskId = useRef(task.id);
  useEffect(() => {
    if (shownTaskId.current === task.id) return;
    shownTaskId.current = task.id;
    setDraft(drafts.read(task.id) ?? blankDraft(task));
  }, [task, drafts]);

  /**
   * Черновик пишется после каждого рендера, без списка зависимостей.
   *
   * Хранилище — обычный Map в ref у App: запись в него ничего не
   * перерисовывает, поэтому дешевле писать всегда, чем перечислять
   * зависимости и завести лишний источник ошибок — забытое поле здесь
   * означало бы молча потерянную работу человека.
   */
  useEffect(() => {
    drafts.write(task.id, draft);
  });

  /** Заводит черновики всех шагов до i включительно — см. TaskDraft про ленивое заведение. */
  const grown = (list: StepDraft[], i: number): StepDraft[] => {
    const next = [...list];
    while (next.length <= i) next.push(blankStepDraft(steps[next.length]));
    return next;
  };

  const patchStep = (i: number, p: Partial<StepDraft> | ((d: StepDraft) => Partial<StepDraft>)) =>
    setDraft((d) => {
      const list = grown(d.steps, i);
      list[i] = { ...list[i], ...(typeof p === 'function' ? p(list[i]) : p) };
      return { ...d, steps: list };
    });

  const goStep = (i: number) => {
    setDraft((d) => ({ ...d, stepIndex: i, steps: grown(d.steps, i) }));
    window.scrollTo({ top: 0 });
  };

  const index = Math.min(draft.stepIndex, steps.length - 1);
  const step = steps[index];
  const stepDraft = draft.steps[index] ?? blankStepDraft(step);
  const last = index === steps.length - 1;

  /**
   * Что интерпретируется на шаге `interpret`: результат предыдущего расчётного
   * шага. Свой — когда расчёт сошёлся; эталонный — когда нет.
   *
   * Второго варианта не должно было бы существовать, если бы шаг
   * интерпретации открывался только после верного расчёта. Он открывается
   * всегда: интерпретация — ценная половина задания, и человек, застрявший
   * на запросе, иначе ни разу не увидит, ради чего этот запрос писался.
   * Цена решения — честная подпись под таблицей, а не тихая подмена.
   */
  const prevStep = index > 0 ? steps[index - 1] : null;
  const prevDraft = index > 0 ? draft.steps[index - 1] : undefined;
  const carried = step.kind === 'interpret' ? prevDraft?.preview ?? prevDraft?.expected ?? null : null;
  /*
   * Подпись под таблицей выведена из того, сошёлся ли расчёт, а не из того,
   * откуда взялась таблица. Разница видна ровно в одном месте и стоила бы
   * вранья: после перезагрузки своя таблица не восстанавливается (она
   * производная), эталон догружается заново — и человек, решивший шаг верно,
   * прочитал бы под своими же числами «расчёт не сошёлся». Когда расчёт
   * сошёлся, обе таблицы совпадают по определению — на этом и стоит весь тип.
   */
  const carriedModel =
    step.kind === 'interpret' && prevStep?.kind === 'relate'
      ? { step: prevStep, state: prevDraft?.relate ?? blankRelateState(prevStep, schema) }
      : null;
  const carriedIsReference = step.kind === 'interpret' && prevDraft !== undefined && !prevDraft.wasCorrect;

  /**
   * Таблица в черновик не сохраняется (она производная, см. StoredDraft),
   * поэтому после перезагрузки интерпретировать было бы нечего — выполняем
   * эталон предыдущего шага один раз. Ref, а не состояние: повторный запуск
   * ничего бы не изменил, а гонку с первым завёл бы.
   */
  const fetching = useRef(false);
  useEffect(() => {
    if (step.kind !== 'interpret' || carried || !prevStep || prevStep.kind !== 'compute') return;
    if (fetching.current || !prevStep.solution) return;
    fetching.current = true;
    executor
      .exec(prevStep.solution)
      .then((r) => patchStep(index - 1, { expected: r }))
      .catch(() => undefined)
      .finally(() => {
        fetching.current = false;
      });
  }, [step, carried, prevStep, index, executor]);

  /**
   * Результат, о котором говорит реплика after: последний шаг-расчёт, если он
   * же последний шаг задания (у predict/order/waves таблицы нет, а у расчёта
   * с интерпретацией таблица и так стоит слева). Свой, если сошёлся; иначе
   * эталон. Таблица не хранится в черновике, поэтому после перезагрузки её
   * догоняет эффект ниже, выполняя эталон один раз.
   */
  const schemaTableNames = useMemo(() => schema?.tables.map((s) => s.table) ?? [], [schema]);
  /** Разбор целиком. У interpret его рисует сам StepView в левой колонке под вставкой результата. */
  const explainCard = (
    <div className="card">
      <h2>{t.task.explainTitle}</h2>
      <p style={{ margin: 0, fontSize: 14, lineHeight: 1.6 }}>{task.explain}</p>
    </div>
  );
  const lastIdx = steps.length - 1;
  const lastStep = steps[lastIdx];
  const pinSrc = lastStep.kind === 'compute' ? draft.steps[lastIdx] : undefined;
  const pinNeeded = Boolean(afterNote) && last && Boolean(pinSrc?.solved);
  const pinned = pinNeeded && pinSrc ? (pinSrc.wasCorrect ? pinSrc.preview ?? pinSrc.expected : pinSrc.expected ?? pinSrc.preview) : null;
  const pinFetching = useRef(false);
  useEffect(() => {
    if (!pinNeeded || pinned || pinFetching.current || notReadyNote !== undefined) return;
    if (lastStep.kind !== 'compute' || !lastStep.solution) return;
    pinFetching.current = true;
    executor
      .exec(lastStep.solution)
      .then((r) => patchStep(lastIdx, { expected: r }))
      .catch(() => undefined)
      .finally(() => {
        pinFetching.current = false;
      });
  }, [pinNeeded, pinned, lastStep, lastIdx, executor, notReadyNote]);

  /** Таблицы этого задания — для чипов над условием, см. taskTables. */
  const tables = useMemo(() => taskTables(task, schema), [task, schema]);

  // Только расчётный шаг: интерпретация уже держит данные и ответ рядом двумя
  // колонками (.task-situation/.task-answer), и той же тройной развязки
  // там не нужно.
  const tabbed = step.kind === 'compute';
  const mobilePanel = stepDraft.mobilePanel;

  /**
   * Постановка задачи над редактором — то же, что стоит в шапке на вкладке
   * «Условие», но её видно, не переключаясь туда.
   *
   * До 2026-09-18 сюда же попадал task.brief (у одношагового задания):
   * `task.goal` часто ссылается на него местоимением («эти два бренда»),
   * и без brief не читается. На практике это давало полный дубль вкладки
   * «Условие» на вкладке «Код» — она читалась написанной впустую (замечание
   * с живого прохода недели 1). Теперь над редактором только goal, а имена,
   * на которые он ссылается местоимением, доступны чипом рядом с полем ввода
   * (см. knownLiterals ниже) — вставляются касанием, не печатаются заново.
   *
   * `||`, не `??`: у автособранного одношагового `step.goal` — пустая
   * строка (см. resolveSteps), а не undefined, и `??` через неё
   * не провалился бы к task.goal вовсе.
   */
  const singleStep = steps.length === 1;
  const workGoal = step.goal ? <ProseText text={step.goal} /> : singleStep ? glossaryGoal ?? <ProseText text={task.goal} /> : null;

  /**
   * Итог задания — сумма по шагам. Верно только тогда, когда верны все шаги:
   * посчитал и не понял, что посчитал, — это не решённое задание, и интервал
   * повторения обязан это отражать.
   */
  const settled = draft.steps.length === steps.length && draft.steps[steps.length - 1]?.solved === true;
  useEffect(() => {
    if (!settled || draft.recorded) return;
    setDraft((d) => ({ ...d, recorded: true }));
    onSettle({
      correct: draft.steps.every((s) => s.wasCorrect),
      wrongAttempts: draft.steps.reduce((n, s) => n + s.wrongAttempts, 0),
      hintsUsed: draft.steps.reduce((n, s) => n + s.hintsShown, 0),
    });
    // Только по смене «закрыто»: исход берётся с черновика в этот момент.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [settled, draft.recorded]);
  const finish = () => onDone();

  return (
    <>
      {tabbed && (
        <div className="tabs task-mobile-tabs" role="tablist">
          <button
            role="tab"
            aria-pressed={mobilePanel === 'brief'}
            onClick={() => patchStep(index, { mobilePanel: 'brief' })}
          >
            {t.task.mobileTabBrief}
          </button>
          <button
            role="tab"
            aria-pressed={mobilePanel === 'work'}
            onClick={() => patchStep(index, { mobilePanel: 'work' })}
          >
            {t.task.mobileTabWork}
          </button>
          <button
            role="tab"
            aria-pressed={mobilePanel === 'results'}
            onClick={() => patchStep(index, { mobilePanel: 'results' })}
          >
            {t.task.mobileTabResults}
          </button>
        </div>
      )}

      <div className="card" data-mobile-hidden={tabbed && mobilePanel !== 'brief'}>
        <div style={{ display: 'flex', gap: 8, marginBottom: 10, flexWrap: 'wrap' }}>
          {!hideLevel && <span className="pill level">{t.task.levelLabel(task.level)}</span>}
          {isRest && (
            <span className="pill" title={t.task.restLabelTitle}>
              {t.task.restLabel}
            </span>
          )}
          {isRetry && (
            <span className="pill" title={t.task.retryLabelTitle}>
              {t.task.retryLabel}
            </span>
          )}
          {/*
           * Название навыка задания — раньше в шапке экрана стояло только
           * «Занятие», и понять, какая тема сейчас проходится, было неоткуда.
           * Кликабельна, только если карточка приёма этого навыка есть
           * в очереди занятия (см. onOpenLesson в App): иначе клик уводил бы
           * из занятия наружу без возможности продолжить с того же места.
           */}
          {skillTitle && (onOpenLesson ? (
            <button className="pill" onClick={onOpenLesson}>
              {skillTitle}
            </button>
          ) : (
            <span className="pill">{skillTitle}</span>
          ))}
          {/*
           * Режим показывается по шагу, а не по заданию: на двухэтапном они
           * разные, и пилюля «Написать запрос» над вариантами ответа была бы
           * прямой ложью про то, что сейчас делают.
           */}
          <span className="pill">
            {step.kind === 'interpret'
              ? t.task.modePredict
              : step.kind === 'order'
                ? t.task.modeOrder
                : step.kind === 'waves'
                  ? t.task.modeWaves
                  : step.kind === 'relate'
                  ? t.task.modeRelate
                  : step.kind === 'spot'
                  ? t.task.modeSpot
                  : step.mode === 'fill'
                  ? t.task.modeFill
                  : t.task.modeWrite}
          </span>
          {steps.length > 1 && <span className="pill">{t.task.stepLabel(index + 1, steps.length)}</span>}
          {/* Схема таблиц не нужна там, где запрос не пишут: задание про
              разговор с заказчиком к dim_product отношения не имеет. */}
          {!task.scenario && !task.figure && step.kind !== 'order' && step.kind !== 'waves' && step.kind !== 'relate' && step.kind !== 'spot' && prevStep?.kind !== 'relate' && (
            <button className="pill" onClick={() => onOpenSchema()} style={{ marginLeft: 'auto' }}>
              {t.task.schemaBtn}
            </button>
          )}
        </div>
        {/*
         * Таблицы этого задания — выведены из его же кода (см. taskTables),
         * не переписаны отдельным полем: второй источник правды разошёлся бы
         * при первой же правке запроса. Клик по имени открывает схему сразу
         * на этой таблице, а не общий список — незачем искать её среди
         * двенадцати. Пусто у domain (там нет кода вовсе) и у горстки заданий,
         * где данные собраны прямо в CTE, без обращения к таблицам датасета.
         */}
        {tables.length > 0 && (
          <div className="table-chips">
            {tables.map((name) => (
              <button key={name} className="table-chip" onClick={() => onOpenSchema(name)}>
                <code>{name}</code>
              </button>
            ))}
          </div>
        )}
        <h2 style={{ fontSize: 17 }}>{task.title}</h2>
        <p className="brief">{glossaryBrief ?? <ProseText text={task.brief} />}</p>
        <div className="goal">{glossaryGoal ?? <ProseText text={task.goal} />}</div>
        {/*
         * Переход к вкладке «Код» — только для `tabbed` (см. выше), то есть
         * только на узком экране и только на шаге `compute`: interpret/order
         * своей вкладки не имеют, переключать там нечего. Живой проход
         * (замечание недели 1, суббота) показал, что дочитавший условие до
         * конца не понимает, куда нажимать дальше — вкладки уже ушли выше
         * экрана. Кнопка стоит там, где человек в этот момент смотрит,
         * а не наверху, куда он уже не глядит; `.continue-to-work` в
         * styles.css скрывает её на ноутбуке тем же приёмом, что
         * `.tabs.task-mobile-tabs`, — там все три части и так рядом.
         */}
        {tabbed && (
          <button
            className="btn continue-to-work"
            onClick={() => {
              patchStep(index, { mobilePanel: 'work' });
              window.scrollTo({ top: 0 });
            }}
          >
            {t.task.continueToQuery}
          </button>
        )}
      </div>

      <StepView
        key={index}
        explainCard={last ? explainCard : null}
        task={task}
        step={step}
        workGoal={workGoal}
        draft={stepDraft}
        patch={(p) => patchStep(index, p)}
        executor={executor}
        schema={schema}
        carried={carried}
        carriedModel={carriedModel}
        carriedIsReference={carriedIsReference}
        panelWords={panelWords}
        tables={tables}
        onOpenSchema={onOpenSchema}
        notReadyNote={notReadyNote}
      />

      {stepDraft.solved && (
        <>
          {/* Разбор — про задание целиком, поэтому только после последнего шага. */}
          {last && step.kind !== 'interpret' && !afterNote && explainCard}
          {last && afterNote && (
            <AfterReply
              lead={step.kind !== 'interpret' ? explainCard : undefined}
              note={afterNote}
              voice={afterVoice}
              speaking={afterSpeaking}
              clipId={afterClipId}
              result={pinned}
              schemaTables={schemaTableNames}
              onOpenSchema={onOpenSchema}
            />
          )}
          {step.kind === 'compute' && (
            <details className="table-doc">
              <summary>{t.task.solutionSummary}</summary>
              <CodeBlock code={step.solution} style={{ border: 'none', borderRadius: 0 }} />
            </details>
          )}
          <button className="btn" onClick={last ? finish : () => goStep(index + 1)}>
            {last ? t.task.nextBtn : t.task.nextStepBtn}
          </button>
        </>
      )}

      {/*
       * Назад по шагам задания — как и назад по шагам занятия: перечитать
       * своё решение перед тем, как отвечать про его смысл. Переиграть шаг
       * это не даёт — закрытый шаг остаётся закрытым. На первом шаге кнопки
       * нет: назад оттуда ведёт наружу из задания, и для этого есть шапка.
       */}
      {index > 0 && (
        <button className="btn secondary" onClick={() => goStep(index - 1)}>
          {t.task.prevStepBtn}
        </button>
      )}
    </>
  );
}

/**
 * Один шаг задания: ввод или выбор, проверка, подсказки, сдача.
 *
 * Управляемый компонент — всё, что переживает уход с экрана, лежит в `draft`
 * у оболочки, а `patch` пишет туда же. Своё состояние здесь только то, что
 * не должно переживать ничего: идёт ли проверка прямо сейчас, запускали ли
 * зачтённый запрос ещё раз, какие пропуски подсвечены по последней проверке.
 */
function StepView({
  task,
  step,
  workGoal,
  draft,
  patch,
  executor,
  schema,
  carried,
  carriedModel,
  carriedIsReference,
  panelWords,
  tables,
  onOpenSchema,
  notReadyNote,
  explainCard,
}: {
  task: Task;
  step: TaskStep;
  /** Разбор для последнего шага; у interpret встаёт в левую колонку под запросом. */
  explainCard: ReactNode;
  /** Постановка задачи над редактором — см. довод у workGoal в TaskView. */
  workGoal: ReactNode;
  draft: StepDraft;
  patch: (p: Partial<StepDraft> | ((d: StepDraft) => Partial<StepDraft>)) => void;
  executor: Executor;
  schema: SchemaDoc | null;
  /** Результат предыдущего расчётного шага — то, что интерпретируется. */
  carried: Preview | null;
  /** Собранная на предыдущем шаге модель (шаг `relate`): её и интерпретирует следующий шаг. */
  carriedModel: { step: RelateStepDef; state: RelateState } | null;
  /** Показанная таблица — эталон, а не результат человека (расчёт не сошёлся). */
  carriedIsReference: boolean;
  /** См. panelWords у TaskView. */
  panelWords?: string[];
  /** Таблицы задания (taskTables) — для строки над кодом на узком экране. */
  tables: string[];
  onOpenSchema: (table?: string) => void;
  /** См. notReadyNote у TaskView. */
  notReadyNote?: string;
}) {
  const { t, locale } = useI18n();
  const [running, setRunning] = useState(false);
  /**
   * Зачтённое задание запускали заново. Не сохраняется и не восстанавливается
   * намеренно: это состояние одного взгляда на свой запрос, а не результат,
   * от которого что-то зависит дальше.
   */
  const [explored, setExplored] = useState(false);
  /** Пропуски, разошедшиеся с эталоном на последней проверке, — для подсветки полей. */
  const [wrongBlanks, setWrongBlanks] = useState<number[]>([]);
  const [waitLeft, setWaitLeft] = useState(() => remainingWait(draft.startedAt));

  useEffect(() => {
    if (waitLeft <= 0) return;
    const id = setInterval(() => setWaitLeft(remainingWait(draft.startedAt)), 1000);
    return () => clearInterval(id);
  }, [waitLeft, draft.startedAt]);

  const suggestions = useMemo(() => {
    if (!schema) return [];
    const tables = schema.tables.map((s) => s.table);
    const columns = [...new Set(schema.tables.flatMap((s) => s.columns.map((c) => c.name)))];
    return [...tables, ...columns];
  }, [schema]);

  /**
   * Таблицы этого задания — тот же источник, что у чипов над условием
   * (см. taskTables). Передаём в CodeEditor как засев панели колонок:
   * без него колонки появлялись только после того, как таблица уже
   * попала в текст, а SQL пишут SELECT → колонки → FROM, то есть колонки
   * нужны раньше, чем текст успевает назвать таблицу.
   */
  const knownTables = useMemo(() => taskTables(task, schema), [task, schema]);

  /**
   * Собственные имена задания (бренды, категории) — см. taskLiterals.
   * Тот же засев, что у knownTables, только чипом вставляется значение,
   * а не имя колонки: без brief над редактором (см. довод у workGoal
   * в TaskView) это единственный способ не печатать «Aqualis»/«Fruvia»
   * руками на экранной клавиатуре.
   */
  const knownLiterals = useMemo(() => taskLiterals(task, schema), [task, schema]);

  /** Финальный текст кода: для fill собирается из шаблона и введённых фрагментов. */
  const composedCode = useMemo(() => {
    if (step.kind !== 'compute') return '';
    if (step.mode !== 'fill' || !step.template) return draft.code;
    const parts = step.template.split('___');
    return parts.reduce((acc, part, i) => acc + part + (draft.blanks[i] ?? ''), '');
  }, [step, draft.code, draft.blanks]);

  /**
   * Исполнителя может не быть вовсе (трек model, см. executors.ts). Тогда
   * задание в режиме fill проверяется сверкой текста, а «Выполнить» просто
   * нечему выполнять — кнопки быть не должно.
   */
  /*
   * Раскладка пунктов: своя, если она сошлась по длине с контентом, иначе
   * свежая. Второе случается ровно в двух случаях — шаг открыт впервые
   * и черновик пуст; либо задание правили, и сохранённая раскладка ссылается
   * на пункты, которых больше нет.
   */
  const arrangement =
    step.kind === 'order' && draft.arrangement.length === step.items.length
      ? draft.arrangement
      : step.kind === 'order'
        ? shuffledOrder(task.id, step.items.length)
        : [];
  /** Раскладка волн: своя, если сошлась с карточками шага, иначе чистая (тот же довод, что у `arrangement`). */
  const wavesState: WavesState | undefined =
    step.kind === 'waves'
      ? draft.waves && step.items.every((i) => i.id in draft.waves!.placement) && draft.waves.gates.length === step.waves - 1
        ? draft.waves
        : blankWavesState(step)
      : undefined;
  const relateState: RelateState | undefined = step.kind === 'relate' ? draft.relate ?? blankRelateState(step, schema) : undefined;
  const spotState: SpotState | undefined = step.kind === 'spot' ? draft.spot ?? blankSpotState() : undefined;
  const runsCode = executor.runsCode !== false;
  /** Таблица визуала задания (Task.result): у многошагового только на последнем шаге. */
  const storedResult = task.result && (!task.steps?.length || task.steps[task.steps.length - 1] === step) ? task.result : undefined;
  /** Без исполнителя, готового к запуску, расчётный шаг не проверить — см. notReadyNote. */
  const notReady = step.kind === 'compute' && runsCode && notReadyNote !== undefined;

  /*
   * Там, где код исполняется, пустой пропуск оставлен допустимым намеренно:
   * SQLite и Python на нём дают настоящую ошибку, а `diagnose` превращает её
   * в содержательную подсказку — это работающая часть обучения, и отбирать
   * её у 19 существующих заданий незачем.
   *
   * Там, где сверка идёт текстом, такой ошибки не существует: пустой пропуск
   * дал бы просто «неверно» за недописанное. Поэтому здесь — и только здесь —
   * проверка ждёт, пока заполнены все поля.
   */
  const canSubmit =
    step.kind === 'order' || step.kind === 'waves' || step.kind === 'relate' || step.kind === 'spot'
      ? true
      : step.kind === 'interpret'
        ? draft.chosen !== null
        : !runsCode && step.mode === 'fill'
          ? draft.blanks.length > 0 && draft.blanks.every((b) => b.trim().length > 0)
          : composedCode.trim().length > 0;

  /**
   * Текст разбора собирается на рендере, а не в момент проверки: в черновике
   * лежит повод (см. ui/feedback.ts), и переключение языка меняет разбор
   * на месте, а не после перезагрузки — которая его как раз и закрепляла.
   */
  const feedback =
    draft.feedback &&
    renderFeedback(draft.feedback, {
      t,
      locale,
      runtime: task.track === 'python' ? 'python' : 'sql',
      suggestions,
      traps: step.kind === 'compute' ? step.traps?.map((tr) => tr.message) : undefined,
    });

  /**
   * Номер ловушки задания, с результатом которой совпал ответ человека.
   *
   * Сравнение — тот же `executor.grade`, только эталоном выступает код
   * ловушки: «совпал с ловушкой» значит ровно то же, что «совпал бы
   * с эталоном», если бы эталоном была эта ошибка. Второго сравнителя
   * не появляется. Цена — повторный прогон кода человека на каждую
   * ловушку, и платится она только на неверном ответе; ловушек у задания
   * одна-две. Сбой прогона ловушки не должен стоить человеку разбора:
   * тогда просто остаётся общий.
   */
  async function matchTrap(traps: Trap[] | undefined, orderMatters: boolean | undefined): Promise<number | undefined> {
    for (const [i, tr] of (traps ?? []).entries()) {
      try {
        const r = await executor.grade(composedCode, tr.code, { orderMatters });
        if (r.status === 'correct') return i;
      } catch {
        // см. шапку: молча к следующей
      }
    }
    return undefined;
  }

  async function handleRun() {
    if (step.kind !== 'compute') return;
    setRunning(true);
    // После зачёта «Верно» не стираем: оно относится к проверенному ответу,
    // а не к текущему прогону, и человек не должен решить, что потерял зачёт.
    // Ошибку исполнения ниже это не глушит — она перезапишет обратную связь.
    if (!draft.solved) patch({ feedback: null });
    if (draft.solved) setExplored(true);
    try {
      if (draft.solved) {
        /*
         * Зачёт уже стоит, но заметка про имена колонок — не вердикт, а факт
         * про запрос, который сейчас в редакторе. Если её не освежить, она
         * переживает любую правку алиасов: человек читает совет, исправляет
         * запрос, жмёт «Выполнить» — а внизу всё ещё «имена отличаются»
         * про алиасы, которых уже нет. sql_error/code_error ведут себя как
         * раньше: они и так перезаписывали обратную связь.
         */
        const res: GradeResult = await executor.grade(composedCode, step.solution, {
          orderMatters: step.orderMatters,
        });
        if (res.status === 'sql_error' || res.status === 'code_error') {
          patch({
            preview: null,
            feedback: {
              kind: 'execError',
              message: res.message,
              traceback: res.status === 'code_error' ? res.traceback : undefined,
              code: composedCode,
            },
          });
        } else if (res.status === 'correct') {
          patch({
            preview: res.preview,
            feedback: {
              kind: 'correct',
              expectedCols: res.comparison.columnNamesDiffer ? res.comparison.expectedCols : undefined,
            },
          });
        } else {
          /*
           * Зачёт уже стоит (draft.solved), а этот прогон — нет: `res.status`
           * здесь 'incorrect'. Раньше эта ветка не проверялась вовсе и любой
           * прогон после зачёта красился в «Верно» независимо от результата —
           * человек мог сдаться, посмотреть эталон, вписать свой неверный
           * запрос и увидеть зелёную рамку поверх него. `solved`/`wasCorrect`
           * не трогаем: они про сданный ответ, а не про этот прогон.
           */
          patch({
            preview: res.preview,
            feedback: { kind: 'reRunDiffers', comparison: res.comparison, code: composedCode },
          });
        }
      } else {
        const r = await executor.exec(composedCode);
        patch({ preview: r });
      }
    } catch (e) {
      const err = e as Error & { traceback?: string };
      patch({
        preview: null,
        feedback: { kind: 'execError', message: err.message, traceback: err.traceback, code: composedCode },
      });
    } finally {
      setRunning(false);
      // На узком экране Run/Check и есть момент, когда естественно
      // посмотреть результат, — переключаем вкладку сами, а не заставляем
      // тянуться до неё пальцем. На ноутбуке состояние ни на что не влияет.
      patch({ mobilePanel: 'results' });
    }
  }

  /**
   * «Открыть в Lab» (см. src/labLink.ts). Только у кода, который человек
   * пишет сам (write в треках sql и python): у fill, order и predict уносить
   * в песочницу нечего, кроме нашего же шаблона. И только после первой
   * проверки: до неё кнопка звала бы уйти из задания, не попробовав его здесь.
   * Уходит код из редактора, не эталон, даже после «Сдаться».
   */
  const labAllowed =
    step.kind === 'compute' &&
    step.mode === 'write' &&
    (task.track === 'sql' || task.track === 'python') &&
    schema !== null &&
    (draft.wrongAttempts > 0 || draft.wasCorrect) &&
    draft.code.trim().length > 0;
  /**
   * Адрес считается заранее, а не по клику: упаковка асинхронная
   * (CompressionStream), а окно после await браузер может счесть
   * всплывающим и не открыть. Пересчёт на каждую правку кода дешёвый.
   */
  const [labHref, setLabHref] = useState<string | null>(null);
  useEffect(() => {
    if (!labAllowed || !schema) {
      setLabHref(null);
      return;
    }
    const all = schema.tables.map((tb) => tb.table);
    const language = task.track === 'python' ? 'python' : 'sql';
    const used =
      language === 'python'
        ? all.filter((name) => knownTables.includes(name) || tablesInCode(draft.code, [name]).length > 0)
        : all;
    let live = true;
    labUrl(labShare(task.title, draft.code, language, used)).then(
      (url) => live && setLabHref(url),
      () => live && setLabHref(null)
    );
    return () => {
      live = false;
    };
  }, [labAllowed, schema, task.track, task.title, draft.code, knownTables]);

  /** Обмен соседей: единственная операция над порядком — см. довод у кнопок ниже. */
  function move(from: number, to: number) {
    if (draft.solved || to < 0 || to >= arrangement.length) return;
    const next = [...arrangement];
    [next[from], next[to]] = [next[to], next[from]];
    patch({ arrangement: next });
  }

  async function handleCheck() {
    // Волны проверяются запуском журнала (WavesStep.onResult), а не кнопкой «Проверить».
    if (step.kind === 'waves') return;
    // Связи проверяет кнопка внутри RelateStep (onResult), не общая «Проверить».
    if (step.kind === 'relate') return;
    // Отчёт проверяют кнопки внутри SpotStep (onResult).
    if (step.kind === 'spot') return;
    if (step.kind === 'order') {
      /*
       * Всё или ничего, и без указания, какие пункты уже на местах.
       *
       * Число верных позиций превращает задание в перебор: двигаешь пункт,
       * смотришь на счётчик, повторяешь — и рассуждение, ради которого вид
       * задания и заводился, пропадает целиком. Незнающему остаются подсказки,
       * они здесь и есть штатный путь.
       */
      const correct = arrangement.every((v, i) => v === i);
      patch((d) => ({
        arrangement,
        solved: correct,
        wasCorrect: correct,
        wrongAttempts: d.wrongAttempts + (correct ? 0 : 1),
        feedback: correct ? { kind: 'correct' } : { kind: 'orderWrong' },
      }));
      return;
    }

    if (step.kind === 'interpret') {
      const correct = step.options[draft.chosen ?? -1]?.correct === true;
      patch((d) => ({
        solved: true,
        wasCorrect: correct,
        wrongAttempts: d.wrongAttempts + (correct ? 0 : 1),
        feedback: correct ? { kind: 'correct' } : { kind: 'wrongOption' },
      }));
      return;
    }

    /*
     * Третий путь проверки — сверка текста, без исполнения (см. textGrade.ts).
     * Живёт до обращения к executor намеренно: у трека без движка вызов
     * grade() бросил бы исключение, и «проверка» превратилась бы в ошибку.
     */
    if (!runsCode && step.mode === 'fill' && step.blanks) {
      const verdict = gradeBlanks(draft.blanks, step.blanks);
      setWrongBlanks(verdict.wrongIndexes);
      if (verdict.correct) {
        patch({
          solved: true,
          wasCorrect: true,
          feedback: { kind: 'correct' },
        });
      } else {
        patch((d) => ({
          wrongAttempts: d.wrongAttempts + 1,
          feedback: { kind: 'blanksWrong', wrongIndexes: verdict.wrongIndexes },
        }));
      }
      patch({ mobilePanel: 'results' });
      return;
    }

    setRunning(true);
    try {
      const res: GradeResult = await executor.grade(composedCode, step.solution, {
        orderMatters: step.orderMatters,
      });
      if (res.status === 'sql_error' || res.status === 'code_error') {
        patch((d) => ({
          preview: null,
          wrongAttempts: d.wrongAttempts + 1,
          feedback: {
            kind: 'execError',
            message: res.message,
            traceback: res.status === 'code_error' ? res.traceback : undefined,
            code: composedCode,
          },
        }));
        return;
      }
      if (res.status === 'correct') {
        patch({
          preview: res.preview,
          solved: true,
          wasCorrect: true,
          expected: null,
          feedback: {
            kind: 'correct',
            expectedCols: res.comparison.columnNamesDiffer ? res.comparison.expectedCols : undefined,
          },
        });
      } else {
        const trap = await matchTrap(step.traps, step.orderMatters);
        patch((d) => ({
          preview: res.preview,
          wrongAttempts: d.wrongAttempts + 1,
          expected: res.expectedPreview,
          feedback: { kind: 'comparison', comparison: res.comparison, code: composedCode, trap },
        }));
      }
    } catch (e) {
      const err = e as Error & { traceback?: string };
      patch({ feedback: { kind: 'execError', message: err.message, traceback: err.traceback, code: composedCode } });
    } finally {
      setRunning(false);
      patch({ mobilePanel: 'results' });
    }
  }

  const rowsTotal = (p: Preview) => p.totalRows.toLocaleString(locale === 'ru' ? 'ru-RU' : 'en-US');

  /**
   * Вынесены в переменные, а не заинлайнены в JSX: обратная связь нужна
   * в двух разных ветках разметки (write/fill — рядом с редактором,
   * interpret — под вариантами ответа), а один и тот же узел не может
   * физически стоять в двух местах одновременно.
   *
   * Зачёт опознаётся поводом, а не совпадением заголовка с `t.task.correctTitle`:
   * сравнение двух локализованных строк здесь разъезжалось от одного
   * переключения языка — заголовок в черновике оставался прежним, а правая
   * часть сравнения уже переехала, и зелёная рамка пропадала.
   */
  const feedbackBlock = feedback && (
    <div className={`feedback ${draft.solved && draft.feedback?.kind === 'correct' ? 'ok' : feedback.tone}`}>
      <h3>{feedback.title}</h3>
      {feedback.body && <p>{feedback.body}</p>}
      {feedback.nudges.length > 0 && (
        <ul>
          {feedback.nudges.map((n, i) => (
            <li key={i}>{n}</li>
          ))}
        </ul>
      )}
      {feedback.style && <div className="style-note">{feedback.style}</div>}
      {task.id === 'mdl-082' && (
        <p>
          <a className="link-row" href={LAB_BUILD} target="_blank" rel="noreferrer" onClick={(ev) => openFamilyLink(ev.currentTarget, ev.nativeEvent, 'lab')}>
            {t.labDone.mdlBuild} ↗
          </a>
        </p>
      )}
    </div>
  );

  // После зачёта своя таблица прячется: она совпала с эталоном, и две
  // одинаковые рядом только мешают. Но если зачтённое задание запустили
  // заново (explored), результат снова единственное, ради чего запускали.
  const previewBlock = draft.preview && (!draft.solved || explored) && (
    <div className="card">
      <ResultTable data={draft.preview} caption={t.task.yourResult} />
    </div>
  );

  const expectedBlock = draft.expected && !draft.wasCorrect && (
    <div className="card">
      <ResultTable
        data={draft.expected}
        caption={t.task.expectedResult(draft.expected.rows.length, rowsTotal(draft.expected))}
      />
    </div>
  );

  /**
   * Сдаться — легальный ход, а не наказание: разбор и эталон показываются сразу.
   * Задание при этом засчитывается как нерешённое, и навык вернётся уже
   * в этой же сессии — застревание не должно ни блокировать, ни проходить даром.
   */
  const giveUp = () =>
    patch({
      solved: true,
      wasCorrect: false,
      hintsShown: step.hints.length,
      feedback: { kind: 'giveUp' },
    });

  return (
    <>
      {step.kind === 'interpret' ? (
        /*
         * Данные слева, вопрос и варианты справа — той же сеткой, что
         * редактор и результат в write/fill.
         *
         * Раньше это была одна карточка в столбик: выдержка из переписки
         * с цифрами, под ней вопрос, под ним четыре развёрнутых варианта.
         * На ноутбуке строка ситуации растягивалась на всю ширину экрана,
         * а варианты уезжали под сгиб — выбирая ответ, человек уже не видел
         * данных, по которым выбирает, и прокручивал вверх-вниз. Это ровно
         * тот случай, где рабочая ситуация и решение по ней должны стоять
         * рядом. На телефоне колонка снова одна, порядок прежний.
         */
        <div className="task-work task-work--after">
          <div className="task-situation">
            <div className="card">
              {step.figure ? (
                <RunLogFigure figure={step.figure} />
              ) : step.scenario ? (
                <pre className="scenario">{step.scenario}</pre>
              ) : step.predictSql ? (
                <CodeBlock code={step.predictSql} />
              ) : carriedModel ? (
                /* После сборки модели интерпретируется сама модель: её связи списком, в колонку половинной ширины схема не помещается. */
                <>
                  <p className="muted" style={{ margin: '0 0 6px', fontSize: 12 }}>
                    {t.task.relateBuilt}
                  </p>
                  <ul className="rel-built">
                    {carriedModel.state.rels.map((r) => {
                      const f = flowOf(r);
                      return (
                        <li key={`${r.a}|${r.b}`}>
                          <code>{f ? f.to : r.a}</code> {'→'} <code>{f ? f.from : r.b}</code>
                        </li>
                      );
                    })}
                  </ul>
                </>
              ) : carried ? (
                <>
                  <ResultTable
                    data={carried}
                    caption={
                      carriedIsReference ? t.task.expectedResult(carried.rows.length, rowsTotal(carried)) : t.task.yourResult
                    }
                  />
                  {carriedIsReference && (
                    <p className="muted" style={{ margin: '8px 0 0', fontSize: 12 }}>
                      {t.task.interpretOnReference}
                    </p>
                  )}
                </>
              ) : (
                <p className="muted" style={{ margin: 0, fontSize: 13 }}>
                  {t.task.interpretLoading}
                </p>
              )}
            </div>
          </div>
          <div className="task-answer">
            <div className="card">
              <p style={{ fontSize: 15, fontWeight: 600, margin: '0 0 10px' }}>{step.question}</p>
              {step.options.map((o, i) => (
                <button
                  key={i}
                  className="option"
                  onClick={() => !draft.solved && patch({ chosen: i })}
                  disabled={draft.solved}
                  aria-pressed={draft.chosen === i}
                  data-state={draft.solved ? (o.correct ? 'correct' : draft.chosen === i ? 'wrong' : undefined) : undefined}
                  style={!draft.solved && draft.chosen === i ? { borderColor: 'var(--accent)' } : undefined}
                >
                  {o.label}
                  {draft.solved && <span className="why">{o.why}</span>}
                </button>
              ))}
              {!draft.solved && (
                <button className="btn" style={{ marginTop: 4 }} onClick={handleCheck} disabled={draft.chosen === null}>
                  {t.task.checkBtn}
                </button>
              )}
            </div>
            {feedbackBlock}
          </div>
          {/*
            * Под запросом слева, после проверки: вставка с настоящим
            * результатом (только если запрос можно выполнить: sql со своим
            * predictSql) и разбор. До проверки блок пуст и скрыт (:empty).
            */}
          <div className="task-after">
            {draft.solved && step.predictSql && task.track === 'sql' && runsCode && (
              <PredictResult executor={executor} sql={step.predictSql} />
            )}
            {draft.solved && storedResult && !runsCode && <ResultInset result={storedResult} title={t.task.resultVisualTitle} />}
            {draft.solved && explainCard}
          </div>
        </div>
      ) : step.kind === 'relate' ? (
        <div className="task-work">
          {step.scenario && (
            <div className="task-situation">
              <div className="card">
                <pre className="scenario">{step.scenario}</pre>
              </div>
            </div>
          )}
          <div className="task-answer">
            <div className="card">
              <p style={{ fontSize: 15, fontWeight: 600, margin: '0 0 4px' }}>{step.question}</p>
              <RelateStep
                step={step}
                schema={schema}
                state={relateState!}
                solved={draft.solved}
                onState={(relate) => patch({ relate })}
                onResult={(v) =>
                  patch((d) => ({
                    solved: v.correct,
                    wasCorrect: v.correct,
                    wrongAttempts: d.wrongAttempts + (v.correct ? 0 : 1),
                    feedback: v.correct ? { kind: 'correct' } : { kind: 'relateWrong', missing: v.missing, extra: v.extra, cards: v.cards, dirs: v.dirs },
                  }))
                }
              />
            </div>
            {feedbackBlock}
          </div>
        </div>
      ) : step.kind === 'spot' ? (
        <div className="task-work">
          <div className="task-answer">
            <div className="card">
              <p style={{ fontSize: 15, fontWeight: 600, margin: '0 0 4px' }}>{step.question}</p>
              <SpotStep
                step={step}
                state={spotState!}
                solved={draft.solved}
                onState={(spot) => patch({ spot })}
                onResult={(v) =>
                  patch((d) => ({
                    solved: true,
                    wasCorrect: v.correct,
                    wrongAttempts: d.wrongAttempts + (v.correct ? 0 : 1),
                    feedback: v.correct
                      ? { kind: 'correct' }
                      : { kind: 'spotWrong', allOk: v.allOk, missed: v.missed.length > 0, extra: v.extra.length > 0 },
                  }))
                }
              />
            </div>
            {feedbackBlock}
          </div>
        </div>
      ) : step.kind === 'waves' ? (
        <div className="task-work">
          {step.scenario && (
            <div className="task-situation">
              <div className="card">
                <pre className="scenario">{step.scenario}</pre>
              </div>
            </div>
          )}
          <div className="task-answer">
            <div className="card">
              <p style={{ fontSize: 15, fontWeight: 600, margin: '0 0 4px' }}>{step.question}</p>
              {!draft.solved && (
                <p className="muted" style={{ margin: '0 0 10px', fontSize: 12 }}>
                  {t.task.wavesNote}
                </p>
              )}
              <WavesStep
                step={step}
                order={shuffledOrder(task.id, step.items.length)}
                state={wavesState!}
                solved={draft.solved}
                onState={(waves) => patch({ waves })}
                onResult={(r) =>
                  patch((d) => ({
                    solved: r.correct,
                    wasCorrect: r.correct,
                    wrongAttempts: d.wrongAttempts + (r.correct ? 0 : 1),
                    feedback: r.correct ? { kind: 'correct' } : { kind: 'wavesWrong', early: r.early, extra: r.extra, gate: r.gate },
                  }))
                }
              />
            </div>
            {feedbackBlock}
          </div>
        </div>
      ) : step.kind === 'order' ? (
        /*
         * Та же сетка, что у интерпретации: ситуация слева, ответ справа.
         * Своей раскладки этот вид задания не заводит — читать условие
         * и раскладывать шаги нужно рядом ровно по тому же доводу.
         */
        <div className="task-work">
          {/*
           * Левая колонка появляется только вместе с ситуацией. Раньше без
           * `scenario` сюда падал `task.brief` — тот самый абзац, который уже
           * напечатан над этим блоком: на девяти заданиях условие стояло
           * на экране дважды, в трёхстах пикселях друг от друга. Пустой
           * колонки после правки не остаётся — auto-fit в .task-work
           * схлопывает пустой трек, и ответ занимает ширину целиком.
           */}
          {(step.scenario || step.figure) && (
            <div className="task-situation">
              <div className="card">
                {step.figure ? <RunLogFigure figure={step.figure} /> : <pre className="scenario">{step.scenario}</pre>}
              </div>
            </div>
          )}
          <div className="task-answer">
            <div className="card">
              <p style={{ fontSize: 15, fontWeight: 600, margin: '0 0 4px' }}>{step.question}</p>
              {/*
               * Инструкция уходит вместе со стрелками: после зачёта порядок
               * уже не перепутан и двигать в нём нечего, а строка «расставьте
               * стрелками» продолжала бы просить о действии, которого больше
               * нет ни одной кнопки сделать.
               */}
              {!draft.solved && (
                <p className="muted" style={{ margin: '0 0 10px', fontSize: 12 }}>
                  {t.task.orderNote}
                </p>
              )}
              <ol className="order-list">
                {arrangement.map((itemIndex, pos) => (
                  <li key={itemIndex} className="order-item" data-state={draft.solved ? 'correct' : undefined}>
                    <span className="order-rank">{pos + 1}</span>
                    <span className="order-body">
                      {step.items[itemIndex].label}
                      {draft.solved && <span className="why">{step.items[itemIndex].why}</span>}
                    </span>
                    {/*
                     * Две кнопки со стрелками, а не перетаскивание.
                     *
                     * Приоритет здесь телефон, а drag на тач-экране спорит
                     * с прокруткой страницы и требует своей реализации поверх
                     * жестов; кнопки же работают и пальцем, и с клавиатуры,
                     * и под скринридером, и не заводят ни одного нового
                     * правила раскладки.
                     */}
                    {!draft.solved && (
                      <span className="order-moves">
                        <button
                          type="button"
                          className="order-move"
                          onClick={() => move(pos, pos - 1)}
                          disabled={pos === 0}
                          aria-label={t.task.moveUp(pos + 1)}
                        >
                          ↑
                        </button>
                        <button
                          type="button"
                          className="order-move"
                          onClick={() => move(pos, pos + 1)}
                          disabled={pos === arrangement.length - 1}
                          aria-label={t.task.moveDown(pos + 1)}
                        >
                          ↓
                        </button>
                      </span>
                    )}
                  </li>
                ))}
              </ol>
              {!draft.solved && (
                <button className="btn" style={{ marginTop: 12 }} onClick={handleCheck}>
                  {t.task.checkBtn}
                </button>
              )}
            </div>
            {feedbackBlock}
          </div>
        </div>
      ) : (
        <>
        <div className="task-work">
          <div className="task-editor" data-mobile-hidden={draft.mobilePanel !== 'work'}>
            <div className="card">
              {workGoal && (
                <div className="goal" style={{ marginBottom: 12 }}>
                  {workGoal}
                </div>
              )}
              {/*
               * На узком экране «Условие» и «Код» — разные вкладки, и чипы таблиц
               * с кнопкой схемы остаются на первой: печатающий не видит, из чего
               * выбирает, и не знает, что колонки лежат в схеме. Строка повторяет
               * те же чипы над кодом; на ноутбуке её нет — обе карточки рядом
               * (.work-tables в styles.css). Имён колонок здесь нет намеренно:
               * их человек берёт из схемы сам, иначе пропуск выдан готовым.
               */}
              {!task.scenario && !task.figure && (
                <div className="work-tables">
                  {tables.map((name) => (
                    <button key={name} className="table-chip" onClick={() => onOpenSchema(name)}>
                      <code>{name}</code>
                    </button>
                  ))}
                  <button className="pill" onClick={() => onOpenSchema()}>
                    {t.task.schemaBtn}
                  </button>
                </div>
              )}
              {step.mode === 'fill' && step.template ? (
                <FillTemplate
                  template={step.template}
                  blanks={draft.blanks}
                  blankHints={step.blankHints}
                  onChange={(b) => {
                    patch({ blanks: b });
                    // Подсветка относится к прошлой проверке: как только поле
                    // правят, она перестаёт быть правдой.
                    if (wrongBlanks.length) setWrongBlanks([]);
                  }}
                  disabled={draft.solved}
                  wrongIndexes={wrongBlanks}
                  level={task.level}
                  panelWords={panelWords}
                  track={task.track}
                  schema={schema}
                  knownTables={knownTables}
                  knownLiterals={knownLiterals}
                />
              ) : (
                <CodeEditor
                  value={draft.code}
                  onChange={(v) => patch({ code: v })}
                  schema={schema}
                  level={task.level}
                  panelWords={panelWords}
                  track={task.track}
                  placeholder={t.task.placeholder(task.track)}
                  knownTables={knownTables}
                  knownLiterals={knownLiterals}
                />
              )}
            </div>
          </div>
          <div className="task-results" data-mobile-hidden={draft.mobilePanel !== 'results'}>
            {feedbackBlock}
            {previewBlock}
            {expectedBlock}
            {/* Fill без движка (DAX): после верной сборки и после «Покажи разбор»; при неверной таблицы нет, она стала бы подсказкой. */}
            {draft.solved && storedResult && !runsCode && step.mode === 'fill' && (
              <ResultInset result={storedResult} title={t.task.resultMeasureTitle} />
            )}
          </div>
        </div>
        {/*
         * Кнопки запуска/проверки и заметка под ними — вне .task-editor
         * и .task-results нарочно: до 2026-09-18 они стояли внутри
         * .task-editor и пропадали вместе с ним на вкладке «Результат»
         * (см. [data-mobile-hidden='true']). «Выполнить» сам переключает
         * на «Результат» (конец handleRun), и человек упирался в то, что
         * кнопки «Проверить» там нет — приходилось листать обратно на
         * «Код» только ради одного касания. Сюда же, а не внутрь
         * .task-results: кнопки одни для обеих вкладок, а не второй
         * экземпляр специально для «Результата». На ноутбуке .task-work —
         * это грид из двух колонок (см. styles.css); блок вне него
         * ложится под обе, что здесь и нужно — раньше он был частью левой
         * колонки, теперь общий для решения целиком.
         */}
        <div className="card">
          <div className="row">
            {/* Без исполнителя запускать нечего — кнопки нет, а не «есть и падает». */}
            {/*
              * После зачёта «Выполнить» остаётся, «Проверить» — нет.
              * Запуск ничего не записывает (см. handleRun), а проверка
              * выставляет вердикт и двигает интервал повторения; второй
              * раз за один ответ его двигать нельзя — этот дефект уже
              * чинили через recordedTasksRef.
              */}
            {runsCode && (
              <button className="btn secondary" onClick={handleRun} disabled={running || !canSubmit || notReady}>
                {t.task.runBtn}
              </button>
            )}
            {!draft.solved && (
              <button className="btn" onClick={handleCheck} disabled={running || !canSubmit || notReady}>
                {running ? '…' : t.task.checkBtn}
              </button>
            )}
          </div>
          <p className="muted" style={{ margin: '8px 0 0', fontSize: 12 }}>
            {notReady
              ? notReadyNote
              : draft.solved && runsCode
                ? t.task.solvedRunNote
                : runsCode
                  ? t.task.runNote
                  : t.task.checkTextNote}
          </p>
          {/*
           * Строкой-ссылкой под заметкой, а не третьей кнопкой в ряду: на 390
           * «Открыть в Lab» в трети ряда переносилось на две строки, и уход
           * из задания выглядел бы равным «Проверить».
           */}
          {labHref && (
            <>
              <a
                className="link-row lab-open"
                href={labHref}
                target="_blank"
                rel="noopener"
                title={t.task.openInLabTitle}
                onClick={(e) => openLab(labHref, e)}
              >
                {t.task.openInLab} ↗
              </a>
              <p className="muted" style={{ margin: 0, fontSize: 12 }}>
                {t.task.labNote(task.track)}
              </p>
            </>
          )}
        </div>
        </>
      )}

      {/*
       * Между диагнозом и подсказкой: диагноз (feedbackBlock выше) уже назвал
       * причину расхождения, подсказка ниже уже даёт готовую мысль — здесь
       * стоит вопрос, после которого думает человек, а не мы. Только у
       * write/fill: у interpret расхождение с эталоном не считается,
       * там неверный ответ разбирается вариантами, а не diagnoseComparison.
       */}
      {!draft.solved && feedback?.reflexive && (
        <div className="reflexive">
          <span className="reflexive-label">{t.task.reflexiveLabel}</span>
          {feedback.reflexive}
        </div>
      )}

      {!draft.solved && step.hints.length > 0 && (
        <div>
          {step.hints.slice(0, draft.hintsShown).map((h, i) => (
            <div className="hint" key={i}>
              <ProseText text={h} />
            </div>
          ))}
          {draft.hintsShown < step.hints.length && (
            <button
              className="hint-btn"
              disabled={waitLeft > 0 && draft.hintsShown === 0}
              onClick={() => patch((d) => ({ hintsShown: d.hintsShown + 1 }))}
            >
              {waitLeft > 0 && draft.hintsShown === 0
                ? t.task.hintWait(waitLeft)
                : t.task.hintShow(draft.hintsShown + 1, step.hints.length)}
            </button>
          )}
        </div>
      )}

      {!draft.solved && (
        <button className="giveup-btn" onClick={giveUp}>
          {t.task.giveUpBtn}
        </button>
      )}
    </>
  );
}

/**
 * Шаблон с пропусками. Поля ввода стоят прямо в тексте запроса, чтобы
 * не терялась связь между фрагментом и его местом в конструкции.
 */
function FillTemplate({
  template,
  blanks,
  blankHints,
  onChange,
  disabled,
  wrongIndexes = [],
  level,
  panelWords,
  track,
  schema,
  knownTables = [],
  knownLiterals = [],
}: {
  template: string;
  blanks: string[];
  /** Подпись роли пустого пропуска — см. Task.blankHints. */
  blankHints?: string[];
  onChange: (b: string[]) => void;
  disabled?: boolean;
  /** Пропуски, разошедшиеся с эталоном: обводка ведёт глаз к месту ошибки, а не к формуле целиком. */
  wrongIndexes?: number[];
  level: Task['level'];
  /** См. panelWords у TaskView. */
  panelWords?: string[];
  track: Task['track'];
  schema: SchemaDoc | null;
  /** Таблицы задания (см. taskTables) — тот же засев, что у CodeEditor, см. довод у chips ниже. */
  knownTables?: string[];
  /** Собственные имена задания (см. taskLiterals) — тот же засев, см. довод у chips ниже. */
  knownLiterals?: string[];
}) {
  const { t } = useI18n();
  const [tokensOn, toggleTokens] = useTokensOpen();
  /*
   * Клавиатура и чипы колонок — то, чего у пропусков не было вовсе, хотя
   * у write (CodeEditor) оба решены. Пропуски — обычные <input>, системная
   * клавиатура всплывает по касанию любого из них и без тумблера не
   * убиралась ничем; а вставить имя колонки можно было только символами
   * и ключевыми словами из TokenPanel, вручную набирая «brand» или
   * «list_price» буква за буквой. Оба — тот же приём, что у CodeEditor,
   * перенесённый на несколько полей вместо одного.
   */
  const [keyboardOn, toggleKeyboardOn] = useKeyboardOpen();
  const parts = template.split('___');
  const blankCount = parts.length - 1;

  /** Пропуск, куда целится тумблер клавиатуры, — последний, где стоял фокус. */
  const lastFocusedIndex = useRef<number | null>(null);

  const toggleKeyboard = () => {
    const next = !keyboardOn;
    toggleKeyboardOn();
    const el = inputRefs.current[lastFocusedIndex.current ?? 0];
    if (!el) return;
    if (next) requestAnimationFrame(() => el.focus());
    else el.blur();
  };

  /**
   * Чипы таблиц/колонок — тот же расчёт, что и у CodeEditor (см. chips
   * там): пока ни одна таблица не упомянута, показываются имена таблиц,
   * как только появилась — её колонки первыми. «Упомянутой» текст пропуска
   * считается наравне с текстом шаблона — SELECT sku_code, ___ FROM ___
   * называет колонку в шаблоне, а таблицу человек допишет в пропуск.
   */
  const filledText = useMemo(() => template + ' ' + blanks.join(' '), [template, blanks]);
  const chips = useMemo(() => {
    if (!schema) return knownLiterals;
    const tables = schema.tables.map((tb) => tb.table);
    const mentioned = schema.tables.filter(
      (tb) => knownTables.includes(tb.table) || new RegExp(`\\b${tb.table}\\b`).test(filledText)
    );
    if (!mentioned.length) return [...knownLiterals, ...tables];
    const columns = [...new Set(mentioned.flatMap((tb) => tb.columns.map((c) => c.name)))];
    const rest = tables.filter((tb) => !mentioned.some((m) => m.table === tb));
    return [...knownLiterals, ...columns, ...rest];
  }, [schema, filledText, knownTables, knownLiterals]);

  /*
   * Вставка из шторки схемы (см. insertTarget.ts) целится в активный
   * пропуск — тот, где сейчас курсор, — той же логикой умного пробела,
   * что и insert() в CodeEditor (в write это уже единственная textarea,
   * здесь пропусков несколько, и у каждого своя позиция курсора).
   *
   * `blanksRef`/`onChangeRef` читаются внутри `insertBlank` в момент вызова,
   * а не захватываются на момент создания обёртки: обёртки на пропуск
   * заводятся один раз (см. wrappersRef ниже) и должны переживать любое
   * число последующих рендеров с новыми `blanks`/`onChange`.
   */
  const inputRefs = useRef<(HTMLInputElement | null)[]>([]);
  const blanksRef = useRef(blanks);
  blanksRef.current = blanks;
  const onChangeRef = useRef(onChange);
  onChangeRef.current = onChange;

  function insertBlank(i: number, text: string) {
    const el = inputRefs.current[i];
    const current = blanksRef.current;
    const value = current[i] ?? '';
    const start = el?.selectionStart ?? value.length;
    const end = el?.selectionEnd ?? value.length;
    const before = value.slice(0, start);
    // Тот же приём, что в CodeEditor.insert: пробел между «словами», но не
    // между цифрами и не внутри строкового литерала.
    const insideString = (before.match(/'/g) ?? []).length % 2 === 1;
    const digitRun = /\d$/.test(before) && /^\d/.test(text);
    const needsSpace = !insideString && !digitRun && /[\w)'"\]]$/.test(before) && /^[\w([]/.test(text);
    const chunk = (needsSpace ? ' ' : '') + text;
    const next = [...current];
    next[i] = before + chunk + value.slice(end);
    onChangeRef.current(next);
    requestAnimationFrame(() => {
      el?.focus();
      const pos = start + chunk.length;
      el?.setSelectionRange(pos, pos);
    });
  }

  /** Одна стабильная обёртка на пропуск — см. довод у insertBlank про то, зачем не пересоздавать её каждый рендер. */
  const wrappersRef = useRef<((text: string) => void)[]>([]);
  if (wrappersRef.current.length !== blankCount) {
    wrappersRef.current = Array.from({ length: blankCount }, (_, i) => (text: string) => insertBlank(i, text));
  }
  useEffect(() => {
    const wrappers = wrappersRef.current;
    return () => wrappers.forEach(clearInsertTarget);
  }, []);

  /** Поле пропуска i — отдельно от строк, чтобы одну и ту же разметку вставлял разрез по \n. */
  const renderBlank = (i: number) => (
      <input
        ref={(el) => {
          inputRefs.current[i] = el;
        }}
        value={blanks[i] ?? ''}
        disabled={disabled}
        onChange={(e) => {
          const next = [...blanks];
          next[i] = e.target.value;
          onChange(next);
        }}
        onFocus={() => {
          lastFocusedIndex.current = i;
          setInsertTarget(wrappersRef.current[i]);
        }}
        // Без включённого тумблера клавиатура не должна всплывать сама —
        // фокус и вставка из панели при этом работают как обычно
        // (тот же приём, что у textarea в CodeEditor).
        inputMode={keyboardOn ? undefined : 'none'}
        className="fill-blank"
        placeholder={blankHints?.[i] || undefined}
        spellCheck={false}
        autoCapitalize="none"
        autoCorrect="off"
        aria-label={blankHints?.[i] ? `${t.task.blankAriaLabel(i + 1)}: ${blankHints[i]}` : t.task.blankAriaLabel(i + 1)}
        // Ошибка помечается не только цветом: цвет один не доходит
        // до тех, кто его не различает, и до чтения с экрана.
        aria-invalid={wrongIndexes.includes(i) || undefined}
        style={{
          // Растёт с текстом, но не шире строки кода: длинное значение
          // прокручивается внутри поля, а не уводит поле за край блока
          // (там его обрезает overflow-x, и начала уже не видно).
          boxSizing: 'border-box',
          maxWidth: '100%',
          width: `calc(${Math.max(4, (blanks[i] ?? '').length + 2, (blankHints?.[i] ?? '').length + 2)}ch + 14px)`,
          font: 'inherit',
          color: 'var(--text)',
          background: 'var(--bg-raised)',
          border: `1px solid ${wrongIndexes.includes(i) ? 'var(--err)' : 'var(--accent)'}`,
          borderRadius: 6,
          padding: '2px 6px',
          textAlign: 'center',
          // строка блока держит отрицательный text-indent висячего отступа
          textIndent: 0,
        }}
      />
  );

  // Строки шаблона режем по \n сами: пропуски разрывают текст на куски, а висячий
  // отступ (см. CodeBlock) держится на блочном span-е на каждую строку кода.
  const codeLines: ReactNode[][] = [[]];
  const leads: number[] = [0];
  parts.forEach((part, i) => {
    part.split('\n').forEach((seg, k) => {
      if (k > 0) {
        codeLines.push([]);
        leads.push(0);
      }
      const row = codeLines[codeLines.length - 1];
      if (row.length === 0) leads[leads.length - 1] = hangLead(seg);
      if (seg) row.push(seg);
    });
    if (i < parts.length - 1) {
      codeLines[codeLines.length - 1].push(<Fragment key={`b${i}`}>{renderBlank(i)}</Fragment>);
    }
  });

  return (
    <>
    <pre className="sql-block">
      {codeLines.map((row, n) => (
        <span key={n} className="code-line" style={hangStyle(leads[n])}>
          {row.length ? row : ' '}
        </span>
      ))}
    </pre>
    {/*
     * Тумблеры и панель — те же, что у CodeEditor (общие классы .keyboard-toggle
     * /.tokens-toggle прячут/показывают кнопку по ширине экрана, общие ключи
     * localStorage в useKeyboardOpen/useTokensOpen хранят один выбор между
     * write и fill). Вставка идёт через insertViaTarget: активная цель — уже
     * сфокусированный пропуск (см. onFocus у input выше и insertTarget.ts
     * про то, почему blur её не снимает), тот же механизм, что у шторки схемы.
     */}
    <div className="editor-tools">
      <button type="button" className="pill keyboard-toggle" aria-pressed={keyboardOn} onClick={toggleKeyboard}>
        ⌨ {keyboardOn ? t.editor.keyboardHide : t.editor.keyboardShow}
      </button>
      <button type="button" className="pill tokens-toggle" aria-pressed={tokensOn} onClick={toggleTokens}>
        {tokensOn ? t.editor.tokensHide : t.editor.tokensShow}
      </button>
    </div>
    <TokenPanel level={level} seen={panelWords} track={track} open={tokensOn} onInsert={(text) => insertViaTarget(text)} disabled={disabled} />
    {/*
     * Чипы таблиц/колонок пропусков — см. довод у chips выше. Тот же
     * класс .accessory-stack и тот же тумблер tokensOn, что у символов/
     * цифр/ключевых слов: один вопрос «показать ли панель», один ответ
     * на оба ряда, как и у CodeEditor.
     */}
    {chips.length > 0 && (
      <div className="accessory-stack" data-open={tokensOn}>
        <div className="accessory" role="toolbar" aria-label={t.editor.chipsAria}>
          {chips.map((s) => (
            <button key={s} type="button" className="dim" onClick={() => insertViaTarget(s)} disabled={disabled}>
              {s}
            </button>
          ))}
        </div>
      </div>
    )}
    </>
  );
}
