import { initialSkillState, type Grade, type SkillState } from './scheduler';
import { appStorage } from '../guestMode';
import { parseCareer, type CareerState } from '../career/store';

/**
 * Локальное хранилище прогресса.
 *
 * Всё лежит на устройстве: аккаунт не нужен, приложение работает офлайн,
 * и никакие данные об обучении никуда не уходят. Версия схемы записана явно —
 * при изменении формата старый прогресс не должен молча ломать приложение.
 */

const KEY = 'quaera.progress.v1';

export interface TaskRecord {
  attempts: number;
  wrongAttempts: number;
  hintsUsed: number;
  solved: boolean;
  firstSolvedAt: string | null;
  lastAttemptAt: string;
}

export interface Progress {
  version: 1;
  skills: Record<string, SkillState>;
  taskRecords: Record<string, TaskRecord>;
  /** Даты сессий в формате YYYY-MM-DD — для серии дней подряд. */
  activeDays: string[];
  totalSolved: number;
  /**
   * Когда прогресс сбрасывали вручную; `null` — не сбрасывали ни разу.
   *
   * Одному устройству эта метка не нужна вовсе: сброс там и так стирает
   * всё. Она нужна слиянию копий (`sync/merge.ts`), у которого нет
   * операции удаления: без метки очищенное устройство получило бы весь
   * стёртый прогресс обратно с другого, и кнопка «Сбросить прогресс»
   * оказалась бы ложью. Поле добавлено без смены `version`: в старых
   * записях его просто нет, и `undefined` читается как «не сбрасывали»
   * — ровно то, что верно для прогресса, созданного до появления поля.
   */
  resetAt?: string | null;
  /**
   * Состояние экрана «Путь к роли» (роль, отметки, недельные снимки).
   *
   * Поле добавлено, как и `resetAt`, без смены `version`: в записях до фазы 3
   * его нет, и `undefined` читается как «состояния нет». Внутри прогресса,
   * а не своим ключом — чтобы ехать на второе устройство той же строкой
   * и гаснуть тем же сбросом. Правила слияния — `mergeCareer`.
   */
  career?: CareerState;
}

export const emptyProgress = (): Progress => ({
  version: 1,
  skills: {},
  taskRecords: {},
  activeDays: [],
  totalSolved: 0,
  resetAt: null,
});

/**
 * Прогресс после ручного сброса: тот же пустой, но с меткой времени.
 * Отдельной функцией, а не параметром у `emptyProgress`, чтобы место
 * вызова читалось: «здесь сброс», а не «здесь пустой прогресс, но с датой».
 */
export const clearedProgress = (now = new Date()): Progress => ({
  ...emptyProgress(),
  resetAt: now.toISOString(),
});

/**
 * Поле `career` с проверкой формы: оно приходит из localStorage, файла
 * и jsonb на сервере, а `mergeCareer` обходит его ключи без оглядки.
 * Мусор вместо поля равен отсутствию поля, и ключа в объекте тогда нет вовсе.
 */
export function withParsedCareer(p: Progress): Progress {
  const { career, ...rest } = p;
  const parsed = parseCareer(career);
  return parsed ? { ...rest, career: parsed } : rest;
}

export function loadProgress(): Progress {
  try {
    const raw = appStorage().getItem(KEY);
    if (!raw) return emptyProgress();
    const parsed = JSON.parse(raw) as Progress;
    if (parsed.version !== 1) return emptyProgress();
    return withParsedCareer({ ...emptyProgress(), ...parsed });
  } catch {
    // Повреждённое хранилище не должно мешать заниматься.
    return emptyProgress();
  }
}

export function saveProgress(p: Progress): void {
  try {
    appStorage().setItem(KEY, JSON.stringify(p));
  } catch {
    /* приватный режим или переполнение — молча продолжаем в памяти */
  }
}

/**
 * Экспорт/импорт прогресса файлом — единственная страховка от потери данных
 * в приложении без бэкенда: `localStorage` живёт до первой очистки данных
 * сайта или переустановки PWA, и тогда несколько месяцев SRS-истории исчезают
 * без возможности восстановить. Формат — тот же JSON, что лежит в
 * localStorage, никакого отдельного файла-схемы не заводим: `version`
 * в самом объекте уже отличает валидный прогресс от чего угодно другого.
 */
export function exportProgress(p: Progress): string {
  return JSON.stringify(p, null, 2);
}

/** null — файл не похож на экспорт прогресса Querium (не тот JSON или version). */
export function parseImportedProgress(raw: string): Progress | null {
  try {
    const parsed = JSON.parse(raw) as Partial<Progress>;
    if (parsed.version !== 1 || typeof parsed !== 'object' || parsed === null) return null;
    return withParsedCareer({ ...emptyProgress(), ...parsed });
  } catch {
    return null;
  }
}

export const skillState = (p: Progress, id: string): SkillState => p.skills[id] ?? initialSkillState();

/**
 * День по местному календарю, YYYY-MM-DD.
 *
 * До 12-04 здесь стоял UTC (`toISOString`), а серия шагала по местным суткам:
 * у человека в Токио занятие в восемь утра записывалось вчерашним днём,
 * два занятия одного местного дня могли лечь двумя днями, а одно на стыке
 * суток рвать серию (аудит 12-02, #22).
 */
export const today = (d = new Date()): string => {
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
};

/**
 * Дни до этой даты записаны в `activeDays` по UTC, начиная с неё по местному
 * календарю. Граница взята с запасом после выкладки правки: день, записанный
 * новым кодом раньше границы, читается как UTC-день и в худшем случае
 * прибавляет серии один день, а UTC-день, записанный старым кодом после
 * границы, мог бы её оборвать. Ошибаться можно только в первую сторону.
 */
const LOCAL_DAYS_FROM = '2026-12-15';

/**
 * Старый UTC-день в местном календаре — это он сам или соседний: у восточных
 * поясов следующий (08:00 в Токио — ещё вчера по UTC), у западных предыдущий.
 * Какой именно, из даты не узнать, поэтому засчитываются оба. Серия от этого
 * может вырасти на день на стыке старых и новых записей, но не обнулится
 * у человека в UTC+9 сразу после обновления. Схема `Progress` и слияние
 * копий не меняются: поправка живёт только в чтении.
 */
function withLegacyNeighbours(activeDays: string[]): Set<string> {
  const set = new Set(activeDays);
  for (const day of activeDays) {
    if (day >= LOCAL_DAYS_FROM) continue;
    const noon = new Date(`${day}T12:00:00.000Z`);
    if (Number.isNaN(noon.getTime())) continue;
    const eastOfUtc = -noon.getTimezoneOffset();
    if (eastOfUtc === 0) continue;
    const shifted = new Date(noon.getTime() + Math.sign(eastOfUtc) * 86400000);
    set.add(shifted.toISOString().slice(0, 10));
  }
  return set;
}

/** Серия: сколько дней подряд, заканчивая сегодняшним или вчерашним, были занятия. */
export function streak(activeDays: string[], now = new Date()): number {
  if (!activeDays.length) return 0;
  const set = withLegacyNeighbours(activeDays);
  const cursor = new Date(now);
  if (!set.has(today(cursor))) {
    cursor.setDate(cursor.getDate() - 1);
    if (!set.has(today(cursor))) return 0;
  }
  let n = 0;
  while (set.has(today(cursor))) {
    n += 1;
    cursor.setDate(cursor.getDate() - 1);
  }
  return n;
}

export interface AttemptOutcome {
  taskId: string;
  /** Навыки, в которые попытка пишется всегда: основной навык задания. */
  skills: string[];
  /**
   * Попутные навыки задания (`task.alsoTrains`). Пишутся только начатые
   * (`reps > 0`) и только при успехе. Раньше сюда шёл полный grade: провал
   * задания ставил `lapses` навыку, которого человек ещё не открывал, а успех
   * зачитывал его раньше карточки теории (аудит 12-02, #18). Старые `reps`,
   * записанные так до правки, не чистятся: отличить их от честных нечем.
   */
  alsoTrains?: string[];
  correct: boolean;
  wrongAttempts: number;
  hintsUsed: number;
  grade: Grade;
}

/** Чистое обновление: новый объект прогресса, состояние навыков пересчитано планировщиком. */
export function applyAttempt(
  p: Progress,
  outcome: AttemptOutcome,
  reviewFn: (s: SkillState, g: Grade, now?: Date) => SkillState,
  now = new Date()
): Progress {
  const prevRecord = p.taskRecords[outcome.taskId];
  const record: TaskRecord = {
    attempts: (prevRecord?.attempts ?? 0) + 1,
    wrongAttempts: (prevRecord?.wrongAttempts ?? 0) + outcome.wrongAttempts,
    hintsUsed: (prevRecord?.hintsUsed ?? 0) + outcome.hintsUsed,
    solved: prevRecord?.solved || outcome.correct,
    firstSolvedAt: prevRecord?.firstSolvedAt ?? (outcome.correct ? now.toISOString() : null),
    lastAttemptAt: now.toISOString(),
  };

  const skills = { ...p.skills };
  for (const id of outcome.skills) {
    skills[id] = reviewFn(skillState(p, id), outcome.grade, now);
  }
  if (outcome.grade > 1) {
    for (const id of outcome.alsoTrains ?? []) {
      if (outcome.skills.includes(id) || (p.skills[id]?.reps ?? 0) === 0) continue;
      skills[id] = reviewFn(p.skills[id], outcome.grade, now);
    }
  }

  const day = today(now);
  const activeDays = p.activeDays.includes(day) ? p.activeDays : [...p.activeDays, day].slice(-400);

  return {
    ...p,
    skills,
    taskRecords: { ...p.taskRecords, [outcome.taskId]: record },
    activeDays,
    totalSolved: p.totalSolved + (outcome.correct && !prevRecord?.solved ? 1 : 0),
  };
}
