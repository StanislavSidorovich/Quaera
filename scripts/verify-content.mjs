/**
 * Проверка пака заданий.
 *
 * Задание с эталоном, который не выполняется или возвращает пустоту, хуже,
 * чем отсутствие задания: человек будет уверен, что ошибается он. Поэтому
 * каждое решение реально прогоняется по датасету, а структура пака
 * проверяется целиком — граф скиллов, шаблоны с пропусками, варианты ответа.
 *
 * Запуск: npm run verify:content
 */
import initSqlJs from 'sql.js';
import { runCell } from './lib/pyodide.mjs';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { TRACK_CONSTRUCTS } from './lib/track-constructs.mjs';

const require = createRequire(import.meta.url);
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const SQL = await initSqlJs({ locateFile: (f) => path.join(path.dirname(require.resolve('sql.js')), f) });
const db = new SQL.Database(new Uint8Array(readFileSync(path.join(root, '.cache', 'quaera.sqlite'))));

/**
 * Уровни панели вставки (src/content/panelKeywords.ts) — вырезкой текста,
 * а не импортом: файл держат TS-типом ради CodeEditor/TokenPanel.tsx,
 * а здесь голый node без TS-раннера. Массивы внутри — чистые литералы без
 * TS-синтаксиса, поэтому вырезанный текст — валидный JS, и eval для него
 * безопасен (свой файл, не внешний ввод). Один источник вместо двух: копия
 * списка уже рассинхронизировалась однажды — см. track-constructs.mjs.
 */
function loadKeywordLevels(name) {
  const src = readFileSync(path.join(root, 'src', 'content', 'panelKeywords.ts'), 'utf8');
  const re = new RegExp(`export const ${name}[^=]*=\\s*(\\[[\\s\\S]*?\\n\\]);`);
  const m = re.exec(src);
  if (!m) throw new Error(`panelKeywords.ts: не нашёл ${name}`);
  return new Function(`return ${m[1]}`)();
}
const SQL_KEYWORDS_BY_LEVEL = loadKeywordLevels('SQL_KEYWORDS_BY_LEVEL');
const PYTHON_KEYWORDS_BY_LEVEL = loadKeywordLevels('PYTHON_KEYWORDS_BY_LEVEL');

/**
 * Постоянный порядок SQL-слов панели вставки (SQL_PANEL_ORDER в TokenPanel.tsx)
 * — той же вырезкой текста, что и уровни выше.
 */
const SQL_PANEL_ORDER = (() => {
  const src = readFileSync(path.join(root, 'src', 'ui', 'TokenPanel.tsx'), 'utf8');
  const m = /const SQL_PANEL_ORDER = (\[[\s\S]*?\n\]);/.exec(src);
  if (!m) throw new Error('TokenPanel.tsx: не нашёл SQL_PANEL_ORDER');
  return new Function(`return ${m[1]}`)();
})();

/**
 * Сколько слов панели видно без прокрутки на 375px. Замерено в браузере
 * (2026-09-19) с порядком SQL_PANEL_ORDER: на уровнях 2-4 ровно 14 (три ряда,
 * в них 5, 5 и 4 кнопки; число зависит от ширины слов, а не от их количества
 * в ряду), на уровне 1 весь список из 12. Четвёртый ряд режется пополам как
 * знак прокрутки (.accessory, max-height 152px). Сменится порядок или вёрстка
 * кнопок — замерить заново, иначе гейт сверяет не с тем числом.
 */
const PANEL_VISIBLE_WORDS = 14;

/**
 * Разница до трёх заданий частотой не считается: DESC (18) держится у ORDER BY,
 * COUNT( (19) стоит перед WITH (21), потому что капстоун недели 1 (sql-100) просит
 * COUNT(DISTINCT, а WITH нужен только со второй недели.
 */
const PANEL_ORDER_NOISE = 3;

/**
 * Pyodide поднимается лениво и один раз: инициализация занимает секунды,
 * и её не нужно платить, пока в python-core нет ни одного задания в режиме
 * write/fill. Источник обвязки — public/python-bootstrap.py, тот же файл,
 * что читает браузерный воркер: гейт обязан видеть код так же, как его
 * увидит ученик (см. пояснение в самом файле).
 */
/**
 * Отказы обвязки приходят кодом, а не фразой (WORKER_CODE в src/engine/types.ts):
 * в приложении их переводит локаль показа, у гейта локали нет и не нужно —
 * но и печатать `__worker__:noResult` в отчёт незачем. Словарь короткий
 * намеренно: сюда попадают только те коды, которые может поднять контент.
 * Незнакомый код остаётся как есть — видно, что появился новый.
 */
const WORKER_MESSAGES = {
  noResult: 'код не создаёт переменную result',
  pythonSyntax: 'синтаксическая ошибка',
  tooManyRows: 'результат содержит слишком много строк',
};
const workerCodeText = (message) => {
  if (!message.startsWith('__worker__:')) return message;
  const [code, ...args] = message.slice('__worker__:'.length).split(String.fromCharCode(31));
  const text = WORKER_MESSAGES[code];
  return text ? [text, ...args].join(': ') : message;
};

/**
 * Сравнитель приложения (`public/grade-lib.js`) — тем же приёмом, что
 * в test-grade-compare: файл раздаётся воркерам через importScripts и
 * экспортов не имеет, поэтому подключается как есть с дописанным экспортом.
 * Нужен ловушкам: «ловушка отличается от эталона» должно значить ровно
 * то, что решит проверка в приложении, а не побайтное неравенство —
 * иначе ловушка с переставленными колонками прошла бы гейт, а в приложении
 * засчиталась бы как верный ответ.
 */
const { compare: gradeCompare } = await import(
  'data:text/javascript;charset=utf-8,' +
    encodeURIComponent(`${readFileSync(path.join(root, 'public', 'grade-lib.js'), 'utf8')}\nexport { compare };`)
);

/**
 * Ловушки задания (Task.traps): код выполняется, и сравнитель приложения
 * не принимает его результат за эталонный. Ловушка, совпавшая с эталоном,
 * не показалась бы никогда — верный ответ засчитывается раньше, чем ищется
 * ловушка, — то есть дефект молчал бы, и поймать его можно только здесь.
 */
async function checkTraps(t, expected, run) {
  for (const [i, tr] of (t.traps ?? []).entries()) {
    const at = `ловушка ${i + 1}`;
    if (!tr.code?.trim() || !tr.message || tr.message.trim().length < 20) {
      fail(t.id, `${at}: нет кода или объяснение короче 20 знаков`);
      continue;
    }
    /*
     * В fill человек вводит только пропуски, остальной код задан шаблоном, а
     * ловушка опознаётся по результату собранного кода (TaskView.matchTrap).
     * Ловушка, которая правит то, что в шаблоне зафиксировано (пропущенный
     * параметр, другая частота, соседняя функция), недостижима: такой ответ
     * из пропусков не собрать, и объяснение никогда не покажется. Найдено
     * 2026-10-08: из семи fill-ловушек прошлых заходов четыре были такими.
     * Проверка необходимая, не достаточная: ловушка обязана выглядеть как
     * шаблон с чем-то другим в пропусках; сработает ли она, решает результат.
     */
    if (t.mode === 'fill' && t.template) {
      const escapeLiteral = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      const shape = new RegExp(`^${t.template.split('___').map(escapeLiteral).join('([\\s\\S]*?)')}$`);
      if (!shape.test(tr.code)) {
        fail(t.id, `${at} не собирается из шаблона fill: человек вводит только пропуски, такой ответ у него получиться не может. Перенесите ловушку в write-задание того же навыка`);
      }
    }
    let got;
    try {
      got = await run(tr.code);
    } catch (e) {
      fail(t.id, `${at} не выполняется — ${e.message}. Ловушка должна давать неверный результат, а не падать: ошибку исполнения разбирает diagnose`);
      continue;
    }
    if (gradeCompare(got, expected, { orderMatters: !!t.orderMatters }).ok) {
      fail(t.id, `${at} даёт результат, который проверка засчитает как верный`);
    }
  }
}

/** Запускает код заданий ровно тем же путём, что и public/python-worker.js — контракт result=, чистая ошибка при провале. */
async function runPython(code) {
  const out = await runCell(root, code);
  if (!out.ok) throw new Error(workerCodeText(out.message));
  return { columns: out.table.columns, rows: out.table.rows };
}

/**
 * Готовые паки — с исполнимым контентом (весь или частично). У domain-core
 * пока наполнена только часть графа: скиллы без единого задания — это не
 * дефект, а нормальное промежуточное состояние трека в процессе наполнения
 * (см. checkLessons ниже — покрытие карточками требуется только там, где уже
 * есть задания, а не на весь граф разом). python-core наполняется тем же
 * образом — на момент первого батча заполнен только один скилл из пятнадцати.
 */
const packs = ['sql-core', 'domain-core', 'python-core', 'model-core'];

/**
 * Черновые паки: граф навыков спроектирован, контента ещё нет вообще.
 *
 * Они лежат в репозитории до наполнения намеренно. Карта треков на главной
 * строится по ним, поэтому структура успевает поспорить сама с собой раньше,
 * чем в неё вложены десятки заданий: цикл в предпосылках или предпосылка
 * с более высоким уровнем стоит здесь минуты, а не переписывания пака.
 * Проверяется у них только граф — заданий и карточек спрашивать не с чего.
 */
const draftPacks = [];

/**
 * Исполняется ли код этого трека по-настоящему.
 *
 * Держится в одном месте, потому что от этого зависят три разные вещи:
 * какие режимы заданию разрешены, запускается ли эталон и требуется ли
 * от пропусков быть содержательными. Зеркалит `runsCode` у исполнителя
 * (src/engine/executors.ts) — если реестр там изменится, эта строка обязана
 * измениться вместе с ним.
 */
const runsCodeTrack = (track) => track === 'sql' || track === 'python';

let failed = 0;
const fail = (id, msg) => {
  console.log(` FAIL  ${id}: ${msg}`);
  failed++;
};

const readPack = (id) =>
  JSON.parse(readFileSync(path.join(root, 'src', 'content', 'packs', `${id}.json`), 'utf8'));

const schemaDoc = JSON.parse(readFileSync(path.join(root, 'public', 'data', 'schema.json'), 'utf8'));
const schemaTableNames = new Set(schemaDoc.tables.map((t) => t.table));

/**
 * Опечатка или переименованная таблица в коде задания — ловится тут,
 * потому что нигде больше: чипы таблиц на карточке задания (см. taskTables
 * в src/content/index.ts) просто молча не покажут имя, которого нет в схеме,
 * и в приложении это выглядело бы как задание без единой таблицы, а не как
 * ошибка. Копия регулярки нарочная — тот же приём, что и в checkOptionPositions:
 * гейт обязан считать сам, а не звать код приложения.
 */
function checkTaskTableNames(pack) {
  for (const t of pack.tasks) {
    const code = [...codeFieldsOf(t)].map(([, value]) => value).join('\n');
    if (!code) continue;
    // Без «__» внутри имени: пропуск `___` в шаблоне — граница, а не продолжение
    // идентификатора (`dim_product___price` читается как dim_product и пропуск).
    const found = new Set(code.match(/\b(?:dim|fact|staging)_[a-z]+(?:_[a-z]+)*(?![a-z])/g) ?? []);
    for (const name of found) {
      if (!schemaTableNames.has(name)) fail(t.id, `код ссылается на таблицу «${name}», которой нет в schema.json`);
    }
  }
}

/**
 * Пропуск fill, который не решается тапом по панели ввода.
 *
 * Слова панели составные: `SUM(`, `LEFT JOIN`, `.groupby(`, `.reset_index()`.
 * Если шаблон держит точку, скобку или второе слово статичным текстом рядом
 * с пропуском, а значение пропуска — голое `groupby`, то тап по единственному
 * подходящему слову панели даёт `q4..groupby((` и синтаксическую ошибку:
 * решить можно только клавиатурой, а на телефоне это и есть цена панели.
 * Дефект уже стоил семи заданий SQL (3dfa4e4) и десяти pandas.
 *
 * Проверка: для каждого пропуска берём слова панели с тем же «ядром»
 * (без pd./np., точки, хвостовых скобок) либо начинающиеся с его значения,
 * подставляем слово вместо пропуска и сверяем собранное с solution без
 * учёта пробелов. Расхождение — слово есть, а тап по нему задание ломает.
 * Слово панели в этом же задании может быть нужно не для этого пропуска
 * (`AS` в другом месте), поэтому смотрим именно подстановку в пропуск.
 */
function checkPanelTapAssembly(pack) {
  const groups = (track) => (track === 'sql' ? SQL_KEYWORDS_BY_LEVEL : PYTHON_KEYWORDS_BY_LEVEL).flatMap((g) => g.words);
  const ws = (s) => s.replace(/\s+/g, '').toLowerCase();
  const core = (s) =>
    s.trim().replace(/^(pd|np)\./, '').replace(/^\.+/, '').replace(/[\s(\[)\]]+$/, '').toLowerCase();
  for (const t of pack.tasks) {
    if (t.mode !== 'fill' || !t.template || !Array.isArray(t.blanks)) continue;
    const parts = t.template.split('___');
    const words = groups(t.track);
    t.blanks.forEach((value, i) => {
      const v = String(value).trim();
      const cv = core(v);
      if (!cv) return;
      for (const w of words) {
        const sameCore = core(w) === cv;
        // Граница слова: `OR` — начало `ORDER BY` буквально, но не по смыслу.
        const longerFromValue =
          w.length > v.length &&
          w.toLowerCase().replace(/\s+/g, ' ').startsWith(v.toLowerCase()) &&
          !(/\w$/.test(v) && /^\w/.test(w.slice(v.length)));
        if (!sameCore && !longerFromValue) continue;
        const filled = [...t.blanks];
        filled[i] = w;
        const built = parts.reduce((acc, part, k) => acc + part + (k < filled.length ? filled[k] : ''), '');
        if (ws(built) !== ws(t.solution)) {
          fail(
            t.id,
            `пропуск ${i + 1}: тап по слову панели «${w}» ломает задание (значение «${v}», рядом в шаблоне остался хвост слова); ` +
              `перенеси точку/скобку из шаблона в пропуск, чтобы он дословно совпадал со словом панели`
          );
        }
      }
    });
  }
}

/**
 * Кириллица в кодовых полях задания.
 *
 * Проверка не результата, а условия, при котором поле честно нелокализовано.
 * `starter`, `template`, `blanks`, `solution`, `predictSql` — единственные
 * поля задания, у которых нет пары в `TaskTranslation` вообще (см. types.ts):
 * они не переводятся не по недосмотру, а по устройству формата, потому что
 * это исполнимый текст. Условие держится ровно пока в них нет естественного
 * языка. Как только появился — английский пользователь видит русскую прозу
 * между английским заголовком и английским разбором, и никакой перевод
 * этого уже не догонит.
 *
 * Тот же гейт уже стоит на `code` в tools-compare.json (см. конец файла).
 * Здесь он повторён по пакам, потому что первый раз находку не прогнали
 * по всем файлам того же устройства — и она нашлась ещё в пятнадцати
 * заданиях: комментарий с условием задачи («На странице срез:», «Вариант Б»)
 * и дважды имя меры кириллицей.
 *
 * Правило для контента, из которого чинились те пятнадцать: проза уезжает
 * в `brief` (он переводится), в коде остаются идентификаторы, числа
 * и знаки. Английский комментарий вместо русского — не решение, а тот же
 * дефект зеркально: русский пользователь получил бы английскую прозу.
 */
const CODE_FIELDS = ['starter', 'template', 'solution', 'predictSql'];

/**
 * Все кодовые поля задания — вместе с полями его шагов.
 *
 * Перебор через одно место, а не тремя копиями списка: у многошагового
 * задания код лежит в шагах, и проверка, знающая только про поля верхнего
 * уровня, не упала бы, а просто перестала бы его видеть. Этот класс пропуска
 * в проекте уже случался (захардкоженный список файлов перевода), и вид
 * у него всегда один: гейт рапортует «в порядке», не посмотрев.
 */
function* codeFieldsOf(t) {
  for (const field of CODE_FIELDS) {
    if (typeof t[field] === 'string') yield [field, t[field]];
  }
  for (const [i, step] of (t.steps ?? []).entries()) {
    for (const field of CODE_FIELDS) {
      if (typeof step[field] === 'string') yield [`${field} шага ${i + 1}`, step[field]];
    }
  }
}

/** Значения пропусков задания и его шагов — тем же перебором и по той же причине. */
function* blanksOf(t) {
  for (const [i, blank] of (t.blanks ?? []).entries()) yield [`№${i + 1}`, blank];
  for (const [k, step] of (t.steps ?? []).entries()) {
    for (const [i, blank] of (step.blanks ?? []).entries()) yield [`№${i + 1} шага ${k + 1}`, blank];
  }
}

/**
 * Ширина строки-комментария в блоке кода.
 *
 * `pre.sql-block` — это `white-space: pre-wrap`, и на 375 px в него влезает
 * 41 знак (замерено `Range.getClientRects` по живому блоку). Длинную строку
 * кода перенос уродует, но не искажает: `SELECT` остаётся `SELECT`. Таблицу,
 * выровненную пробелами, он **разрушает** — колонки перестают стоять друг
 * под другом, а вся задача в `sql-023` и `sql-059` состоит в том, чтобы
 * прочитать такую таблицу. До правки они были 57–58 знаков, то есть
 * на телефоне не читались вовсе.
 *
 * Лимит проверяется только у комментариев, потому что таблица живёт именно
 * там; сам код под него не загнать (`ROUND(SUM(...) / SUM(...), 1) AS ...`
 * длиннее в любом виде). Цифра та же, что у `.scenario` — 39 знаков
 * с запасом к измеренному 41.
 */
const COMMENT_WIDTH = 39;
const isComment = (line) => /^\s*(--|\/\/|#)/.test(line);

function checkCommentWidth(t) {
  for (const [field, value] of codeFieldsOf(t)) {
    for (const line of value.split('\n')) {
      if (isComment(line) && line.length > COMMENT_WIDTH) {
        fail(t.id, `строка-комментарий в ${field} длиннее ${COMMENT_WIDTH} знаков (${line.length}) — на 375 px она переносится: «${line.trim()}»`);
      }
    }
  }
}

function checkCodeLocaleNeutral(pack) {
  const before = failed;
  let checked = 0;
  for (const t of pack.tasks) {
    for (const [field, value] of codeFieldsOf(t)) {
      checked++;
      if (/[А-Яа-яЁё]/.test(value)) {
        fail(t.id, `в поле ${field} есть кириллица — оно не переводится вовсе, прозе место в brief`);
      }
    }
    for (const [where, blank] of blanksOf(t)) {
      checked++;
      if (/[А-Яа-яЁё]/.test(blank)) {
        fail(t.id, `в пропуске ${where} есть кириллица — blanks не переводятся, значение пропуска обязано быть кодом`);
      }
    }
    checkCommentWidth(t);
  }
  if (failed === before) console.log(`  ok   кодовых полей без естественного языка: ${checked}`);
}

/**
 * Граф навыков — общая проверка для готовых и черновых паков.
 *
 * Порядок выдачи заданий целиком выводится отсюда: планировщик разворачивает
 * границу графа по предпосылкам, и цикл или предпосылка с более высоким tier
 * означают не косметический дефект, а тему, которая либо не откроется никогда,
 * либо откроется раньше того, на чём держится.
 */
/**
 * Попутный навык задания (`alsoTrains`) не выше основного по tier и не его
 * потомок в графе (не требует основного навыка, прямо или через цепочку).
 *
 * Карточка теории показывается только по `task.skill`: цель выше или ниже
 * по графу зачлась бы раньше, чем человек её увидит (ROADMAP §8). Хранилище
 * с 12-04 пишет попутный навык только начатым и только при успехе, но гейт
 * держит и сам контент: такое ребро в задании — ошибка в мысли о графе,
 * а не только в последствиях (аудит 12-02, #18, #19).
 */
function checkAlsoTrains(pack, t) {
  const byId = new Map(pack.skills.map((s) => [s.id, s]));
  const main = byId.get(t.skill);
  if (!main) return;
  const requires = (id, target, seen = new Set()) => {
    if (id === target) return true;
    if (seen.has(id)) return false;
    seen.add(id);
    return (byId.get(id)?.prereqs ?? []).some((p) => requires(p, target, seen));
  };
  for (const id of t.alsoTrains ?? []) {
    const also = byId.get(id);
    if (!also) continue;
    if (also.tier > main.tier) fail(t.id, `alsoTrains «${id}» (tier ${also.tier}) выше основного навыка «${t.skill}» (tier ${main.tier})`);
    if (id !== t.skill && requires(id, t.skill)) fail(t.id, `alsoTrains «${id}» — потомок основного навыка «${t.skill}» в графе`);
  }
}

function checkGraph(pack) {
  const skillIds = new Set(pack.skills.map((s) => s.id));
  if (skillIds.size !== pack.skills.length) fail(pack.id, 'дублирующиеся id скиллов');
  for (const s of pack.skills) {
    if (s.track !== pack.track) {
      fail(s.id, `трек скилла «${s.track}» не совпадает с треком пака «${pack.track}»`);
    }
    // summary человек читает на карте навыков как проверку «умею или нет».
    // Огрызок вроде «Понимаю JOIN» проверить на себе невозможно.
    if (!s.summary || s.summary.length < 40) {
      fail(s.id, 'summary пустой или слишком короткий — по нему человек проверяет себя');
    }
    for (const p of s.prereqs) {
      if (!skillIds.has(p)) fail(s.id, `предпосылка «${p}» не существует`);
      const parent = pack.skills.find((x) => x.id === p);
      if (parent && parent.tier > s.tier) fail(s.id, `предпосылка «${p}» имеет более высокий tier`);
    }
  }
  // граф обязан быть ацикличным, иначе порядок выдачи не определён
  const seen = new Map();
  const visit = (id, stack) => {
    if (stack.includes(id)) return fail(id, `цикл в предпосылках: ${[...stack, id].join(' → ')}`);
    if (seen.get(id)) return;
    seen.set(id, true);
    const s = pack.skills.find((x) => x.id === id);
    s?.prereqs.forEach((p) => visit(p, [...stack, id]));
  };
  pack.skills.forEach((s) => visit(s.id, []));
  if (!pack.skills.some((s) => s.tier === 1 && s.prereqs.length === 0)) {
    fail(pack.id, 'нет ни одного скилла без предпосылок — треку не с чего начаться');
  }
  // Уровень без названия выводится на карте навыков голым числом.
  for (const t of new Set(pack.skills.map((s) => s.tier))) {
    if (!pack.tierNames?.[t]) fail(pack.id, `у уровня ${t} нет названия в tierNames`);
  }
  checkMilestones(pack, pack.tierMilestones, pack.tierNames, pack.id);
}

/**
 * Вводная карточка трека (`Pack.intro`) необязательна — трек может быть
 * в начале наполнения и без неё. Но если она есть, пустое или огрызочное
 * поле хуже отсутствия карточки: человек открывает «О треке» и утыкается
 * в заглушку на первом же экране трека.
 */
/**
 * Вехи уровней (`tierMilestones`, src/content/milestones.ts): у каждого этапа с заданиями —
 * уровень графа и «сверх программы» (level 5) — есть веха в обеих локалях, заголовок до 50 знаков,
 * строка до 160. `ms` и `names` — поля пака или его перевода.
 */
function checkMilestones(pack, ms, names, label) {
  const stages = new Set();
  for (const t of pack.tasks) {
    const sk = pack.skills.find((x) => x.id === t.skill);
    stages.add(t.level === 5 ? 5 : sk?.tier);
  }
  for (const st of [...stages].filter(Boolean).sort()) {
    const m = ms?.[st];
    if (!m?.title || !m?.text) {
      fail(label, `у этапа ${st} нет вехи в tierMilestones`);
      continue;
    }
    if (m.title.length > 50) fail(label, `заголовок вехи ${st} длиннее 50 знаков (${m.title.length})`);
    if (m.text.length > 160) fail(label, `строка вехи ${st} длиннее 160 знаков (${m.text.length})`);
    if (st === 5 && !names?.[5]) fail(label, 'у этапа 5 нет имени в tierNames');
  }
}

function checkIntro(pack) {
  if (!pack.intro) return;
  const fields = ['what', 'where', 'idea', 'limits', 'bridge'];
  for (const field of fields) {
    const value = pack.intro[field];
    if (!value || value.trim().length < 40) {
      fail(pack.id, `intro.${field} пустой или слишком короткий`);
    }
  }
}

/** Имена колонок датасета — заодно проверяем, что задания не ссылаются на несуществующее. */
const knownColumns = new Set();
for (const t of db.exec("SELECT name FROM sqlite_master WHERE type='table'")[0].values.map((v) => v[0])) {
  for (const c of db.exec(`PRAGMA table_info(${t})`)[0].values) knownColumns.add(c[1]);
}

function runSql(sql) {
  const stmt = db.prepare(sql);
  const rows = [];
  let columns = [];
  try {
    while (stmt.step()) {
      if (!columns.length) columns = stmt.getColumnNames();
      rows.push(stmt.get());
    }
    if (!columns.length) columns = stmt.getColumnNames();
  } finally {
    stmt.free();
  }
  return { columns, rows };
}

/**
 * Покрытие навыка заданиями.
 *
 * «Пак кажется тонким» превращаем в измеримое условие сборки: у навыка,
 * которому уже дали хотя бы одно задание, должно быть не меньше трёх —
 * иначе SRS быстро выест единственное задание и повторять нечем. Требование
 * применяется только к затронутым скиллам: у domain-core часть графа ещё
 * пустая, и это нормальное промежуточное состояние (см. draftPacks и
 * checkLessons выше), а не дефект.
 *
 * Разнообразие режима проверяется только там, где режимов вообще несколько —
 * то есть в треке с исполнителем кода (sql). В domain единственный
 * допустимый режим — predict (см. проверку выше), и требовать от него
 * разнообразия было бы поводом всегда падать.
 */
function checkSkillCoverage(pack) {
  const bySkill = new Map();
  for (const t of pack.tasks) {
    if (!bySkill.has(t.skill)) bySkill.set(t.skill, []);
    bySkill.get(t.skill).push(t);
  }
  for (const [skillId, tasks] of bySkill) {
    if (tasks.length < 3) {
      fail(skillId, `у навыка ${tasks.length} задание(й), минимум 3 — SRS не наберёт повторений`);
      continue;
    }
    if ((pack.track === 'sql' || pack.track === 'python') && new Set(tasks.map((t) => t.mode)).size < 2) {
      fail(skillId, `все ${tasks.length} заданий в режиме «${tasks[0].mode}» — нет разнообразия ввода`);
    }
  }
}

/**
 * Позиция верного варианта после перемешивания.
 *
 * В файлах верный вариант стоит первым — так задание пишется и правится,
 * и менять это неудобно. Но показывать его первым нельзя: до перемешивания
 * 158 заданий из 159 держали верный ответ на первой позиции, то есть весь
 * режим predict проходился по признаку положения, мимо вопроса.
 *
 * Гейт повторяет ту же детерминированную перестановку, что и приложение
 * (см. shuffleOptions в src/content/index.ts), и смотрит на итог. Проверяются
 * две вещи, каждая ловит свою поломку: перестановка вообще применяется
 * (иначе первая позиция соберёт почти всё) и она не выродилась на этом
 * наборе id (зерно от id — величина фиксированная, и перекос теоретически
 * возможен без единой ошибки в коде). Порог 55% — заведомо выше случайного
 * разброса на десятках заданий и заведомо ниже той картины, ради которой
 * проверка написана.
 *
 * Копия алгоритма здесь намеренная: гейт обязан считать сам, а не звать
 * код приложения, иначе он подтвердит любую перестановку, включая её
 * отсутствие.
 */
function checkOptionPositions(pack) {
  const seedFrom = (s) => {
    let h = 2166136261;
    for (let i = 0; i < s.length; i++) {
      h ^= s.charCodeAt(i);
      h = Math.imul(h, 16777619);
    }
    return h >>> 0;
  };
  const rngFrom = (seed) => {
    let a = seed;
    return () => {
      a = (a + 0x6d2b79f5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  };

  const positions = new Map();
  let total = 0;
  /** Зерно то же, что у плеера (shuffleOptions в content/index.ts): иначе считалась бы чужая раскладка. */
  const count = (options, seed) => {
    if (!options || options.length < 2) return;
    const rnd = rngFrom(seedFrom(seed));
    const shuffled = [...options];
    for (let i = shuffled.length - 1; i > 0; i--) {
      const j = Math.floor(rnd() * (i + 1));
      [shuffled[i], shuffled[j]] = [shuffled[j], shuffled[i]];
    }
    const at = shuffled.findIndex((o) => o.correct);
    positions.set(at, (positions.get(at) ?? 0) + 1);
    total++;
  };
  for (const t of pack.tasks) {
    count(t.options, t.id);
    // Варианты внутри шагов считаются наравне: иначе проверка на «решается
    // по положению ответа» просто перестала бы видеть новый тип заданий —
    // не упав, а исчезнув.
    (t.steps ?? []).forEach((step, i) => {
      if (step.kind === 'interpret') count(step.options, `${t.id}:${i}`);
    });
  }
  if (total < 10) return; // на горстке заданий разброс ничего не значит

  const worst = [...positions.entries()].sort((a, b) => b[1] - a[1])[0];
  const share = worst[1] / total;
  const layout = [...positions.entries()].sort((a, b) => a[0] - b[0]).map(([p, n]) => `${p + 1}: ${n}`).join(', ');
  if (share > 0.55) {
    fail(pack.id, `верный вариант оказывается на позиции ${worst[0] + 1} у ${Math.round(share * 100)}% заданий (${layout}) — задание решается по положению ответа`);
  } else {
    console.log(`  ok   позиция верного варианта после перемешивания — ${layout} из ${total}`);
  }
}

/**
 * Многошаговое задание: «посчитай → интерпретируй».
 *
 * Проверяется то же, что у одношагового, плюс единственное, что у этого типа
 * есть своего, — связь между шагами. Правило типа (см. TaskStep в
 * content/types.ts): шаг интерпретации говорит о результате предыдущего
 * расчётного шага и ни о чём другом. Отсюда проверка чисел ниже: она и есть
 * причина, по которой двухэтапное задание вообще проверяемо гейтом, а не
 * становится первым контентом, правильность которого не проверяет ничто.
 */
async function checkSteps(pack, t) {
  const steps = t.steps;
  if (steps.some((s) => s.kind === 'compute') && !runsCodeTrack(pack.track)) {
    fail(t.id, `шаги есть, а исполнителя кода у трека «${pack.track}» нет — расчётный шаг некому выполнить`);
    return;
  }
  if (steps.length < 2) {
    fail(t.id, 'шагов меньше двух — одношаговое задание пишется без steps, иначе одно и то же записывается двумя способами');
    return;
  }
  /*
   * «Собрать и объяснить»: первым шагом может быть `relate` (модель собирается руками, эталон выводится
   * из внешних ключей, его держит test:relate). Интерпретация после него говорит об эталоне, а не о
   * таблице результата, поэтому проверка чисел вопроса ниже к ней не применяется.
   */
  if (steps[0].kind !== 'compute' && steps[0].kind !== 'relate') fail(t.id, 'первый шаг не расчётный и не сборка модели — интерпретировать нечего');
  if (steps[steps.length - 1].kind !== 'interpret') {
    fail(t.id, 'последний шаг не интерпретация — задание заканчивается на числах, а не на их смысле');
  }

  /*
   * Одношаговые поля на многошаговом задании — второй источник правды:
   * плеер их не смотрит (см. resolveSteps), а человек, который будет править
   * задание, увидит два эталона и не узнает, какой из них работает.
   */
  for (const field of ['solution', 'template', 'blanks', 'starter', 'options', 'predictSql', 'predictQuestion', 'scenario']) {
    if (t[field] !== undefined) fail(t.id, `у задания с шагами заполнено одношаговое поле ${field} — плеер его не покажет`);
  }
  if (t.hints?.length) fail(t.id, 'подсказки на уровне задания: у задания с шагами они принадлежат шагу');
  const firstCompute = steps.find((s) => s.kind === 'compute');
  if (firstCompute && t.mode !== firstCompute.mode) {
    fail(t.id, `mode задания «${t.mode}» не совпадает с режимом расчётного шага «${firstCompute.mode}»`);
  }

  /** Результат последнего выполненного расчётного шага — то, о чём спрашивает интерпретация. */
  let lastResult = null;
  let afterRelate = false;

  for (const [i, step] of steps.entries()) {
    const at = `${t.id} шаг ${i + 1}`;
    if (!step.hints?.length) fail(at, 'нет подсказок');

    if (step.kind === 'relate') {
      if (!step.question) fail(at, 'нет вопроса');
      if ((step.relate?.tables ?? []).length < 2) fail(at, 'у relate меньше двух таблиц');
      lastResult = null;
      afterRelate = true;
      console.log(`  ok   ${at} сборка модели (${step.relate.tables.length} таблиц, ${step.relate.traps.length} ловушек)`);
      continue;
    }

    if (step.kind === 'compute') {
      if (!step.goal) fail(at, 'нет формулировки результата (goal)');
      if (!step.solution) {
        fail(at, 'нет эталонного решения');
        lastResult = null;
        continue;
      }
      if (step.mode === 'fill') {
        if (!step.template || !step.blanks) {
          fail(at, 'режим fill без шаблона или значений пропусков');
        } else {
          const parts = step.template.split('___');
          if (parts.length - 1 !== step.blanks.length) {
            fail(at, `пропусков в шаблоне ${parts.length - 1}, значений ${step.blanks.length}`);
          } else if (parts.reduce((acc, part, k) => acc + part + (step.blanks[k] ?? ''), '') !== step.solution) {
            fail(at, 'шаблон с подставленными значениями не совпадает с эталоном');
          }
        }
      }
      let res;
      try {
        res = pack.track === 'sql' ? runSql(step.solution) : await runPython(step.solution);
      } catch (e) {
        fail(at, `эталон не выполняется — ${e.message}`);
        lastResult = null;
        continue;
      }
      if (!res.rows.length) fail(at, 'эталон возвращает пустой результат');
      if (pack.track === 'sql') {
        if (res.columns.some((c) => /^(sum|count|avg|round|min|max)\(/i.test(c))) {
          fail(at, `в эталоне колонка без алиаса: ${res.columns.find((c) => /^\w+\(/.test(c))}`);
        }
        if (step.orderMatters && !/order\s+by/i.test(step.solution)) fail(at, 'orderMatters, но в эталоне нет ORDER BY');
        if (!step.orderMatters && /order\s+by/i.test(step.solution) && !/over\s*\(/i.test(step.solution)) {
          fail(at, 'в эталоне есть ORDER BY, но orderMatters не выставлен — порядок не будет проверяться');
        }
      } else if (!/(^|\n)\s*result\s*=/.test(step.solution)) {
        fail(at, 'эталон не присваивает переменную result — см. контракт в ROADMAP.md §6');
      }
      /*
       * Ловушки шага проверяются тем же `checkTraps`, что и ловушки
       * одношагового задания: «выглядит как шаблон», «не выполняется»,
       * «совпала с эталоном». Шаг подставляется как задание — читаются
       * только поля id, traps, mode, template и orderMatters.
       */
      await checkTraps(
        { id: at, traps: step.traps, mode: step.mode, template: step.template, orderMatters: step.orderMatters },
        res,
        pack.track === 'sql' ? runSql : runPython
      );
      lastResult = res;
      console.log(`  ok   ${at} ${String(res.rows.length).padStart(5)} строк × ${res.columns.length}`);
      continue;
    }

    // --- шаг интерпретации
    if (!step.question) fail(at, 'нет вопроса');
    const correct = (step.options ?? []).filter((o) => o.correct);
    if (correct.length !== 1) fail(at, `должен быть ровно один верный вариант, найдено ${correct.length}`);
    if ((step.options ?? []).length < 3) fail(at, 'меньше трёх вариантов ответа');
    for (const o of step.options ?? []) {
      if (!o.why || o.why.length < 40) fail(at, `у варианта «${o.label}» нет содержательного разбора`);
    }
    if (!lastResult) {
      if (!afterRelate) fail(at, 'нет результата предыдущего расчётного шага — интерпретировать нечего');
      continue;
    }
    const strays = strayNumbers(step.question, lastResult);
    if (strays.length) {
      fail(
        at,
        `в вопросе числа, которых нет в результате расчёта: ${strays.join(', ')} — вопрос обязан говорить о том, что человек только что посчитал, а пороги и сравнения живут в вариантах ответа`
      );
    }
  }
}

/**
 * Числа вопроса, которых нет в результате расчёта.
 *
 * Проверяется только вопрос, и это не половинчатость, а единственное место,
 * где такая проверка вообще осмысленна: варианты-ловушки обязаны содержать
 * неверные числа по своему устройству, а верный вариант нередко называет
 * производное (разницу, разрыв в пунктах), которого в таблице нет ни в каком
 * виде. Граница гарантии отсюда: гейт ручается за числа в вопросе, за числа
 * в разборе вариантов — по-прежнему только пересчёт поштучно (ROADMAP §1,
 * урок аналитического разбора датасета).
 *
 * Допустимым считается любое округление до той точности, с какой число
 * написано, а также доля, записанная процентами, и величина, записанная
 * тысячами: 0.4123 в таблице оправдывает и «41%», и «41.2%».
 */
function strayNumbers(text, res) {
  const values = [];
  for (const row of res.rows) {
    for (const v of row) {
      if (typeof v === 'number') values.push(v, v * 100, v / 1000);
      else if (typeof v === 'string') {
        for (const m of v.match(/\d+(?:[.,]\d+)?/g) ?? []) values.push(Number(m.replace(',', '.')));
      }
    }
  }
  const asText = res.rows.map((row) => row.map((v) => String(v ?? '')).join(' ')).join(' ');
  const literals = String(text).match(/\d+(?:[.,]\d+)?/g) ?? [];
  return [
    ...new Set(
      literals.filter((lit) => {
        if (asText.includes(lit)) return false;
        const digits = (lit.split(/[.,]/)[1] ?? '').length;
        const scale = 10 ** digits;
        const target = Number(lit.replace(',', '.'));
        return !values.some((v) => Number.isFinite(v) && Math.abs(Math.round(v * scale) / scale - target) < 1e-9);
      })
    ),
  ];
}

for (const packId of packs) {
  const pack = readPack(packId);
  console.log(`\n=== Пак ${pack.id}: ${pack.tasks.length} заданий, ${pack.skills.length} скиллов`);

  checkGraph(pack);
  checkIntro(pack);
  checkSkillCoverage(pack);
  checkOptionPositions(pack);
  checkTaskTableNames(pack);
  checkPanelTapAssembly(pack);
  checkCodeLocaleNeutral(pack);
  const skillIds = new Set(pack.skills.map((s) => s.id));

  // --- задания
  const taskIds = new Set();
  for (const t of pack.tasks) {
    if (taskIds.has(t.id)) fail(t.id, 'дублирующийся id задания');
    taskIds.add(t.id);
    if (!skillIds.has(t.skill)) fail(t.id, `неизвестный скилл «${t.skill}»`);
    for (const s of t.alsoTrains ?? []) if (!skillIds.has(s)) fail(t.id, `неизвестный скилл в alsoTrains: «${s}»`);
    checkAlsoTrains(pack, t);
    if (!t.hints?.length && !t.steps) fail(t.id, 'нет подсказок');
    if (!t.explain || t.explain.length < 80) fail(t.id, 'разбор слишком короткий или отсутствует');
    if (!t.brief || !t.goal) fail(t.id, 'нет бизнес-постановки или формулировки результата');

    if (t.steps) {
      await checkSteps(pack, t);
      continue;
    }

    if (t.mode === 'waves') {
      /*
       * «Волны»: верность задаёт только dependsOn, эталонной раскладки нет.
       * Здесь проверяется содержание карточек; свойства движка (верная раскладка
       * существует и принимается, ошибочные падают) держит test:waves.
       */
      if (!t.orderQuestion) fail(t.id, 'нет вопроса для режима waves');
      const items = t.waveItems ?? [];
      if (!(t.waves >= 3 && t.waves <= 5)) fail(t.id, `волн ${t.waves}: допустимо 3...5`);
      if (items.length < 4 || items.length > 7) fail(t.id, `карточек ${items.length}: допустимо 4...7`);
      const ids = new Set(items.map((i) => i.id));
      if (ids.size !== items.length || [...ids].some((i) => !i)) fail(t.id, 'у карточек нет id или они повторяются');
      const stagingRows = db.exec('SELECT COUNT(*) FROM staging_raw_sellout')[0].values[0][0];
      const allowed = new Set([0, stagingRows, stagingRows * 2]);
      const numbersIn = (str) => [...(str ?? '').matchAll(/\d[\d , ]*/g)].map((m) => Number(m[0].replace(/[ , ]/g, ''))).filter((n) => n > 9);
      for (const it of items) {
        if (!it.label?.trim()) fail(t.id, 'у карточки нет подписи');
        if (!it.why || it.why.length < 40) fail(t.id, `у карточки «${it.label}» нет содержательного разбора`);
        for (const d of it.dependsOn ?? []) {
          if (!ids.has(d)) fail(t.id, `карточка «${it.label}» зависит от неизвестного «${d}»`);
          else if (items.find((x) => x.id === d).extra) fail(t.id, `карточка «${it.label}» зависит от лишней`);
        }
        if (it.extra && (it.dependsOn?.length || it.rows !== undefined)) fail(t.id, `лишняя карточка «${it.label}» не должна иметь dependsOn и rows`);
        if (it.dependsOn?.length && !it.earlyText) fail(t.id, `у карточки «${it.label}» с зависимостями нет earlyText: что будет, если поставить её рано`);
        if (it.dependsOn?.length && it.earlyStatus && !['failed', 'succeeded'].includes(it.earlyStatus)) fail(t.id, `earlyStatus «${it.earlyStatus}» вне failed/succeeded`);
        if (it.rows !== undefined && !allowed.has(it.rows)) fail(t.id, `rows ${it.rows} у «${it.label}» не из набора датасета ${[...allowed].join(', ')}`);
        for (const n of [...numbersIn(it.earlyText), ...numbersIn(it.orphanText)]) {
          if (!allowed.has(n)) fail(t.id, `число ${n} в исходе «${it.label}» не из набора датасета ${[...allowed].join(', ')}`);
        }
      }
      if (!items.some((i) => i.extra)) console.log(`  note ${t.id}: лишних карточек нет (допустимо, но ловушка «Wait» не отработана)`);
      continue;
    }

    if (t.mode === 'relate') {
      /*
       * «Проведите связи»: эталон выводится из внешних ключей schema.json, в задании только состав.
       * Здесь проверяется то, что нужно экрану; эталон, ловушки, числа симптомов и перевод
       * держит test:relate.
       */
      if (!t.orderQuestion) fail(t.id, 'нет вопроса для режима relate');
      const rel = t.relate;
      if (!rel || (rel.tables ?? []).length < 2) fail(t.id, 'у relate меньше двух таблиц');
      if (t.options?.length || t.solution) fail(t.id, 'у relate заданы варианты ответа или решение: ответ выводится из схемы');
      continue;
    }

    if (t.mode === 'spot') {
      /*
       * «Найдите, что не так»: верная таблица считается запросом к Kaiyo, дефекты выводятся из mutate.
       * Здесь проверяется то, что нужно экрану; строки, дефектные клетки, приманки, числа разборов
       * и перевод держит test:spot.
       */
      if (!t.orderQuestion) fail(t.id, 'нет вопроса для режима spot');
      const sp = t.spot;
      if (!sp || !sp.sql || !(sp.head ?? []).length || !(sp.rows ?? []).length) fail(t.id, 'у spot нет запроса или таблицы отчёта');
      if (t.options?.length || t.solution) fail(t.id, 'у spot заданы варианты ответа или решение: ответ выводится из mutate или source');
      if (sp?.source && (!sp.trap || !sp.key?.length || !sp.badRows?.length)) fail(t.id, 'у spot с source нет trap, key или badRows');
      continue;
    }

    if (t.mode === 'order') {
      /*
       * Проверяется только содержание, не раскладка на экране.
       *
       * «Перемешанный порядок не совпал с правильным» здесь не проверяется
       * намеренно: плеер по построению не отдаёт тождественную перестановку
       * (shuffledOrder в TaskView поворачивает её на один), и гейт, который
       * сверял бы это ещё раз, проверял бы работу функции, а не контент.
       */
      if (!t.orderQuestion) fail(t.id, 'нет вопроса для режима order');
      if (t.options?.length) fail(t.id, 'у задания order заданы варианты ответа — плеер покажет только пункты');
      const items = t.items ?? [];
      if (items.length < 3) fail(t.id, `пунктов ${items.length}, нужно от трёх`);
      /*
       * Потолок — не вкусовщина: правильных порядков у длинного списка
       * человек удержать в голове не может, и задание из рассуждения
       * превращается в возню со стрелками. Шесть — предел, при котором
       * последовательность ещё читается целиком.
       */
      if (items.length > 6) fail(t.id, `пунктов ${items.length}, больше шести не читается как последовательность`);
      const labels = new Set();
      for (const it of items) {
        if (!it.label?.trim()) fail(t.id, 'у пункта нет текста');
        if (labels.has(it.label)) fail(t.id, `пункт «${it.label}» повторяется`);
        labels.add(it.label);
        if (!it.why || it.why.length < 40) fail(t.id, `у пункта «${it.label}» нет содержательного разбора`);
      }
      if (t.scenario) {
        for (const line of t.scenario.split('\n')) {
          if (line.length > 39) fail(t.id, `строка scenario длиннее 39 знаков (${line.length}): «${line}»`);
        }
      }
      continue;
    }

    if (t.mode === 'predict') {
      // Предсказывать можно результат кода (predictSql) или последствие
      // решения (scenario) — но не то и другое сразу: плеер рисует что-то одно.
      if (!t.predictSql && !t.scenario && !t.figure) fail(t.id, 'нет ни запроса, ни ситуации, ни рисунка для режима predict');
      if (t.predictSql && (t.scenario || t.figure)) fail(t.id, 'заданы и predictSql, и scenario или figure — плеер покажет только одно');
      if (t.scenario && t.figure) fail(t.id, 'заданы и scenario, и figure — плеер покажет только рисунок');
      if (!t.predictQuestion) fail(t.id, 'нет вопроса для режима predict');
      // На экране 375 px в моноширинном .scenario помещается около 39 знаков;
      // white-space: pre-wrap переносит всё, что длиннее, и таблица, выровненная
      // пробелами, разъезжается. Измерено в браузере (см. ROADMAP.md §5).
      if (t.scenario) {
        for (const line of t.scenario.split('\n')) {
          if (line.length > 39) fail(t.id, `строка scenario длиннее 39 знаков (${line.length}): «${line}»`);
        }
      }
      const correct = (t.options ?? []).filter((o) => o.correct);
      if (correct.length !== 1) fail(t.id, `должен быть ровно один верный вариант, найдено ${correct.length}`);
      if ((t.options ?? []).length < 3) fail(t.id, 'меньше трёх вариантов ответа');
      for (const o of t.options ?? []) {
        if (!o.why || o.why.length < 40) fail(t.id, `у варианта «${o.label}» нет содержательного разбора`);
      }
      continue;
    }

    /*
     * Треки без исполнителя кода.
     *
     * `domain` остаётся только в predict: там задания — бизнес-ситуации,
     * писать нечего в принципе.
     *
     * `model` умеет ещё и fill. Исполнителя DAX нет и не будет (ROADMAP §6),
     * но fill его и не требует: ответ сверяется с эталоном как текст
     * (src/engine/textGrade.ts), а шаблон вокруг пропусков задан заданием.
     * Режим `write` тут по-прежнему запрещён — свободную формулу сверить
     * текстом нельзя, у неё слишком много верных написаний.
     */
    if (pack.track !== 'sql' && pack.track !== 'python') {
      if (!(pack.track === 'model' && t.mode === 'fill')) {
        fail(
          t.id,
          `трек «${pack.track}» без исполнителя кода, а задание в режиме «${t.mode}» — допустим predict, order${pack.track === 'model' ? ' и fill' : ''}`
        );
        continue;
      }
    }

    if (!t.solution) {
      fail(t.id, 'нет эталонного решения');
      continue;
    }

    // Шаблон с пропусками обязан достраиваться ровно до эталона —
    // иначе человек введёт «правильный» ответ и получит расхождение.
    if (t.mode === 'fill') {
      if (!t.template || !t.blanks) {
        fail(t.id, 'режим fill без шаблона или значений пропусков');
      } else {
        const parts = t.template.split('___');
        if (parts.length - 1 !== t.blanks.length) {
          fail(t.id, `пропусков в шаблоне ${parts.length - 1}, значений ${t.blanks.length}`);
        } else {
          const built = parts.reduce((acc, part, i) => acc + part + (t.blanks[i] ?? ''), '');
          if (built !== t.solution) fail(t.id, 'шаблон с подставленными значениями не совпадает с эталоном');

          /*
           * Два пропуска подряд без подписи роли — тупик для читателя: слева
           * и справа от пустой пары нет слов, по которым видно, что вписывать
           * (ключевое слово и его аргумент? два варианта одного запроса?).
           * Замечено вживую на `___ ___` в неделе истории; подпись — серый
           * placeholder в пустом поле (Task.blankHints). Одиночные пропуски
           * подписи не требуют: их роль читается из соседних слов шаблона.
           */
          for (let i = 0; i + 2 < parts.length; i++) {
            if (!/^[ 	]+$/.test(parts[i + 1])) continue;
            for (const j of [i, i + 1]) {
              if (!String(t.blankHints?.[j] ?? '').trim()) {
                fail(t.id, `пропуски №${i + 1} и №${i + 2} стоят рядом, а у №${j + 1} нет подписи роли (blankHints)`);
              }
            }
          }
        }

        /*
         * Пропуск обязан быть решением, а не попаданием по клавише.
         *
         * Там, где код исполняется, пустяковый пропуск ловится задачей
         * целиком: ответ всё равно проверяется запуском. Там, где сверка
         * идёт текстом, этой страховки нет — и `fill` вырождается в угадайку
         * ровно тогда, когда в пропуске стоит одиночный символ вроде `)`
         * или цифра. Порог намеренно низкий: он отсекает вырождение,
         * а не задаёт стиль.
         */
        if (!runsCodeTrack(pack.track)) {
          for (const [i, b] of t.blanks.entries()) {
            if (String(b).trim().length < 2) {
              fail(t.id, `пропуск №${i + 1} («${b}») слишком мелкий, чтобы быть решением`);
            }
          }
        }

        /*
         * Пропуск не должен склеивать ключевое слово с аргументом — дефект
         * sql-098 до 2026-09-16: «JOIN dim_product p ON p.product_id =
         * f.product_id» и «WHERE f.week_start >= ...» стояли в двух
         * пропусках подряд одним куском, без единого слова шаблона между
         * ними, и форма ответа стала неоднозначной (см. querium-next-steps,
         * тридцатый заход). Ключевое слово-одиночка в пропуске (ORDER BY,
         * DESC в sql-093) не запрещена — она атомарна и без аргумента внутри
         * себя же читается однозначно. Только SQL: у python/model другой
         * синтаксис, и этот список к нему не относится.
         */
        if (pack.track === 'sql') {
          const CLAUSE_KEYWORDS = [
            'SELECT', 'FROM', 'LEFT JOIN', 'INNER JOIN', 'RIGHT JOIN', 'JOIN',
            'ON', 'WHERE', 'GROUP BY', 'HAVING', 'ORDER BY', 'WITH', 'UNION', 'LIMIT',
          ];
          for (const [i, b] of t.blanks.entries()) {
            const trimmed = String(b).trim();
            const glued = CLAUSE_KEYWORDS.find(
              (kw) => trimmed.toUpperCase().startsWith(kw) && trimmed.length > kw.length
            );
            if (glued) {
              fail(
                t.id,
                `пропуск №${i + 1} («${b}») склеивает ключевое слово «${glued}» с аргументом — ключевое слово остаётся в шаблоне, в пропуск идёт только аргумент`
              );
            }
          }
        }
      }
    }

    /*
     * Токен эталона обязан быть доступен в панели вставки уровня задания —
     * иначе человек видит в подсказке/эталоне конструкцию, набрать которую
     * с телефона можно только вручную, хотя панель для того и существует
     * (см. querium-next-steps, тридцатый заход, находка sql-086: LEFT JOIN
     * требовался на уровне 2, панель открывала его только с уровня 3).
     * Проверка по словам эталона, не подстрокой: без \b «END» ложно
     * находится внутри «INDEPENDENT». Длинные ключевые слова проверяются
     * раньше коротких, чтобы «LEFT JOIN» не спрятался за отдельным «JOIN».
     */
    if (pack.track === 'sql' && t.solution && t.level) {
      const solutionUpper = t.solution.toUpperCase();
      const levelEntries = SQL_KEYWORDS_BY_LEVEL.flatMap((g) => g.words.map((w) => [w, g.upTo])).sort(
        (a, b) => b[0].length - a[0].length
      );
      const escapeRe = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      for (const [kw, minLevel] of levelEntries) {
        if (minLevel <= t.level) continue;
        const pattern = /^[A-Z]/.test(kw) ? new RegExp(`\\b${escapeRe(kw)}`) : new RegExp(escapeRe(kw));
        if (pattern.test(solutionUpper)) {
          fail(t.id, `эталон уровня ${t.level} использует «${kw}» — в панели вставки он открывается только с уровня ${minLevel}`);
          break;
        }
      }
    }

    // Сверка текстом — единственная проверка этого задания, поэтому здесь
    // маршрут и заканчивается: исполнять нечего.
    if (!runsCodeTrack(pack.track)) continue;

    if (pack.track === 'sql') {
      let res;
      try {
        res = runSql(t.solution);
      } catch (e) {
        fail(t.id, `эталон не выполняется — ${e.message}`);
        continue;
      }
      if (!res.rows.length) fail(t.id, 'эталон возвращает пустой результат');
      if (res.columns.some((c) => /^(sum|count|avg|round|min|max)\(/i.test(c))) {
        fail(t.id, `в эталоне колонка без алиаса: ${res.columns.find((c) => /^\w+\(/.test(c))}`);
      }
      // Задание требует сортировки — значит, эталон обязан её содержать.
      if (t.orderMatters && !/order\s+by/i.test(t.solution)) fail(t.id, 'orderMatters, но в эталоне нет ORDER BY');
      if (!t.orderMatters && /order\s+by/i.test(t.solution) && !/over\s*\(/i.test(t.solution)) {
        fail(t.id, 'в эталоне есть ORDER BY, но orderMatters не выставлен — порядок не будет проверяться');
      }
      await checkTraps(t, res, runSql);
      console.log(`  ok   ${t.id} ${String(res.rows.length).padStart(5)} строк × ${res.columns.length} — ${t.title}`);
      continue;
    }

    // pack.track === 'python'
    if (!/(^|\n)\s*result\s*=/.test(t.solution)) {
      fail(t.id, 'эталон не присваивает переменную result — см. контракт в ROADMAP.md §6');
      continue;
    }
    let res;
    try {
      res = await runPython(t.solution);
    } catch (e) {
      fail(t.id, `эталон не выполняется — ${e.message}`);
      continue;
    }
    if (!res.rows.length) fail(t.id, 'эталон возвращает пустой результат');
    // Аналог проверки ORDER BY в SQL-ветке: сортировка не встроена в структуру
    // pandas-результата, и если orderMatters, эталон обязан явно вызывать sort_values.
    if (t.orderMatters && !/\.sort_values\s*\(/.test(t.solution)) {
      fail(t.id, 'orderMatters, но в эталоне нет .sort_values(...)');
    }
    await checkTraps(t, res, runPython);
    console.log(`  ok   ${t.id} ${String(res.rows.length).padStart(5)} строк × ${res.columns.length} — ${t.title}`);
  }
}

// --- Черновые треки: проверяем только структуру графа.
for (const packId of draftPacks) {
  const pack = readPack(packId);
  console.log(`\n=== Черновик ${pack.id}: ${pack.skills.length} скиллов, контента пока нет`);

  // Пак без явного признака черновика плеер подхватит как готовый и выдаст
  // человеку тему, за которой нет ни одного задания.
  if (pack.status !== 'draft') fail(pack.id, 'нет status: "draft" — пак выглядит как готовый к выдаче');
  if ((pack.tasks ?? []).length) {
    fail(pack.id, 'в черновом паке есть задания — их эталоны никто здесь не прогоняет');
  }

  checkGraph(pack);
  checkIntro(pack);

  const tiers = [...new Set(pack.skills.map((s) => s.tier))].sort();
  const counts = tiers.map((t) => `${pack.tierNames?.[t] ?? t} — ${pack.skills.filter((s) => s.tier === t).length}`);
  console.log(`  ok   ${pack.title}: ${counts.join(', ')}`);
}

/**
 * Задание, дословно повторяющее пример своей карточки теории.
 *
 * Карточка приёма показывается один раз, перед первой задачей на навык
 * (см. Lesson в content/types.ts), и это осознанный компромисс: готовый
 * образец помогает новичку и начинает мешать по мере роста навыка. Если же
 * первое задание на навык — точная копия того, что человек только что видел
 * в примере, компромисс не работает вообще: задание в режиме write проверяет
 * способность скопировать экран, а не вспомнить приём.
 *
 * Найдено разбором 2026-08-08: 10 заданий совпадали посимвольно (9 из них
 * в python — 21% трека), см. ROADMAP §6, пункт B. Порог — точное совпадение
 * после нормализации пробелов, а не похожесть: почти любое второе задание
 * на новый навык неизбежно похоже на пример структурно (та же конструкция
 * на том же датасете), и жёсткий порог по сходству ловил бы это же самое
 * методическое решение, а не дефект.
 */
const normCode = (s) => String(s ?? '').replace(/\s+/g, ' ').trim();

function checkTaskLessonDuplicate(pack, lessons) {
  const lessonBySkill = new Map(lessons.map((l) => [l.skill, l]));
  for (const t of pack.tasks) {
    const lesson = lessonBySkill.get(t.skill);
    if (!lesson) continue;
    const code = t.solution ?? t.predictSql ?? t.template;
    if (!code) continue;
    if (normCode(code) === normCode(lesson.example)) {
      fail(t.id, `дословно повторяет example карточки «${t.skill}» — проверяет копирование экрана, а не приём`);
    }
  }
}

/**
 * Конструкции в заданиях, которых нет в теории на пути к ним.
 *
 * Найдено разбором 2026-08-08 (ROADMAP §6, пункт A): человек узнаёт о приёме
 * из разбора после задания, а не до него — LIKE требовался в трёх заданиях
 * и не был введён нигде, OFFSET — в двух, BETWEEN и IN — в трёх каждый.
 * Проверка раньше объяснения — то, чего не делают в хороших продуктах.
 *
 * «Теория на пути к заданию» — это карточка собственного навыка задания
 * плюс карточки всех его предпосылок, взятые транзитивно: скилл открывается
 * только когда предпосылки пройдены (см. isUnlocked в srs/scheduler.ts),
 * значит к моменту задания человек мог видеть любую из этих карточек.
 * Требовать введения в карточке именно своего навыка было бы неверно —
 * INSTR может быть закреплена ещё в sql-where, а не в задании, которое её
 * использует три навыка спустя.
 *
 * Сами списки живут в scripts/lib/track-constructs.mjs — их читает ещё
 * и гейт лестницы режима истории, и разъехаться им нельзя.
 */

/**
 * Формы выражений — второй род того же вопроса, и добавлен он по жалобе
 * 2026-08-13, которую списком имён не поймать в принципе.
 *
 * Имя функции ищется подстрокой; «умножить колонку на число» именем
 * не называется вовсе. Между тем задание «посчитайте цену со скидкой 10%»
 * требует от новичка ровно этого, и вопрос «а как вообще пишется процент
 * от колонки» законен: в SELECT до сих пор стояли только имена колонок.
 * Здесь проверяется, что человек хотя бы раз видел саму форму — выражение
 * над колонкой, склейку строк, сравнение по диапазону, — а не только
 * функции, которые в ней участвуют.
 *
 * Регулярное выражение прогоняется по тому же корпусу, что и имена:
 * form/example/wrong карточки навыка и всех его предпосылок.
 */
/*
 * Буквенные классы включают кириллицу, и это обязательно, а не запас
 * на будущее: в задании код латинский (за этим следит checkCodeLocaleNeutral),
 * а в `form` карточки на месте колонок стоят русские слова — «мера», «период».
 * Без «а-яё» проверка сравнивала бы латинское задание с корпусом, в котором
 * искомой формы «не видно» никогда, и держала бы находку вечно.
 */
const WORD = 'a-zа-яё_';

const SQL_FORMS = [
  { label: 'арифметику над колонкой (колонка * число)', re: new RegExp(`[${WORD})\\]]\\s*[*/]\\s*[\\d(]|[\\d)]\\s*\\*\\s*[${WORD}(]`) },
  { label: 'сложение или вычитание колонок', re: new RegExp(`[${WORD})\\]]\\s*[+-]\\s*[${WORD}(]`) },
  { label: 'склейку строк ||', re: /\|\|/ },
  { label: 'сравнение по границе (>=, <=, >, <)', re: /[<>]=?/ },
  { label: 'проверку на пусто (is null / is not null)', re: /\bis\s+(not\s+)?null\b/ },
  { label: 'подзапрос в скобках', re: /\(\s*select\b/ },
];

const PYTHON_FORMS = [
  { label: 'арифметику над колонкой', re: new RegExp(`[)\\]]\\s*[*/]\\s*[\\d(${WORD}]`) },
  { label: 'логическое И/ИЛИ в маске (& или |)', re: /\)\s*[&|]\s*\(/ },
  { label: 'отрицание маски (~)', re: /~\s*[\w(]/ },
  { label: 'выбор нескольких колонок ([[...]])', re: /\[\[/ },
];

const TRACK_FORMS = { sql: SQL_FORMS, python: PYTHON_FORMS };

/** Хвост строки после `--` или `#` — проза, а не показанная форма. */
const stripComments = (s) => s.replace(/(--|#).*$/gm, '');

function checkTheoryIntroducesConstructs(pack, lessons) {
  const constructs = TRACK_CONSTRUCTS[pack.track];
  const forms = TRACK_FORMS[pack.track] ?? [];
  if (!constructs) return;
  const skillById = new Map(pack.skills.map((s) => [s.id, s]));
  const lessonBySkill = new Map(lessons.map((l) => [l.skill, l]));

  /**
   * Считаем приём введённым, только если он есть в form, example или wrong —
   * то есть в коде, который человек видит целиком и может выполнить кнопкой.
   *
   * Раньше сюда шли все поля карточки, и упоминание приёма в прозе гейт
   * успокаивало. Это ровно та дыра, ради которой проверка писалась: исходная
   * жалоба и была про COALESCE, который стоял в блоке «Как это пишется»
   * и один раз в самопроверке, а объяснения и показа не имел. Прозаическое
   * упоминание отличить от введения нельзя, показ в коде — можно.
   *
   * Ужесточение бесплатное: на момент правки строгое правило давало ноль
   * находок на обоих треках, то есть весь контент уже ему удовлетворял.
   * Ценность не в сегодняшних находках, а в том, что назвать приём в прозе
   * и тем закрыть гейт больше нельзя.
   */
  function corpus(skillId, seen = new Set()) {
    if (seen.has(skillId)) return '';
    seen.add(skillId);
    const skill = skillById.get(skillId);
    if (!skill) return '';
    const l = lessonBySkill.get(skillId);
    // Через перевод строки, а не пробел: ниже из корпуса вырезаются
    // комментарии «до конца строки», и склейка в одну строку съедала бы
    // вместе с комментарием весь остаток карточки.
    let text = l ? [l.form, l.example, l.wrong].filter(Boolean).join('\n') : '';
    for (const p of skill.prereqs) text += '\n' + corpus(p, seen);
    return text.toLowerCase();
  }

  for (const t of pack.tasks) {
    const code = [t.solution, t.predictSql, t.template].filter(Boolean).join('\n').toLowerCase();
    if (!code) continue;
    const available = corpus(t.skill);
    for (const kw of constructs) {
      if (code.includes(kw) && !available.includes(kw.trim())) {
        fail(t.id, `использует «${kw.trim()}», но эта конструкция не встречается в теории навыка «${t.skill}» и его предпосылок`);
      }
    }
    /*
     * Формы ищутся по коду без комментариев, и это не мелочь — на этом
     * замер один раз соврал зелёным. Проверка «сложение или вычитание
     * колонок» проходила у sql-020 и sql-055 потому, что в карточке
     * «Выборка и алиасы» стоял комментарий «-- выражение + алиас»:
     * буква, плюс, буква. То есть гейт удовлетворялся русской фразой
     * вместо показанной формулы — ровно тот способ обойти проверку,
     * ради закрытия которого корпус когда-то сузили до form/example/wrong.
     * Комментарий — это проза внутри кода, и для форм её надо снимать.
     */
    const codeOnly = stripComments(code);
    const availableCode = stripComments(available);
    for (const { label, re } of forms) {
      if (re.test(codeOnly) && !re.test(availableCode)) {
        fail(t.id, `требует ${label}, но такой формы нет в теории навыка «${t.skill}» и его предпосылок`);
      }
    }
  }
}

/**
 * Карточки теории для пака.
 *
 * Покрытие требуется не на весь граф, а только на скиллы, у которых уже есть
 * хотя бы одно задание: у domain-core большая часть скиллов ещё пустая, и это
 * нормальное состояние трека в процессе наполнения, а не дефект. Для sql-core
 * это условие эквивалентно старому «на все скиллы разом», потому что там
 * пустых скиллов нет.
 *
 * example/wrong исполняются в треках с исполнителем кода (sql, python) —
 * в domain это иллюстративный текст или готовые цифры расчёта, а не код.
 */
async function checkLessons(pack, lessonsFileId) {
  const { lessons } = JSON.parse(readFileSync(path.join(root, 'src', 'content', 'packs', `${lessonsFileId}.json`), 'utf8'));
  console.log(`\n=== Карточки теории (${pack.id}): ${lessons.length}`);

  checkTaskLessonDuplicate(pack, lessons);
  checkTheoryIntroducesConstructs(pack, lessons);

  const touchedSkills = new Set(pack.tasks.map((t) => t.skill));
  const covered = new Set(lessons.map((l) => l.skill));
  for (const skillId of touchedSkills) {
    if (!covered.has(skillId)) fail('lessons', `у скилла «${skillId}» есть задания, но нет карточки — человек встретит задачу без объяснения приёма`);
  }

  const seen = new Set();
  for (const l of lessons) {
    if (!pack.skills.some((s) => s.id === l.skill)) fail(l.skill, 'карточка ссылается на несуществующий скилл');
    if (seen.has(l.skill)) fail(l.skill, 'две карточки на один скилл');
    seen.add(l.skill);
    for (const field of ['why', 'form', 'example', 'reads', 'wrong', 'wrongWhy', 'selfCheck']) {
      if (!l[field] || String(l[field]).trim().length < 20) fail(l.skill, `блок «${field}» пустой или слишком короткий`);
    }

    const run = pack.track === 'sql' ? runSql : pack.track === 'python' ? runPython : null;
    if (!run) {
      console.log(`  ok   ${l.skill.padEnd(20)} карточка текстовая — не исполняется`);
      continue;
    }

    let ok;
    try {
      ok = await run(l.example);
    } catch (e) {
      fail(l.skill, `пример не выполняется — ${e.message}`);
      continue;
    }
    if (!ok.rows.length) fail(l.skill, 'пример возвращает пустой результат — объяснять на нём нечего');

    // Ошибочный вариант обязан отличаться от правильного: либо падать, либо давать
    // другой результат. Иначе карточка учит различию, которого в данных нет.
    let wrongRes = null;
    let wrongErr = null;
    try {
      wrongRes = await run(l.wrong);
    } catch (e) {
      wrongErr = e.message;
    }
    if (wrongRes) {
      const same =
        JSON.stringify(wrongRes.columns) === JSON.stringify(ok.columns) &&
        JSON.stringify(wrongRes.rows) === JSON.stringify(ok.rows);
      if (same) fail(l.skill, 'ошибочный вариант даёт тот же результат, что и правильный');
    } else if (/syntax error|синтаксическая ошибка|не создаёт переменную result/i.test(wrongErr)) {
      // Синтаксическая ошибка означает, что антипример написан обрывком кода.
      // Тогда проверка проходит по неверной причине — она ловит незакрытую скобку,
      // а не ту ошибку, которой посвящена карточка. И скопировать такой антипример,
      // чтобы увидеть последствия своими глазами, человек тоже не сможет.
      // Для python в ту же категорию попадает код без result: он не «падает
      // по существу», а просто не доходит до сравнения.
      fail(l.skill, `антипример не выполняется как целый фрагмент кода (${wrongErr}) — нужен работающий код, а не огрызок`);
    }
    const verdict = wrongErr ? `ошибка: ${wrongErr.slice(0, 40)}` : `${wrongRes.rows.length} строк, результат иной`;
    console.log(`  ok   ${l.skill.padEnd(20)} пример ${String(ok.rows.length).padStart(4)} строк · антипример — ${verdict}`);
  }
}

await checkLessons(readPack('model-core'), 'model-lessons');
await checkLessons(readPack('sql-core'), 'sql-lessons');
await checkLessons(readPack('domain-core'), 'domain-lessons');
await checkLessons(readPack('python-core'), 'python-lessons');

// --- Проверки, специфичные для отдельных заданий: смысл, а не только исполнимость.

// sql-014 бессмысленно, если новинка доехала во все регионы: без нулевых строк
// LEFT JOIN ничего не доказывает и задание вырождается в обычный INNER JOIN.
{
  const r = runSql(`
    SELECT r.region_name, COALESCE(SUM(f.units), 0) AS units
    FROM dim_region r
    LEFT JOIN dim_customer c ON c.region_id = r.region_id
    LEFT JOIN fact_sellout f
           ON f.customer_id = c.customer_id
          AND f.product_id = (SELECT product_id FROM dim_product WHERE product_name = 'Vitanor Forte x30')
    GROUP BY r.region_name`);
  const zeros = r.rows.filter((row) => row[1] === 0).length;
  if (r.rows.length !== 16) fail('sql-014', `ожидается 16 регионов, вернулось ${r.rows.length}`);
  if (zeros === 0) fail('sql-014', 'новинка доехала во все регионы — задание на LEFT JOIN теряет смысл');
  else if (zeros === 16) fail('sql-014', 'новинка не продаётся нигде — сравнивать нечего');
  else console.log(`\n  ok   sql-014: регионов без новинки — ${zeros} из 16 (LEFT JOIN оправдан)`);
}

// sql-013 держится на том, что у бренда в dim_promo действительно несколько акций,
// и текст задания называет конкретный масштаб раздувания — «почти вдесятеро»,
// «по 9–11 акций». Это уже не общее свойство данных, а цитата, которую нужно сверять.
{
  const r = runSql(`SELECT MIN(n) AS lo, MAX(n) AS hi FROM (SELECT COUNT(*) n FROM dim_promo GROUP BY brand)`);
  const [lo, hi] = r.rows[0];
  if (lo < 2) fail('sql-013', 'у бренда всего одна акция — размножения строк не произойдёт');
  else if (lo < 9 || hi > 11) fail('sql-013', `в тексте задания «по 9–11 акций», в базе ${lo}–${hi}`);
  else console.log(`  ok   sql-013: акций на бренд — ${lo}–${hi} (совпадает с текстом задания)`);
}

// Карточка sql-fanout цитирует числа так же, как их цитируют задания, а до
// 2026-09-07 её никто не сверял: в ней стояло «выручка вырастет ровно
// в одиннадцать раз», хотя множитель равен числу акций бренда и он свой
// у каждого — от девяти до одиннадцати. Соседний sql-013 говорил «по 9-11
// акций» и был под гейтом, карточка на том же экране говорила «одиннадцать»
// и под гейтом не была. Отсюда проверка: числа берутся из базы, форматируются
// обеими локалями и ищутся в прозе карточки. Гейт падает и тогда, когда
// поехали данные, и тогда, когда кто-то перепишет абзац мимо чисел.
{
  const r = runSql(`
    SELECT
      (SELECT COUNT(*) FROM fact_sellout f JOIN dim_product p ON p.product_id = f.product_id
        WHERE p.brand = 'Aqualis') AS before_join,
      (SELECT COUNT(*) FROM fact_sellout f JOIN dim_product p ON p.product_id = f.product_id
         JOIN dim_promo m ON m.brand = p.brand WHERE p.brand = 'Aqualis') AS after_join,
      (SELECT COUNT(*) FROM dim_promo WHERE brand = 'Aqualis') AS promo_aqualis,
      (SELECT COUNT(*) FROM dim_promo WHERE brand = 'Fruvia') AS promo_fruvia`);
  const [beforeJoin, afterJoin, promoAqualis, promoFruvia] = r.rows[0];

  if (afterJoin !== beforeJoin * promoAqualis) {
    fail('sql-fanout', `множитель размножения ${afterJoin / beforeJoin} не равен числу акций «Aqualis» (${promoAqualis}) — карточка объясняет механизм, которого в данных нет`);
  } else if (promoAqualis === promoFruvia) {
    fail('sql-fanout', `у «Aqualis» и «Fruvia» одинаково акций (${promoAqualis}) — карточка называет их как пример разных множителей`);
  } else {
    const cards = {
      ru: JSON.parse(readFileSync(path.join(root, 'src', 'content', 'packs', 'sql-lessons.json'), 'utf8')),
      en: JSON.parse(readFileSync(path.join(root, 'src', 'content', 'packs', 'sql-lessons.en.json'), 'utf8')),
    };
    // Разряды разделяет пробел в русском и запятая в английском — так числа
    // набраны в остальной прозе паков, и так их увидит читатель.
    const groupBy3 = (n, sep) => String(n).replace(/\B(?=(\d{3})+(?!\d))/g, sep);
    const quoted = {
      ru: [beforeJoin, afterJoin].map((n) => groupBy3(n, ' ')),
      en: [beforeJoin, afterJoin].map((n) => groupBy3(n, ',')),
    };
    let quotedOk = true;
    for (const [locale, doc] of Object.entries(cards)) {
      const card = doc.lessons.find((l) => l.skill === 'sql-fanout');
      if (!card) {
        fail('sql-fanout', `карточки нет в sql-lessons${locale === 'en' ? '.en' : ''}.json`);
        quotedOk = false;
        continue;
      }
      const prose = `${card.reads} ${card.wrongWhy}`;
      for (const n of quoted[locale]) {
        if (prose.includes(n)) continue;
        fail('sql-fanout', `в прозе карточки (${locale}) нет числа ${n} — счётчик строк назван не тем числом или абзац переписан мимо него`);
        quotedOk = false;
      }
    }
    if (quotedOk) console.log(`  ok   sql-fanout: «Aqualis» ${beforeJoin} строк до соединения и ${afterJoin} после — ровно ${promoAqualis} акций, у «Fruvia» ${promoFruvia}`);
  }
}

// sql-023 цитирует конкретные цифры в тексте задания. Если данные поехали, текст соврёт.
{
  const r = runSql(`
    SELECT d.year, SUM(f.units) AS units, COUNT(DISTINCT f.customer_id) AS outlets,
           ROUND(1.0 * SUM(f.units) / COUNT(DISTINCT f.customer_id), 1) AS per_outlet,
           ROUND(SUM(f.revenue) / SUM(f.units), 1) AS avg_price
    FROM fact_sellout f
    JOIN dim_product p ON p.product_id = f.product_id
    JOIN dim_date d ON d.date_id = f.week_start
    WHERE p.brand = 'Nettora' AND d.quarter = 1
    GROUP BY d.year ORDER BY d.year`);
  const quoted = [
    [2024, 10101, 79, 127.9, 184.7],
    [2025, 8158, 79, 103.3, 200.9],
    [2026, 4308, 37, 116.4, 203.8],
  ];
  const near = (a, b) => Math.abs(a - b) <= Math.max(0.15, Math.abs(b) * 0.005);
  r.rows.forEach((row, i) => {
    const q = quoted[i];
    if (!q) return;
    if (row[0] !== q[0] || !near(row[1], q[1]) || row[2] !== q[2] || !near(row[3], q[3]) || !near(row[4], q[4])) {
      fail('sql-023', `цифры в тексте задания разошлись с данными: в базе ${row.join(' / ')}, в тексте ${q.join(' / ')}`);
    }
  });
  if (!failed) console.log('  ok   sql-023: цифры в тексте задания совпадают с датасетом');
}

// sql-059 цитирует конкретные цифры в тексте задания. Если данные поехали, текст соврёт.
{
  const r = runSql(`
    SELECT d.year, SUM(f.units) AS units, ROUND(SUM(f.revenue)) AS revenue,
           ROUND(SUM(f.revenue) / SUM(f.units), 1) AS avg_price,
           COUNT(DISTINCT f.customer_id) AS outlets
    FROM fact_sellout f
    JOIN dim_product p ON p.product_id = f.product_id
    JOIN dim_date d ON d.date_id = f.week_start
    WHERE p.brand = 'Aqualis' AND d.quarter = 1 AND d.year IN (2024, 2025)
    GROUP BY d.year ORDER BY d.year`);
  const quoted = [
    [2024, 26531, 1406408, 53.0, 88],
    [2025, 20482, 1298947, 63.4, 88],
  ];
  const near = (a, b) => Math.abs(a - b) <= Math.max(0.15, Math.abs(b) * 0.005);
  r.rows.forEach((row, i) => {
    const q = quoted[i];
    if (!q) return;
    if (row[0] !== q[0] || row[1] !== q[1] || !near(row[2], q[2]) || !near(row[3], q[3]) || row[4] !== q[4]) {
      fail('sql-059', `цифры в тексте задания разошлись с данными: в базе ${row.join(' / ')}, в тексте ${q.join(' / ')}`);
    }
  });
  if (r.rows.length === 2 && !quoted.some((q, i) => !r.rows[i])) console.log('  ok   sql-059: цифры в тексте задания совпадают с датасетом');
}

/*
 * dom-067 и dom-068 — первые задания трека domain, чьи сценарии печатают
 * не выдуманные, а замеренные числа. У трека нет исполнителя кода, поэтому
 * сценарий здесь ровно так же беззащитен, как разбор predict-задания:
 * поправка в генераторе молча оставит на экране прошлогоднюю таблицу.
 *
 * Числа в сценарии округлены до целых процентов, и проверка это учитывает:
 * допуск 0.6 пункта означает «целое написано верно», а не «третий знак
 * не дрогнул». Сами явления (падение точности с горизонтом, единственный
 * перепрогноз) держит гейт датасета — здесь сверяется только цитата.
 */
{
  const measured = (sql) => runSql(sql).rows;
  const ACTUAL = `
    WITH actual AS (
      SELECT substr(week_start, 1, 7) AS ym, product_id, SUM(units) AS units
      FROM fact_sellout GROUP BY 1, 2)`;
  const near = (a, b) => Math.abs(a - b) <= 0.6;

  // dom-067: таблица «горизонт — прогноз — календарь».
  const horizons = measured(`${ACTUAL},
    naive AS (
      SELECT ym, product_id, units,
             LAG(units) OVER (PARTITION BY product_id ORDER BY ym) AS prev_units
      FROM actual)
    SELECT f.lag_months,
           100.0 * SUM(ABS(f.forecast_units - n.units)) / SUM(n.units) AS ours,
           100.0 * SUM(ABS(n.prev_units - n.units)) / SUM(n.units) AS naive
    FROM fact_forecast_snapshot f
    JOIN naive n ON n.product_id = f.product_id AND n.ym = substr(f.month_start, 1, 7)
    WHERE n.prev_units IS NOT NULL
    GROUP BY f.lag_months ORDER BY f.lag_months`);
  const quoted067 = [[1, 15, 33], [2, 27, 34], [3, 31, 34]];
  let ok067 = horizons.length === 3;
  horizons.forEach((row, i) => {
    const q = quoted067[i];
    if (!q || row[0] !== q[0] || !near(row[1], q[1]) || !near(row[2], q[2])) {
      ok067 = false;
      fail('dom-067', `сценарий разошёлся с данными: в базе ${row.map((v) => Math.round(v * 10) / 10).join(' / ')}, в тексте ${q?.join(' / ')}`);
    }
  });
  if (ok067) console.log('  ok   dom-067: таблица горизонтов в сценарии совпадает с датасетом');

  // dom-068: столбец смещения по брендам, порядок в сценарии тот же.
  const bias = measured(`${ACTUAL}
    SELECT p.brand, 100.0 * SUM(f.forecast_units - a.units) / SUM(a.units) AS bias
    FROM fact_forecast_snapshot f
    JOIN actual a ON a.product_id = f.product_id AND a.ym = substr(f.month_start, 1, 7)
    JOIN dim_product p ON p.product_id = f.product_id
    WHERE f.lag_months = 3
    GROUP BY p.brand ORDER BY bias DESC`);
  const quoted068 = [
    ['Nettora', 11], ['Rhinolar', -6], ['Vitanor', -7], ['Fruvia', -8], ['Milvara', -8],
    ['Pyrexan', -10], ['Gastrivo', -11], ['Krosti', -14], ['Aqualis', -15],
  ];
  let ok068 = bias.length === quoted068.length;
  if (!ok068) fail('dom-068', `в сценарии ${quoted068.length} брендов, в базе ${bias.length}`);
  bias.forEach((row, i) => {
    const q = quoted068[i];
    if (!q || row[0] !== q[0] || !near(row[1], q[1])) {
      ok068 = false;
      fail('dom-068', `сценарий разошёлся с данными: в базе ${row[0]} ${Math.round(row[1] * 10) / 10}%, в тексте ${q?.[0]} ${q?.[1]}%`);
    }
  });
  if (ok068) console.log('  ok   dom-068: столбец смещения в сценарии совпадает с датасетом');
}

// --- Цифры и факты, которые называет разбор (explain) заданий-предсказаний.
//
// У режима predict нет исполнимого эталона, поэтому проверка эталонов выше их не
// касается вообще: запрос в predictSql только показывается, а числа в разборе живут
// в тексте. Все проверки ниже поставлены при финальной вычитке разборов — каждое
// число там сверено с базой вручную, и эти блоки удерживают сверку в силе после
// любой правки генератора.

// sql-041: разбор утверждает, что соединение с dim_promo по бренду раздувает
// выборку «Nettora» ровно в 10 раз — это и есть весь смысл задания.
{
  const r = runSql(`
    SELECT
      (SELECT COUNT(*) FROM fact_sellout f
       JOIN dim_product p ON p.product_id = f.product_id
       WHERE p.brand = 'Nettora' AND f.week_start BETWEEN '2025-01-01' AND '2025-12-31') AS before,
      (SELECT COUNT(*) FROM fact_sellout f
       JOIN dim_product p ON p.product_id = f.product_id
       JOIN dim_promo m ON m.brand = p.brand
       WHERE p.brand = 'Nettora' AND f.week_start BETWEEN '2025-01-01' AND '2025-12-31') AS after`);
  const [before, after] = r.rows[0];
  if (before === 0 || after !== before * 10) {
    fail('sql-041', `в разборе «ровно в 10 раз», в базе ${before} → ${after}`);
  } else console.log(`  ok   sql-041: соединение по бренду раздувает выборку ${before} → ${after} (×10, как в разборе)`);
}

// sql-048: разбор говорит, что из трёх товаров по 98 ¥ на страницу LIMIT 3 OFFSET 33
// попадают два, а третий остаётся на предыдущей. Держится на местах 33–35 в рейтинге.
{
  const r = runSql(`
    SELECT (SELECT COUNT(*) FROM dim_product WHERE list_price = 98) AS at_98,
           (SELECT COUNT(*) FROM (SELECT list_price FROM dim_product ORDER BY list_price DESC LIMIT 3 OFFSET 33)
             WHERE list_price = 98) AS on_page`);
  const [at98, onPage] = r.rows[0];
  if (at98 !== 3 || onPage !== 2) {
    fail('sql-048', `в разборе три товара по 98 ¥ и два из них на странице, в базе ${at98} и ${onPage}`);
  } else console.log('  ok   sql-048: три товара по 98 ¥, на странице OFFSET 33 — два из них');
}

// sql-051: разбор объясняет тривиальный результат для Pharma тем, что канал сбыта
// у неё в базе один. Появится второй — объяснение станет неверным.
{
  const r = runSql(`
    SELECT COUNT(DISTINCT c.channel) AS n
    FROM fact_sellout f
    JOIN dim_product p ON p.product_id = f.product_id
    JOIN dim_customer c ON c.customer_id = f.customer_id
    WHERE p.division = 'Pharma'`);
  if (r.rows[0][0] !== 1) fail('sql-051', `в разборе «у Pharma один канал сбыта», в базе их ${r.rows[0][0]}`);
  else console.log('  ok   sql-051: у Pharma по-прежнему один канал сбыта — аптека');
}

// sql-052: разбор оправдывает выбор RANK вместо ROW_NUMBER оговоркой, что точных
// совпадений выручки внутри команды в этом году нет. Появятся — оговорку надо снимать.
{
  const r = runSql(`
    WITH rep_rev AS (
      SELECT c.rep_id, SUM(f.revenue) AS rev
      FROM fact_sellout f
      JOIN dim_customer c ON c.customer_id = f.customer_id
      WHERE f.week_start BETWEEN '2025-01-01' AND '2025-12-31'
      GROUP BY c.rep_id
    )
    SELECT COUNT(*) AS ties FROM (
      SELECT r.team, rr.rev FROM rep_rev rr JOIN dim_rep r ON r.rep_id = rr.rep_id
      WHERE r.role = 'rep' GROUP BY r.team, rr.rev HAVING COUNT(*) > 1)`);
  if (r.rows[0][0] !== 0) fail('sql-052', `в разборе «точных совпадений нет», в базе их ${r.rows[0][0]}`);
  else console.log('  ok   sql-052: одинаковой выручки внутри команды нет — оговорка в разборе верна');
}

// sql-056: вопрос и разбор называют две конкретные выручки — хвост ecom и первый
// месяц modern_trade. Именно на их подстановке друг вместо друга держится задание.
{
  const r = runSql(`
    WITH monthly AS (
      SELECT c.channel, substr(f.week_start, 1, 7) AS month, SUM(f.revenue) AS revenue
      FROM fact_sellout f
      JOIN dim_customer c ON c.customer_id = f.customer_id
      WHERE f.week_start BETWEEN '2025-01-01' AND '2025-03-31'
      GROUP BY c.channel, month
    )
    SELECT channel, month, ROUND(revenue) AS revenue FROM monthly
    WHERE (channel = 'ecom' AND month = '2025-03') OR (channel = 'modern_trade' AND month = '2025-01')
    ORDER BY channel, month`);
  const quoted = [['ecom', '2025-03', 2382221], ['modern_trade', '2025-01', 751734]];
  const same = r.rows.length === 2 && quoted.every((q, i) => q.every((v, j) => r.rows[i][j] === v));
  // Порядок ecom → modern_trade должен сохраниться и по алфавиту: на нём держится
  // сам сюжет — LAG берёт последнюю строку ecom как предыдущую для modern_trade.
  if (!same) fail('sql-056', `цифры в тексте задания разошлись с данными: в базе ${JSON.stringify(r.rows)}`);
  else console.log('  ok   sql-056: выручка ecom за март и modern_trade за январь совпадают с текстом');
}

// sql-121: разбор называет октябрь, ноябрь и январь Nettora, падение на 31% и 19%
// у всего рынка с октября на ноябрь. На сравнении двух процентов держится вывод
// «соседний месяц несёт и сезон», поэтому сверяются оба.
{
  const n = runSql(`
    SELECT substr(week_start, 1, 7) AS month, SUM(units) FROM fact_sellout
    WHERE product_id IN (SELECT product_id FROM dim_product WHERE brand = 'Nettora')
      AND substr(week_start, 1, 7) IN ('2025-10', '2025-11', '2026-01')
    GROUP BY 1 ORDER BY 1`).rows;
  const m = runSql(`
    SELECT substr(week_start, 1, 7) AS month, SUM(units) FROM fact_sellout
    WHERE substr(week_start, 1, 7) IN ('2025-10', '2025-11') GROUP BY 1 ORDER BY 1`).rows;
  const units = n.map((r) => r[1]);
  const pctN = Math.round(100 * (1 - units[1] / units[0]));
  const pctM = Math.round(100 * (1 - m[1][1] / m[0][1]));
  const ok = JSON.stringify(units) === JSON.stringify([2656, 1825, 1216]) && pctN === 31 && pctM === 19;
  if (!ok) fail('sql-121', `числа разбора разошлись с данными: Nettora ${JSON.stringify(units)}, −${pctN}%, рынок −${pctM}%`);
  else console.log('  ok   sql-121: октябрь/ноябрь/январь Nettora и −31% против −19% рынка совпадают с разбором');
}

// sql-057: разбор называет остаток в штуках и запас в неделях. Числа связаны
// делением, поэтому сверяются оба — иначе «почти 22 недели» может уехать молча.
{
  const r = runSql(`
    WITH weekly AS (
      SELECT f.week_start, SUM(f.units) AS units
      FROM fact_sellout f
      JOIN dim_customer c ON c.customer_id = f.customer_id
      WHERE c.served_by_distributor_id = (SELECT customer_id FROM dim_customer WHERE customer_name = 'Setouchi Trading Co.')
        AND f.product_id = (SELECT product_id FROM dim_product WHERE product_name = 'Aqualis Still 0.5 L')
        AND f.week_start BETWEEN '2025-10-06' AND '2025-12-29'
      GROUP BY f.week_start
    )
    SELECT
      (SELECT units_on_hand FROM fact_stock
         WHERE distributor_id = (SELECT customer_id FROM dim_customer WHERE customer_name = 'Setouchi Trading Co.')
           AND product_id = (SELECT product_id FROM dim_product WHERE product_name = 'Aqualis Still 0.5 L')
           AND month_start = '2025-12-01') AS on_hand,
      ROUND((SELECT units_on_hand FROM fact_stock
         WHERE distributor_id = (SELECT customer_id FROM dim_customer WHERE customer_name = 'Setouchi Trading Co.')
           AND product_id = (SELECT product_id FROM dim_product WHERE product_name = 'Aqualis Still 0.5 L')
           AND month_start = '2025-12-01') * 1.0 / AVG(units), 1) AS cover
    FROM weekly`);
  const [onHand, cover] = r.rows[0];
  if (onHand !== 1315 || Math.abs(cover - 21.9) > 0.3) {
    fail('sql-057', `в разборе 1315 штук и почти 22 недели, в базе ${onHand} и ${cover}`);
  } else console.log(`  ok   sql-057: остаток ${onHand} штук — ${cover} недели запаса (совпадает с разбором)`);
}

// sql-060: разбор называет «15 из 47 товаров» — и сам вывод о концентрации
// портфеля держится на этой доле, а не только на числе.
{
  const r = runSql(`
    WITH sku_rev AS (
      SELECT p.product_name, SUM(f.revenue) AS rev
      FROM fact_sellout f
      JOIN dim_product p ON p.product_id = f.product_id
      WHERE f.week_start BETWEEN '2025-01-01' AND '2025-12-31'
      GROUP BY p.product_name
    ),
    ranked AS (
      SELECT rev,
             100.0 * (SUM(rev) OVER (ORDER BY rev DESC ROWS BETWEEN UNBOUNDED PRECEDING AND CURRENT ROW) - rev)
               / (SELECT SUM(rev) FROM sku_rev) AS prev_share
      FROM sku_rev
    )
    SELECT (SELECT COUNT(*) FROM ranked WHERE prev_share < 50) AS leaders,
           (SELECT COUNT(*) FROM sku_rev) AS total`);
  const [leaders, total] = r.rows[0];
  if (leaders !== 15 || total !== 47) {
    fail('sql-060', `в разборе «15 из 47 товаров», в базе ${leaders} из ${total}`);
  } else console.log(`  ok   sql-060: половину выручки дают ${leaders} товаров из ${total} (как в разборе)`);
}

// sql-027: разбор утверждает не про данные, а про движок — что LIKE в SQLite
// сравнивает латиницу без учёта регистра, а `=` с учётом. Проверка стоит копейки
// и переживёт смену версии sql.js, где поведение могло бы измениться. Числа
// в тексте задания (163 строки, из них 107 и 56) сверяются здесь же: у predict
// нет исполнимого эталона, и разойтись с базой они могут только молча.
{
  const r = runSql(`
    SELECT SUM(sku_code = 'AQUA001') AS eq,
           SUM(sku_code LIKE 'AQUA001') AS lk,
           SUM(sku_code = 'aqua001') AS lower_eq
    FROM staging_raw_sellout`);
  const [eq, lk, lowerEq] = r.rows[0];
  if (lk !== 163 || eq !== 107 || lowerEq !== 56) {
    fail('sql-027', `в тексте 163 строки (107 + 56), в базе LIKE ${lk}, = ${eq}, строчных ${lowerEq}`);
  } else if (lk === eq) {
    fail('sql-027', 'LIKE перестал отличаться от = по регистру — задание держится ровно на этой разнице');
  } else console.log(`  ok   sql-027: LIKE находит ${lk} строк там, где = находит ${eq}`);
}

// Навык «Как объявлена таблица» (sql-schema, задания sql-087…sql-091). Его код —
// не читающий запрос, а объявление таблицы со вставками, и в приложении он только
// показывается: воркер пропускает одни SELECT/WITH. Верный вариант поэтому держится
// на утверждении о движке, которое не проверит ни один эталон, и проверить его
// можно одним способом — выполнить. Выполняется на пустой базе в памяти, а не
// на общей: запись в общую испортила бы каждую следующую сверку этого прогона.
{
  const sqlPack = readPack('sql-core');
  const sqlPackEn = readPack('sql-core.en');
  const byId = (pack, id) => pack.tasks.find((t) => t.id === id);
  const correctLabel = (id) => byId(sqlPack, id)?.options?.find((o) => o.correct)?.label ?? '';
  const scratch = (code, pragma) => {
    const d = new SQL.Database();
    if (pragma) d.run(pragma);
    let error = null;
    for (const stmt of code.split(';').map((s) => s.trim()).filter(Boolean)) {
      try {
        d.run(stmt);
      } catch (e) {
        error = e.message;
        break;
      }
    }
    return { d, error };
  };
  const rowsOf = (d, q) => d.exec(q)[0]?.values ?? [];
  const squash = (s) => s.replace(/\s+/g, ' ').replace(/\s*([(),])\s*/g, '$1').trim().toLowerCase();
  const group = (n, sep) => String(n).replace(/\B(?=(\d{3})+(?!\d))/g, sep);

  // sql-087: показанное объявление — то самое, что лежит в базе, ключ в нём один,
  // а числа и «сегодня повторов нет» в разборах вариантов сняты с данных.
  {
    const t = byId(sqlPack, 'sql-087');
    const real = runSql("SELECT sql FROM sqlite_master WHERE name = 'fact_sellout'").rows[0]?.[0] ?? '';
    const pk = runSql("SELECT name FROM pragma_table_info('fact_sellout') WHERE pk > 0").rows.map((r) => r[0]);
    const [rows, outlets, triples] = runSql(`
      SELECT COUNT(*), COUNT(DISTINCT customer_id),
             (SELECT COUNT(*) FROM (SELECT DISTINCT week_start, customer_id, product_id FROM fact_sellout))
      FROM fact_sellout`).rows[0];
    const ru = JSON.stringify(t);
    const en = JSON.stringify(byId(sqlPackEn, 'sql-087') ?? {});
    if (squash(t.predictSql) !== squash(real)) {
      fail('sql-087', 'объявление в задании разошлось с sqlite_master: задание показывает не ту таблицу, что лежит в базе');
    } else if (pk.join() !== 'sellout_id' || correctLabel('sql-087') !== 'sellout_id') {
      fail('sql-087', `ключ в базе [${pk}], верный вариант «${correctLabel('sql-087')}»`);
    } else if (!ru.includes(`${outlets} точки на ${group(rows, ' ')} строк`) || !en.includes(`${outlets} outlets over ${group(rows, ',')} rows`)) {
      fail('sql-087', `в продажах ${outlets} точек на ${rows} строк, а разбор варианта называет другие числа`);
    } else if (triples !== rows) {
      fail('sql-087', `разбор обещает, что сочетание неделя × точка × товар сегодня не повторяется, а различных сочетаний ${triples} на ${rows} строк`);
    } else console.log(`  ok   sql-087: объявление совпадает с базой, ключ sellout_id, ${outlets} точки на ${rows} строк`);
  }

  // sql-088: вторая вставка с занятым ключом отклонена, первая строка не тронута.
  {
    const { d, error } = scratch(byId(sqlPack, 'sql-088').predictSql);
    const rows = rowsOf(d, 'SELECT brand_id, brand_name FROM brand');
    if (!/UNIQUE constraint failed: brand\.brand_id/.test(error ?? '') || JSON.stringify(rows) !== '[[1,"Aqualis"]]' || !correctLabel('sql-088').startsWith('Ошибка')) {
      fail('sql-088', `ждали отказ по ключу и одну строку Aqualis, получили «${error}» и ${JSON.stringify(rows)}`);
    } else console.log(`  ok   sql-088: ${error}, в таблице одна строка`);
  }

  // sql-089: пропущенная колонка с NOT NULL — отказ. Разбор неверного варианта
  // утверждает ещё и обратное: без списка колонок ошибка была бы другой.
  {
    const code = byId(sqlPack, 'sql-089').predictSql;
    const { error } = scratch(code);
    const noList = scratch(code.replace('INSERT INTO brand (brand_id)', 'INSERT INTO brand')).error;
    if (!/NOT NULL constraint failed: brand\.brand_name/.test(error ?? '') || !correctLabel('sql-089').includes('NOT NULL')) {
      fail('sql-089', `ждали отказ по NOT NULL, получили «${error}»`);
    } else if (!/has 2 columns but 1 values/.test(noList ?? '')) {
      fail('sql-089', `вставка без списка колонок дала «${noList}», а разбор обещает ошибку числа значений`);
    } else console.log(`  ok   sql-089: ${error}`);
  }

  // sql-090: текст в колонке INTEGER SQLite принимает, число в кавычках приводит,
  // а сумма считает текст нулём — на этих трёх фактах стоят вариант и разбор.
  {
    const { d, error } = scratch(byId(sqlPack, 'sql-090').predictSql);
    const types = error ? [] : rowsOf(d, 'SELECT typeof(units) FROM stock ORDER BY sku').map((r) => r[0]);
    const sum = error ? null : rowsOf(d, 'SELECT SUM(units) FROM stock')[0]?.[0];
    if (error || types.join() !== 'integer,text' || sum !== 12 || !correctLabel('sql-090').includes("'twelve'")) {
      fail('sql-090', `ошибка «${error}», типы [${types}], сумма ${sum}: разбор держится на integer,text и сумме 12`);
    } else console.log('  ok   sql-090: \'12\' стало числом, \'twelve\' осталось текстом, сумма 12');
  }

  // sql-091: порядок пунктов обязан быть единственным. Связи берутся из схемы
  // данных (references в schema.json), а не из текста задания: каждый пункт
  // ссылается на предыдущий, и ни один не ссылается на стоящий позже. Иначе
  // в цепочке нашлась бы пара, которую можно переставить, и задание врало бы.
  {
    const refs = new Map(
      schemaDoc.tables.map((tb) => [
        tb.table,
        new Set(tb.columns.filter((c) => c.references && c.references.table !== tb.table).map((c) => c.references.table)),
      ])
    );
    const t = byId(sqlPack, 'sql-091');
    const tEn = byId(sqlPackEn, 'sql-091');
    let bad = 0;
    for (const [locale, items] of [['ru', t.items], ['en', tEn?.items ?? []]]) {
      const names = items.map((it) => it.label.match(/\b(?:dim|fact)_[a-z_]+\b/g) ?? []);
      if (names.length !== t.items.length || names.some((n) => n.length !== 1)) {
        fail('sql-091', `${locale}: в каждом пункте должна стоять ровно одна таблица`);
        bad++;
        continue;
      }
      const seq = names.map((n) => n[0]);
      for (let i = 0; i < seq.length; i++) {
        if (i > 0 && !refs.get(seq[i])?.has(seq[i - 1])) {
          fail('sql-091', `${locale}: ${seq[i]} не ссылается на ${seq[i - 1]}, эту пару можно переставить`);
          bad++;
        }
        for (let j = i + 1; j < seq.length; j++) {
          if (refs.get(seq[i])?.has(seq[j])) {
            fail('sql-091', `${locale}: ${seq[i]} ссылается на ${seq[j]}, а стоит раньше`);
            bad++;
          }
        }
      }
    }
    // Разбор: SQLite проверяет внешние ключи только после PRAGMA foreign_keys = ON.
    const ddl = 'CREATE TABLE p (id INTEGER PRIMARY KEY); CREATE TABLE c (id INTEGER PRIMARY KEY, p_id INTEGER REFERENCES p (id)); INSERT INTO c VALUES (1, 99)';
    const off = scratch(ddl).error;
    const on = scratch(ddl, 'PRAGMA foreign_keys = ON').error;
    if (off || !/FOREIGN KEY constraint failed/.test(on ?? '')) {
      fail('sql-091', `разбор говорит, что SQLite по умолчанию ключи не проверяет: без PRAGMA «${off}», с PRAGMA «${on}»`);
      bad++;
    }
    if (!bad) console.log('  ok   sql-091: порядок единственный по схеме данных, внешние ключи в SQLite проверяются только с PRAGMA');
  }

  // Карточка приёма: шестнадцать регионов в антипримере и «ни NOT NULL,
  // ни REFERENCES ни у одной таблицы» в разборе примера (им же вторит sql-089).
  {
    const regions = runSql('SELECT COUNT(*) FROM dim_region').rows[0][0];
    const declared = runSql("SELECT COUNT(*) FROM sqlite_master WHERE sql LIKE '%NOT NULL%' OR sql LIKE '%REFERENCES%'").rows[0][0];
    const lessonRu = readPack('sql-lessons').lessons.find((l) => l.skill === 'sql-schema');
    const lessonEn = readPack('sql-lessons.en').lessons.find((l) => l.skill === 'sql-schema');
    if (regions !== 16 || !lessonRu?.wrongWhy.startsWith('Шестнадцать') || !lessonEn?.wrongWhy.startsWith('Sixteen')) {
      fail('sql-schema', `в карточке шестнадцать регионов, в базе ${regions}`);
    } else if (declared !== 0) {
      fail('sql-schema', `карточка и sql-089 говорят, что ограничений в базе нет, а объявлены они у ${declared} таблиц`);
    } else console.log(`  ok   sql-schema: ${regions} регионов, ни NOT NULL, ни REFERENCES в базе нет`);
  }
}

// Трек domain цитирует опорные числа бизнеса в тексте заданий и карточек.
// Проверять их особенно важно: исполнимого эталона там нет вообще, и разойтись
// с датасетом текст может совершенно молча.
{
  const year = runSql(`
    SELECT ROUND(SUM(revenue)) AS total
    FROM fact_sellout WHERE week_start BETWEEN '2025-01-01' AND '2025-12-31'`);
  // dom-010 (итог года), dom-011 («около 51.5 млн»), карточка dom-sanity-check
  if (Math.abs(year.rows[0][0] - 51_533_887) > 51_533_887 * 0.005) {
    fail('domain', `годовая выручка 2025 разошлась с текстом: в базе ${year.rows[0][0]}, в тексте 51 533 887`);
  } else {
    console.log(`\n  ok   domain: годовая выручка 2025 — ${year.rows[0][0]} ¥ (цифры в тексте совпадают)`);
  }

  // dom-010 показывает первые три месяца и декабрь конкретными числами.
  const months = runSql(`
    SELECT substr(week_start, 1, 7) AS month, ROUND(SUM(revenue) / 1000) AS th
    FROM fact_sellout WHERE week_start BETWEEN '2025-01-01' AND '2025-12-31'
    GROUP BY 1 ORDER BY 1`);
  if (months.rows.length !== 12) fail('dom-010', `в 2025 году ${months.rows.length} месяцев вместо 12`);
  const quotedMonths = { '2025-01': 3717, '2025-02': 4155, '2025-03': 4694, '2025-12': 4408 };
  for (const [m, th] of months.rows) {
    if (quotedMonths[m] && Math.abs(th - quotedMonths[m]) > 1) {
      fail('dom-010', `${m}: в базе ${th} тыс., в тексте задания ${quotedMonths[m]} тыс.`);
    }
  }

  // dom-002 сверяет дашборд с учётной системой на мартовской цифре.
  const march = months.rows.find((r) => r[0] === '2025-03');
  if (march && Math.abs(march[1] * 1000 - 4_694_330) > 4_694_330 * 0.005) {
    fail('dom-002', `март 2025 разошёлся с текстом: в базе ${march[1] * 1000}, в тексте 4 694 330`);
  }

  // dom-007 держится на том, что разница 144 − 132 равна числу дистрибьюторов.
  const cust = runSql(`
    SELECT COUNT(*) AS total,
           SUM(CASE WHEN customer_type = 'distributor' THEN 1 ELSE 0 END) AS distributors
    FROM dim_customer`);
  const [total, distributors] = cust.rows[0];
  if (total !== 144 || distributors !== 12) {
    fail('dom-007', `в тексте 144 клиента и 12 дистрибьюторов, в базе ${total} и ${distributors}`);
  } else {
    console.log(`  ok   dom-007: ${total} клиентов, из них ${distributors} дистрибьюторов — разница ${total - distributors} совпадает с текстом`);
  }

  // dom-011 строит аномалию на реальных соседних регионах за декабрь.
  const regions = runSql(`
    SELECT r.region_name, ROUND(SUM(f.revenue)) AS rev
    FROM fact_sellout f
    JOIN dim_customer c ON c.customer_id = f.customer_id
    JOIN dim_region r ON r.region_id = c.region_id
    WHERE f.week_start BETWEEN '2025-12-01' AND '2025-12-31'
    GROUP BY 1 ORDER BY rev DESC LIMIT 3`);
  const quotedRegions = [['Saitama', 622299], ['Aichi', 527583], ['Miyagi', 407593]];
  regions.rows.forEach((row, i) => {
    const q = quotedRegions[i];
    if (!q) return;
    if (row[0] !== q[0]) fail('dom-011', `регион на месте ${i + 1}: в базе «${row[0]}», в тексте «${q[0]}»`);
    // Первый регион в тексте задания намеренно искажён (в этом суть задания),
    // поэтому сверяем только две строки-соседа, которые показаны как нормальные.
    else if (i > 0 && Math.abs(row[1] - q[1]) > q[1] * 0.005) {
      fail('dom-011', `${row[0]}: в базе ${row[1]}, в тексте ${q[1]}`);
    }
  });
}

// Tier 2 трека domain построен на реальных цифрах датасета: затоваривание
// канала и сезонность двух брендов. Если генератор поедет, тексты соврут молча.
{
  const near = (a, b, tol = 0.005) => Math.abs(a - b) <= Math.abs(b) * tol;

  // dom-019 и карточка dom-sellin-sellout: у одного дистрибьютора отношение
  // резко выше, у остальных — узкий коридор около единицы. Задание держится
  // именно на контрасте, а не на конкретном значении.
  const ratios = runSql(`
    WITH si AS (
      SELECT distributor_id, SUM(units) AS u FROM fact_sellin
      WHERE substr(month_start, 1, 7) IN ('2025-10', '2025-11', '2025-12') GROUP BY 1),
    so AS (
      SELECT c.served_by_distributor_id AS distributor_id, SUM(f.units) AS u
      FROM fact_sellout f JOIN dim_customer c ON c.customer_id = f.customer_id
      WHERE substr(f.week_start, 1, 7) IN ('2025-10', '2025-11', '2025-12') GROUP BY 1)
    SELECT d.customer_name, si.u AS sell_in, so.u AS sell_out, ROUND(1.0 * si.u / so.u, 2) AS ratio
    FROM si JOIN so ON so.distributor_id = si.distributor_id
    JOIN dim_customer d ON d.customer_id = si.distributor_id
    ORDER BY ratio DESC`);
  const top = ratios.rows[0];
  const rest = ratios.rows.slice(1).map((r) => r[3]);
  if (top[0] !== 'Setouchi Trading Co.' || !near(top[3], 2.44, 0.01) || !near(top[1], 28203) || !near(top[2], 11574)) {
    fail('dom-019', `лидер по затовариванию разошёлся с текстом: в базе ${top.join(' / ')}, в тексте Volga-Trade / 28203 / 11574 / 2.44`);
  } else if (Math.max(...rest) > 1.06 || Math.min(...rest) < 1.03) {
    fail('dom-019', `остальные дистрибьюторы вышли из коридора 1.03–1.06 (${Math.min(...rest)}–${Math.max(...rest)}) — контраст в задании пропал`);
  } else {
    console.log(`  ok   dom-019: Volga-Trade ${top[3]} против коридора ${Math.min(...rest)}–${Math.max(...rest)} у остальных одиннадцати`);
  }

  // dom-021 держится на том, что поток вернулся к норме, а остатки — нет.
  const stock = runSql(`
    SELECT month_start, SUM(units_on_hand) AS on_hand FROM fact_stock
    WHERE distributor_id = 1 AND month_start IN ('2025-08-01', '2025-12-01', '2026-01-01', '2026-04-01')
    GROUP BY 1 ORDER BY 1`);
  const byMonth = Object.fromEntries(stock.rows);
  const quotedStock = { '2025-08-01': 3949, '2025-12-01': 20846, '2026-01-01': 21120, '2026-04-01': 21757 };
  for (const [m, q] of Object.entries(quotedStock)) {
    if (!near(byMonth[m], q)) fail('dom-021', `остатки на ${m}: в базе ${byMonth[m]}, в тексте ${q}`);
  }
  if (byMonth['2026-04-01'] < byMonth['2025-12-01']) {
    fail('dom-021', 'излишек на складе всё-таки рассосался — задание учит выводу, которого в данных больше нет');
  } else {
    console.log(`  ok   dom-021: остатки ${byMonth['2025-08-01']} → ${byMonth['2025-12-01']} → ${byMonth['2026-04-01']} (излишек не ушёл)`);
  }

  // dom-025 и карточка dom-seasonality: три базы сравнения дают три ответа.
  const vitamins = runSql(`
    SELECT substr(f.week_start, 1, 7) AS m, SUM(f.units) AS units
    FROM fact_sellout f JOIN dim_product p ON p.product_id = f.product_id
    WHERE p.brand = 'Vitanor' AND substr(f.week_start, 6, 2) IN ('08', '09')
      AND substr(f.week_start, 1, 4) IN ('2024', '2025')
    GROUP BY 1 ORDER BY 1`);
  const v = Object.fromEntries(vitamins.rows);
  const quotedV = { '2024-08': 481, '2024-09': 862, '2025-08': 282, '2025-09': 1174 };
  for (const [m, q] of Object.entries(quotedV)) {
    if (v[m] !== q) fail('dom-025', `Vitanor ${m}: в базе ${v[m]}, в тексте ${q}`);
  }
  const vYears = runSql(`
    SELECT substr(f.week_start, 1, 4) AS y, SUM(f.units) AS units
    FROM fact_sellout f JOIN dim_product p ON p.product_id = f.product_id
    WHERE p.brand = 'Vitanor' AND f.week_start BETWEEN '2024-01-01' AND '2025-12-31'
    GROUP BY 1 ORDER BY 1`);
  const quotedYears = [['2024', 9126], ['2025', 9419]];
  vYears.rows.forEach((row, i) => {
    if (row[0] !== quotedYears[i][0] || row[1] !== quotedYears[i][1]) {
      fail('dom-025', `Vitanor за ${row[0]}: в базе ${row[1]}, в тексте ${quotedYears[i][1]}`);
    }
  });
  if (!failed) {
    console.log(`  ok   dom-025: Vitanor +316% за месяц / +36% год к году / +3.2% за год — все три базы совпали`);
  }

  // dom-027 сравнивает воду и витамины в августе — задание живо, только пока
  // сезоны действительно расходятся: вода падает, витамины растут.
  const water = runSql(`
    SELECT substr(f.week_start, 1, 7) AS m, SUM(f.units) AS units
    FROM fact_sellout f JOIN dim_product p ON p.product_id = f.product_id
    WHERE p.brand = 'Aqualis' AND substr(f.week_start, 1, 7) IN ('2025-07', '2025-08')
    GROUP BY 1 ORDER BY 1`);
  const w = Object.fromEntries(water.rows);
  if (w['2025-07'] !== 15792 || w['2025-08'] !== 11711) {
    fail('dom-027', `Aqualis июль/август: в базе ${w['2025-07']}/${w['2025-08']}, в тексте 15792/11711`);
  } else if (!(w['2025-08'] < w['2025-07'] && v['2025-09'] > v['2025-08'])) {
    fail('dom-027', 'сезоны воды и витаминов перестали расходиться — задание потеряло смысл');
  } else {
    console.log('  ok   dom-027: в августе вода падает, витамины растут — противоположные сезоны воспроизводятся');
  }
}

// Tier 3 трека domain — «Метрики рынка». Здесь исполнимого эталона нет вообще,
// а числа стоят прямо в тексте заданий и карточек: обвал дистрибуции «Nettora»,
// две акции, доля рынка в фарме, раскатка новинки, ABC и вариация спроса.
// Проверяется не только совпадение цифр, но и условия, при которых задание
// вообще осмысленно: что численная и взвешенная дистрибуция расходятся, что
// сопоставимые точки выросли, что помесячная доля скачет сильнее годовой.
{
  const near = (a, b, tol = 0.005) => Math.abs(a - b) <= Math.max(0.05, Math.abs(b) * tol);
  const rowsBy = (res, key = 0) => Object.fromEntries(res.rows.map((r) => [r[key], r]));

  // --- dom-028, dom-030, карточка dom-fmcg-distribution: обвал дистрибуции «Nettora».
  // Взвешенная считается по обороту точки во всём дивизионе FMCG — это ACV.
  const dist = runSql(`
    WITH acv AS (
      SELECT f.customer_id AS cid, SUM(f.revenue) AS w
      FROM fact_sellout f JOIN dim_product p ON p.product_id = f.product_id
      WHERE p.division = 'FMCG' GROUP BY 1),
    tot AS (SELECT SUM(w) AS tw, COUNT(*) AS tn FROM acv),
    m AS (
      SELECT substr(f.week_start, 1, 7) AS ym, f.customer_id AS cid
      FROM fact_sellout f JOIN dim_product p ON p.product_id = f.product_id
      WHERE p.brand = 'Nettora' GROUP BY 1, 2)
    SELECT m.ym AS month,
           ROUND(100.0 * COUNT(*) / tn, 1) AS numeric_d,
           ROUND(100.0 * SUM(acv.w) / tw, 1) AS weighted_d
    FROM m JOIN acv ON acv.cid = m.cid, tot GROUP BY m.ym ORDER BY m.ym`);
  const dm = rowsBy(dist);
  const quotedDist = {
    '2024-01': [81.9, 97.3], '2025-01': [78.7, 97.2], '2025-06': [68.1, 92.1],
    '2025-08': [56.4, 78.8], '2025-12': [42.6, 63.5], '2026-06': [33.0, 47.5],
  };
  for (const [m, [nd, wd]] of Object.entries(quotedDist)) {
    if (!dm[m] || !near(dm[m][1], nd) || !near(dm[m][2], wd)) {
      fail('dom-028', `${m}: в базе ${dm[m]?.slice(1).join(' / ')}, в тексте ${nd} / ${wd}`);
    }
  }
  // Задание держится на том, что показатели расходятся и что численная поехала первой.
  if (!(dm['2025-06'][2] - dm['2025-06'][1] > dm['2024-01'][2] - dm['2024-01'][1])) {
    fail('dom-028', 'численная и взвешенная перестали расходиться — разбирать в задании нечего');
  }

  // dom-030: цена двух формулировок одной цели. Проверяем, что возврат горстки
  // крупных точек всё ещё закрывает взвешенную, а численную — нет.
  const back = runSql(`
    WITH acv AS (
      SELECT f.customer_id AS cid, SUM(f.revenue) AS w
      FROM fact_sellout f JOIN dim_product p ON p.product_id = f.product_id
      WHERE p.division = 'FMCG' GROUP BY 1),
    tot AS (SELECT SUM(w) AS tw, COUNT(*) AS tn FROM acv),
    cur AS (
      SELECT DISTINCT f.customer_id AS cid
      FROM fact_sellout f JOIN dim_product p ON p.product_id = f.product_id
      WHERE p.brand = 'Nettora' AND f.week_start >= '2026-04-01'),
    base AS (
      SELECT DISTINCT f.customer_id AS cid
      FROM fact_sellout f JOIN dim_product p ON p.product_id = f.product_id
      WHERE p.brand = 'Nettora' AND f.week_start BETWEEN '2024-04-01' AND '2024-06-30'),
    lost AS (
      SELECT a.cid, a.w FROM acv a
      WHERE a.cid IN (SELECT cid FROM base) AND a.cid NOT IN (SELECT cid FROM cur)),
    r AS (SELECT w, ROW_NUMBER() OVER (ORDER BY w DESC) AS rn, SUM(w) OVER (ORDER BY w DESC) AS cum FROM lost)
    SELECT (SELECT COUNT(*) FROM cur) AS points_now,
           (SELECT COUNT(*) FROM lost) AS points_lost,
           (SELECT tn FROM tot) AS universe,
           (SELECT ROUND(100.0 * SUM(w) / (SELECT tw FROM tot), 1) FROM acv WHERE cid IN (SELECT cid FROM cur)) AS weighted_now,
           (SELECT ROUND(100.0 * cum / (SELECT tw FROM tot), 1) FROM r WHERE rn = 5) AS weighted_plus5`);
  const [pNow, pLost, universe, wNow, wPlus5] = back.rows[0];
  if (pNow !== 33 || pLost !== 46 || universe !== 94 || !near(wNow, 47.6) || !near(wPlus5 + wNow, 80.1, 0.01)) {
    fail('dom-030', `в базе ${pNow} точек / потеряно ${pLost} / из ${universe} / взвешенная ${wNow} / +5 точек = ${(wNow + wPlus5).toFixed(1)}, в тексте 33 / 46 / 94 / 47.6 / 80.1`);
  } else {
    console.log(`\n  ok   dom-030: пять крупных точек дают взвешенную ${(wNow + wPlus5).toFixed(1)}%, численная при этом ${(100 * (pNow + 5) / universe).toFixed(1)}%`);
  }

  // --- dom-031, dom-033: три сомножителя объёма и скорость продажи.
  const velocity = runSql(`
    WITH b AS (
      SELECT p.sku_code AS sku, f.customer_id AS cid, f.week_start AS ws, SUM(f.units) AS u
      FROM fact_sellout f JOIN dim_product p ON p.product_id = f.product_id
      WHERE f.week_start >= '2025-07-01' AND f.week_start < '2026-07-01' GROUP BY 1, 2, 3),
    c AS (SELECT sku, cid, COUNT(*) AS wks, SUM(u) AS u FROM b GROUP BY 1, 2)
    SELECT sku, COUNT(*) AS points, ROUND(AVG(wks), 1) AS weeks_per_point,
           ROUND(1.0 * SUM(u) / SUM(wks), 2) AS units_per_week,
           SUM(u) AS units, ROUND(1.0 * SUM(u) / COUNT(*) / 52, 2) AS rate_of_sale
    FROM c GROUP BY sku`);
  const vm = rowsBy(velocity);
  const quotedVel = {
    'FRUV001': [46, 36.5, 13.09, 21972], 'FRUV002': [52, 33.0, 9.87, 16934],
  };
  for (const [sku, q] of Object.entries(quotedVel)) {
    const r = vm[sku];
    if (!r || r[1] !== q[0] || !near(r[2], q[1]) || !near(r[3], q[2]) || r[4] !== q[3]) {
      fail('dom-031', `${sku}: в базе ${r?.slice(1, 5).join(' / ')}, в тексте ${q.join(' / ')}`);
    }
  }
  // Задание живо, только пока у Яблока дистрибуция шире, а объём меньше.
  if (!(vm['FRUV002'][1] > vm['FRUV001'][1] && vm['FRUV002'][4] < vm['FRUV001'][4])) {
    fail('dom-031', 'Яблоко перестало быть шире по дистрибуции и меньше по объёму — парадокс задания исчез');
  }
  const quotedRos = {
    'AQUA001': [41, 13.16], 'AQUA002': [52, 10.79], 'AQUA005': [40, 8.80],
    'AQUA003': [46, 8.73], 'AQUA004': [48, 6.97], 'AQUA006': [46, 4.48],
  };
  for (const [sku, [pts, ros]] of Object.entries(quotedRos)) {
    if (vm[sku][1] !== pts || !near(vm[sku][5], ros, 0.01)) {
      fail('dom-033', `${sku}: в базе ${vm[sku][1]} точек, скорость ${vm[sku][5]}; в тексте ${pts} / ${ros}`);
    }
  }
  // Вся соль dom-033 — что у «Спорта» дистрибуция как у лидеров, а скорость худшая.
  if (vm['AQUA006'][5] !== Math.min(...Object.keys(quotedRos).map((s) => vm[s][5]))) {
    fail('dom-033', '«Спорт 0.75 л» больше не самый медленный в портфеле — задание теряет ответ');
  } else {
    console.log(`  ok   dom-033: «Спорт» ${vm['AQUA006'][1]} точек при скорости ${vm['AQUA006'][5]} против ${vm['AQUA003'][5]} у газированной 0.5 л с тем же числом точек`);
  }

  // --- dom-034, dom-061 и карточка dom-fmcg-promo: акция «Milvara», август 2025.
  // dom-061 цитирует те же три пары чисел: там они уже не предмет расчёта,
  // а плохая новость, которую надо сообщить автору акции.
  const promoWeekly = (brand, from, to) => runSql(`
    SELECT ROUND(AVG(u), 1) AS units, ROUND(AVG(r)) AS revenue, ROUND(SUM(r) / SUM(u), 2) AS price
    FROM (SELECT f.week_start AS ws, SUM(f.units) AS u, SUM(f.revenue) AS r
          FROM fact_sellout f JOIN dim_product p ON p.product_id = f.product_id
          WHERE p.brand = '${brand}' AND f.week_start BETWEEN '${from}' AND '${to}'
          GROUP BY 1)`).rows[0];
  const milkPre = promoWeekly('Milvara', '2025-07-07', '2025-07-28');
  const milkOn = promoWeekly('Milvara', '2025-08-04', '2025-08-18');
  const milkPost = promoWeekly('Milvara', '2025-08-25', '2025-09-15');
  const quotedMilk = [[1353.3, 104645, 77.33], [3327.0, 180157, 54.15], [1376.0, 106344, 77.28]];
  [milkPre, milkOn, milkPost].forEach((row, i) => {
    if (row.some((v, j) => !near(v, quotedMilk[i][j]))) {
      fail('dom-034', `период ${i + 1}: в базе ${row.join(' / ')}, в тексте ${quotedMilk[i].join(' / ')}`);
    }
  });
  // Задание объясняет разрыв штук и денег ценой, а не закупкой впрок: провала после акции быть не должно.
  if (milkPost[0] < milkPre[0] * 0.95) {
    fail('dom-034', 'после акции появился провал — объяснение задания «дело только в цене» перестало быть верным');
  } else {
    console.log(`  ok   dom-034: штуки ×${(milkOn[0] / milkPre[0]).toFixed(2)}, выручка ×${(milkOn[1] / milkPre[1]).toFixed(2)}, после акции ${(100 * milkPost[0] / milkPre[0] - 100).toFixed(1)}% к базе`);
  }

  // dom-035: акция «Krosti» только в сетях — эффект на бренде разбавлен каналами вне охвата.
  const crispChannels = runSql(`
    WITH w AS (
      SELECT f.week_start AS ws, c.customer_type AS ct, SUM(f.units) AS u
      FROM fact_sellout f
      JOIN dim_product p ON p.product_id = f.product_id
      JOIN dim_customer c ON c.customer_id = f.customer_id
      WHERE p.brand = 'Krosti' GROUP BY 1, 2)
    SELECT ct AS channel,
           ROUND(AVG(CASE WHEN ws BETWEEN '2025-07-07' AND '2025-08-04' THEN u END), 1) AS before_promo,
           ROUND(AVG(CASE WHEN ws BETWEEN '2025-08-11' AND '2025-09-08' THEN u END), 1) AS during_promo
    FROM w GROUP BY ct`);
  const cm = rowsBy(crispChannels);
  const quotedCrisp = { chain: [303, 973.8], ecom: [852.4, 897.2], traditional: [26.0, 25.4] };
  for (const [ch, q] of Object.entries(quotedCrisp)) {
    if (!cm[ch] || !near(cm[ch][1], q[0], 0.01) || !near(cm[ch][2], q[1], 0.01)) {
      fail('dom-035', `${ch}: в базе ${cm[ch]?.slice(1).join(' → ')}, в тексте ${q.join(' → ')}`);
    }
  }
  const crispBrandBefore = Object.values(cm).reduce((s, r) => s + r[1], 0);
  const crispBrandDuring = Object.values(cm).reduce((s, r) => s + r[2], 0);
  if (!near(crispBrandBefore, 1181.4, 0.01) || !near(crispBrandDuring, 1896.4, 0.01)) {
    fail('dom-035', `бренд целиком: в базе ${crispBrandBefore.toFixed(1)} → ${crispBrandDuring.toFixed(1)}, в тексте 1181.4 → 1896.4`);
  } else {
    console.log(`  ok   dom-035: в сетях +${(100 * cm.chain[2] / cm.chain[1] - 100).toFixed(0)}%, по бренду +${(100 * crispBrandDuring / crispBrandBefore - 100).toFixed(0)}% — разбавление воспроизводится`);
  }

  // --- dom-038 и карточка dom-pharma-rx: помесячная доля скачет, годовая стоит.
  const share = runSql(`
    WITH m AS (
      SELECT substr(f.week_start, 1, 7) AS ym, p.brand AS brand, SUM(f.units) AS u
      FROM fact_sellout f JOIN dim_product p ON p.product_id = f.product_id
      WHERE p.division = 'Pharma' GROUP BY 1, 2),
    b AS (
      SELECT ym, brand, u,
             SUM(u) OVER (PARTITION BY brand ORDER BY ym ROWS BETWEEN 11 PRECEDING AND CURRENT ROW) AS mat,
             COUNT(*) OVER (PARTITION BY brand ORDER BY ym ROWS BETWEEN 11 PRECEDING AND CURRENT ROW) AS n
      FROM m),
    t AS (SELECT ym, SUM(u) AS tu, SUM(mat) AS tmat FROM b GROUP BY ym)
    SELECT b.ym AS month, ROUND(100.0 * b.u / t.tu, 1) AS month_share,
           CASE WHEN b.n = 12 THEN ROUND(100.0 * b.mat / t.tmat, 1) END AS mat_share
    FROM b JOIN t ON t.ym = b.ym WHERE b.brand = 'Vitanor' ORDER BY b.ym`);
  const sm = rowsBy(share);
  const quotedShare = {
    '2024-03': [11.0, null], '2025-02': [49.5, null], '2025-08': [13.5, null], '2026-06': [24.4, 26.1],
    '2025-03': [null, 29.4], '2025-09': [null, 29.5], '2025-12': [null, 27.1],
  };
  for (const [m, [ms, mat]] of Object.entries(quotedShare)) {
    if (ms !== null && !near(sm[m][1], ms)) fail('dom-038', `${m}: помесячная доля в базе ${sm[m][1]}, в тексте ${ms}`);
    if (mat !== null && !near(sm[m][2], mat)) fail('dom-038', `${m}: доля в MAT в базе ${sm[m][2]}, в тексте ${mat}`);
  }
  const monthly = share.rows.map((r) => r[1]);
  const mats = share.rows.map((r) => r[2]).filter((v) => v !== null);
  const spread = (a) => Math.max(...a) - Math.min(...a);
  if (spread(monthly) < spread(mats) * 3) {
    fail('dom-038', `размах помесячной доли (${spread(monthly).toFixed(1)}) перестал заметно превышать размах MAT (${spread(mats).toFixed(1)}) — задание учит различию, которого в данных нет`);
  } else {
    console.log(`  ok   dom-038: помесячная доля гуляет на ${spread(monthly).toFixed(1)} пункта, в скользящем году — на ${spread(mats).toFixed(1)}`);
  }

  // dom-039: раскатка новинки встала на 19 аптеках при 37 доступных.
  const launch = runSql(`
    SELECT substr(f.week_start, 1, 7) AS month, SUM(f.units) AS units,
           COUNT(DISTINCT f.customer_id) AS pharmacies
    FROM fact_sellout f JOIN dim_product p ON p.product_id = f.product_id
    WHERE p.sku_code = 'VITA005' GROUP BY 1 ORDER BY 1`);
  const lm = rowsBy(launch);
  const quotedLaunch = {
    '2025-09': [1, 1], '2025-10': [9, 4], '2025-11': [19, 7], '2025-12': [41, 10],
    '2026-01': [135, 15], '2026-02': [91, 19], '2026-03': [104, 16],
    '2026-04': [161, 19], '2026-05': [127, 19], '2026-06': [68, 19],
  };
  for (const [m, [u, ph]] of Object.entries(quotedLaunch)) {
    if (!lm[m] || lm[m][1] !== u || lm[m][2] !== ph) {
      fail('dom-039', `${m}: в базе ${lm[m]?.slice(1).join(' / ')}, в тексте ${u} / ${ph}`);
    }
  }
  const brandPharmacies = runSql(`
    SELECT COUNT(DISTINCT f.customer_id) AS pharmacies
    FROM fact_sellout f JOIN dim_product p ON p.product_id = f.product_id
    WHERE p.brand = 'Vitanor' AND p.sku_code <> 'VITA005'`).rows[0][0];
  if (brandPharmacies !== 36) {
    fail('dom-039', `остальные препараты «Vitanor» продаются в ${brandPharmacies} аптеках, в тексте 36`);
  } else if (!(lm['2026-06'][2] < brandPharmacies / 1.5)) {
    fail('dom-039', 'новинка доехала почти до всех аптек бренда — вывод «раскатка встала на полпути» пропал');
  } else {
    console.log(`  ok   dom-039: новинка в ${lm['2026-06'][2]} аптеках из ${brandPharmacies}, число не двигается с февраля`);
  }

  // --- dom-043, dom-044 и карточка dom-decomposition: разложение падения «Nettora».
  // На эти же числа опираются конфликтные задания dom-063, dom-064 и dom-065:
  // средняя выбывшей точки против оставшейся (24 738 / 29 810) и сопоставимый
  // рост 9.7% там не пересчитываются, а цитируются как результат разбора.
  const q2 = runSql(`
    WITH b AS (
      SELECT substr(f.week_start, 1, 4) AS y, f.customer_id AS cid, SUM(f.revenue) AS r, SUM(f.units) AS u
      FROM fact_sellout f JOIN dim_product p ON p.product_id = f.product_id
      WHERE p.brand = 'Nettora' AND substr(f.week_start, 6, 2) IN ('04', '05', '06') GROUP BY 1, 2)
    SELECT y AS year, COUNT(*) AS points, ROUND(SUM(r)) AS revenue,
           ROUND(SUM(r) / COUNT(*)) AS revenue_per_point, ROUND(SUM(r) / SUM(u), 2) AS price
    FROM b WHERE y IN ('2024', '2026') GROUP BY y ORDER BY y`);
  const qm = rowsBy(q2);
  const quotedQ2 = { '2024': [79, 2121702, 26857, 199.43], '2026': [33, 1079055, 32699, 194.42] };
  for (const [y, q] of Object.entries(quotedQ2)) {
    const r = qm[y];
    if (!r || r[1] !== q[0] || !near(r[2], q[1]) || !near(r[3], q[2]) || !near(r[4], q[3])) {
      fail('dom-043', `${y}: в базе ${r?.slice(1).join(' / ')}, в тексте ${q.join(' / ')}`);
    }
  }
  // Смысл задания — в том, что множители разошлись: точек меньше, а выручка на точку больше.
  if (!(qm['2026'][1] < qm['2024'][1] && qm['2026'][3] > qm['2024'][3])) {
    fail('dom-043', 'множители перестали расходиться — задание учит выводу, которого в данных больше нет');
  }

  const lfl = runSql(`
    WITH b AS (
      SELECT substr(f.week_start, 1, 4) AS y, f.customer_id AS cid, SUM(f.revenue) AS r
      FROM fact_sellout f JOIN dim_product p ON p.product_id = f.product_id
      WHERE p.brand = 'Nettora' AND substr(f.week_start, 6, 2) IN ('04', '05', '06') GROUP BY 1, 2),
    a AS (SELECT cid, r FROM b WHERE y = '2024'),
    c AS (SELECT cid, r FROM b WHERE y = '2026')
    SELECT (SELECT COUNT(*) FROM a JOIN c ON c.cid = a.cid) AS same_points,
           (SELECT ROUND(SUM(a.r)) FROM a JOIN c ON c.cid = a.cid) AS revenue_2024,
           (SELECT ROUND(SUM(c.r)) FROM a JOIN c ON c.cid = a.cid) AS revenue_2026,
           (SELECT ROUND(AVG(r)) FROM a WHERE cid IN (SELECT cid FROM c)) AS kept_avg,
           (SELECT ROUND(AVG(r)) FROM a WHERE cid NOT IN (SELECT cid FROM c)) AS lost_avg`);
  const [samePts, lfl24, lfl26, keptAvg, lostAvg] = lfl.rows[0];
  const quotedLfl = [33, 983740, 1079055, 29810, 24738];
  if ([samePts, lfl24, lfl26, keptAvg, lostAvg].some((v, i) => !near(v, quotedLfl[i]))) {
    fail('dom-044', `в базе ${[samePts, lfl24, lfl26, keptAvg, lostAvg].join(' / ')}, в тексте ${quotedLfl.join(' / ')}`);
  } else if (!(lostAvg < keptAvg && lfl26 > lfl24)) {
    fail('dom-044', 'выбывшие точки перестали быть мельче оставшихся или сопоставимый рост исчез — эффект состава разбирать не на чем');
  } else {
    console.log(`  ok   dom-044: сопоставимые точки +${(100 * lfl26 / lfl24 - 100).toFixed(1)}%, эффект состава +${(100 * keptAvg / qm['2024'][3] - 100).toFixed(1)}% — вместе дают наблюдаемые +${(100 * qm['2026'][3] / qm['2024'][3] - 100).toFixed(0)}%`);
  }

  // --- dom-062: дашборд BI и разбор считают активные точки за разные окна.
  // Всё задание держится на том, что разрыв между окнами большой и виден:
  // если скользящий год сойдётся с кварталом, спор о определении в сценарии
  // станет спором ни о чём.
  const activePoints = runSql(`
    SELECT
      (SELECT COUNT(DISTINCT f.customer_id) FROM fact_sellout f JOIN dim_product p ON p.product_id = f.product_id
        WHERE p.brand = 'Nettora' AND f.week_start >= '2025-07-01' AND f.week_start < '2026-07-01') AS rolling_year,
      (SELECT COUNT(DISTINCT f.customer_id) FROM fact_sellout f JOIN dim_product p ON p.product_id = f.product_id
        WHERE p.brand = 'Nettora' AND f.week_start >= '2026-04-01' AND f.week_start < '2026-07-01') AS quarter`);
  const [rollingYear, quarterPoints] = activePoints.rows[0];
  if (rollingYear !== 60 || quarterPoints !== 33) {
    fail('dom-062', `в базе ${rollingYear} точек за скользящий год и ${quarterPoints} за квартал, в тексте 60 и 33`);
  } else {
    console.log(`  ok   dom-062: 60 активных точек за скользящий год против 33 за квартал — расхождение определений воспроизводится`);
  }

  // --- dom-066: таблица по каналам, из которой выпал e-commerce.
  // Задание учит тому, что ошибка меняет не вывод, а приоритет, — значит,
  // проверять надо две вещи: доли каналов и то, что без e-commerce сети
  // выглядят главным каналом (86% против настоящих 17%).
  const channels = runSql(`
    WITH c AS (
      SELECT cu.channel AS ch, SUM(f.revenue) AS r
      FROM fact_sellout f
      JOIN dim_product p ON p.product_id = f.product_id
      JOIN dim_customer cu ON cu.customer_id = f.customer_id
      WHERE p.brand = 'Nettora' AND f.week_start >= '2026-04-01' AND f.week_start < '2026-07-01'
      GROUP BY 1)
    SELECT ch, ROUND(r / 1000) AS thousands, ROUND(100.0 * r / (SELECT SUM(r) FROM c), 1) AS share,
           ROUND(100.0 * r / (SELECT SUM(r) FROM c WHERE ch <> 'ecom'), 1) AS share_without_ecom
    FROM c ORDER BY 2 DESC`);
  const chm = rowsBy(channels);
  // Доли в тексте округлены до целых процентов и подобраны так, чтобы давать
  // в сумме сто, — поэтому сверяются с допуском в пол-пункта, а не побитово.
  const quotedChannels = { ecom: [869, 80], modern_trade: [180, 17], traditional_trade: [30, 3] };
  for (const [ch, [th, share]] of Object.entries(quotedChannels)) {
    const row = chm[ch];
    if (!row || Math.abs(row[1] - th) > 1 || Math.abs(row[2] - share) > 0.6) {
      fail('dom-066', `${ch}: в базе ${row?.slice(1).join(' / ')}, в тексте ${th} тыс. / ${share}%`);
    }
  }
  if (Math.abs(chm['modern_trade'][3] - 86) > 0.6 || Math.abs(chm['traditional_trade'][3] - 14) > 0.6) {
    fail('dom-066', `без e-commerce в базе ${chm['modern_trade'][3]} / ${chm['traditional_trade'][3]}, в тексте 86 / 14`);
  } else if (chm['ecom'][2] < chm['modern_trade'][2]) {
    fail('dom-066', 'e-commerce перестал быть крупнейшим каналом бренда — потерянная строка больше не меняет приоритет');
  } else {
    console.log(`  ok   dom-066: e-commerce ${chm['ecom'][2]}% выручки бренда, но без него сети выглядят на ${chm['modern_trade'][3]}%`);
  }

  // --- dom-046, dom-047 и карточка dom-abc-xyz: ABC на ровном ассортименте и вариация спроса.
  const abc = runSql(`
    WITH m AS (
      SELECT p.sku_code AS sku, substr(f.week_start, 1, 7) AS ym, SUM(f.revenue) AS r
      FROM fact_sellout f JOIN dim_product p ON p.product_id = f.product_id
      WHERE p.division = 'FMCG' AND f.week_start >= '2025-07-01' AND f.week_start < '2026-07-01'
      GROUP BY 1, 2),
    a AS (SELECT sku, SUM(r) AS total, AVG(r) AS mu, SQRT(AVG(r * r) - AVG(r) * AVG(r)) AS sd FROM m GROUP BY 1)
    SELECT sku, ROW_NUMBER() OVER (ORDER BY total DESC) AS rank,
           ROUND(100.0 * total / (SELECT SUM(total) FROM a), 2) AS share,
           ROUND(100.0 * SUM(total) OVER (ORDER BY total DESC) / (SELECT SUM(total) FROM a), 1) AS cumulative,
           ROUND(100.0 * sd / mu, 1) AS cv
    FROM a ORDER BY rank`);
  const byRank = Object.fromEntries(abc.rows.map((r) => [r[1], r]));
  const bySku = rowsBy(abc);
  if (abc.rows.length !== 29) fail('dom-046', `в дивизионе FMCG ${abc.rows.length} SKU, в тексте 29`);
  const quotedAbc = { 1: 8.5, 6: 36.3, 10: 52.4, 15: 68.2, 19: 79.5, 20: 82.2 };
  for (const [rank, cum] of Object.entries(quotedAbc)) {
    if (!near(byRank[rank][3], cum, 0.01)) {
      fail('dom-046', `накопленная доля на месте ${rank}: в базе ${byRank[rank][3]}, в тексте ${cum}`);
    }
  }
  // Вся суть dom-046 — что правило 20/80 не выполняется. Если ассортимент станет
  // концентрированным, верным окажется противоположный вариант ответа.
  const top20pct = byRank[Math.round(abc.rows.length * 0.2)][3];
  if (top20pct > 60) {
    fail('dom-046', `верхние 20% SKU дают ${top20pct}% выручки — правило 20/80 заработало, и задание учит обратному`);
  } else {
    console.log(`  ok   dom-046: верхние 20% SKU дают ${top20pct}%, до 80% выручки нужно ${abc.rows.findIndex((r) => r[3] >= 80) + 1} SKU из ${abc.rows.length}`);
  }
  const quotedCv = { 'AQUA005': 28.5, 'KROS002': 35.1, 'MILV005': 16.9 };
  for (const [sku, cv] of Object.entries(quotedCv)) {
    if (!near(bySku[sku][4], cv, 0.02)) fail('dom-047', `${sku}: коэффициент вариации в базе ${bySku[sku][4]}, в тексте ${cv}`);
  }

  // dom-047 цитирует два месячных ряда целиком: сезон воды и всплеск от акции.
  const series = runSql(`
    SELECT p.sku_code AS sku, substr(f.week_start, 1, 7) AS month, ROUND(SUM(f.revenue) / 1000) AS thousands
    FROM fact_sellout f JOIN dim_product p ON p.product_id = f.product_id
    WHERE p.sku_code IN ('AQUA005', 'KROS002')
      AND f.week_start >= '2025-07-01' AND f.week_start < '2026-07-01'
    GROUP BY 1, 2 ORDER BY 1, 2`);
  const quotedSeries = {
    'AQUA005': [277, 231, 253, 157, 123, 168, 165, 131, 156, 154, 182, 285],
    'KROS002': [89, 113, 131, 92, 85, 112, 94, 90, 114, 85, 88, 230],
  };
  for (const [sku, values] of Object.entries(quotedSeries)) {
    const got = series.rows.filter((r) => r[0] === sku).map((r) => r[2]);
    if (got.length !== 12 || got.some((v, i) => Math.abs(v - values[i]) > 1)) {
      fail('dom-047', `${sku}: ряд в базе ${got.join(' ')}, в тексте ${values.join(' ')}`);
    }
  }
  // Задание держится на том, что всплеск снека приходится на собственную акцию.
  const promoJune = runSql(`
    SELECT COUNT(*) AS promos FROM dim_promo
    WHERE brand = 'Krosti' AND start_date <= '2026-06-30' AND end_date >= '2026-06-01'`).rows[0][0];
  if (!promoJune) {
    fail('dom-047', 'июньского всплеска «Krosti» больше нечем объяснить — акции в dim_promo на этот месяц нет');
  } else {
    console.log(`  ok   dom-047: вода даёт сезонную волну, снек — один всплеск в месяц собственной акции`);
  }
}

// --- model-core: числа, которыми описана модель.
//
// У трека model нет исполнителя: DAX в браузере выполнить нечем, и мера,
// показанная человеку, остаётся текстом. Поэтому проверяется не она, а то,
// на чём она стоит: гранулярность таблиц, кардинальность ключей и результат
// соединения. Каждое такое утверждение выражается запросом к той же базе,
// на которой считают sql и python, — и если генератор датасета изменится,
// разбор в model упадёт здесь, а не останется тихо неверным.
//
// Эквивалентность «мера в задании = запрос здесь» проверяется человеком
// один раз при написании задания; гейт после этого держит числа. Это тот же
// уровень гарантий, что у domain, и он честно ограничен: подмену смысла
// в прозе не ловит ни то, ни другое.

// mdl-004: гранулярность fact_sellout названа как «неделя × точка × SKU».
// Доказательство — совпадение числа строк с числом различных сочетаний;
// на нём же держится верный вариант и разбор всего задания.
{
  const r = runSql(`
    SELECT (SELECT COUNT(*) FROM fact_sellout) AS rows,
           (SELECT COUNT(*) FROM (SELECT DISTINCT week_start, customer_id, product_id FROM fact_sellout)) AS combos`);
  const [rows, combos] = r.rows[0];
  if (rows !== 118449 || combos !== rows) {
    fail('mdl-004', `в задании 118 449 строк и столько же сочетаний, в базе ${rows} и ${combos}`);
  } else console.log(`  ok   mdl-004: гранулярность fact_sellout — ${rows} строк = ${combos} сочетаний`);
}

// mdl-005 и mdl-006: гранулярности fact_target и fact_sellin. Задания строятся
// на том, что товара в плане нет вовсе, а у отгрузок нет ни недели, ни точки.
{
  const r = runSql(`
    SELECT (SELECT COUNT(*) FROM fact_target) AS t_rows,
           (SELECT COUNT(*) FROM (SELECT DISTINCT month_start, rep_id, division FROM fact_target)) AS t_combos,
           (SELECT COUNT(*) FROM fact_sellin) AS s_rows,
           (SELECT COUNT(*) FROM (SELECT DISTINCT month_start, distributor_id, product_id FROM fact_sellin)) AS s_combos`);
  const [tRows, tCombos, sRows, sCombos] = r.rows[0];
  const cols = new Set(db.exec('PRAGMA table_info(fact_target)')[0].values.map((c) => c[1]));
  if (tRows !== 750 || tCombos !== tRows) {
    fail('mdl-005', `в задании 750 строк плана на уникальном ключе, в базе ${tRows} и ${tCombos}`);
  } else if (cols.has('product_id')) {
    fail('mdl-005', 'в fact_target появился product_id — задание утверждает, что товара в плане нет вовсе');
  } else console.log(`  ok   mdl-005: план — ${tRows} строк, товара в нём по-прежнему нет`);
  if (sRows !== 15362 || sCombos !== sRows) {
    fail('mdl-006', `в задании 15 362 отгрузки на уникальном ключе, в базе ${sRows} и ${sCombos}`);
  } else console.log(`  ok   mdl-006: отгрузки — ${sRows} строк, гранулярность «месяц × дистрибьютор × SKU»`);
}

// mdl-007, mdl-008, mdl-011: размеры справочников и уникальность ключей.
// На них держатся и «47 названий против 118 449 повторов», и вывод о том,
// что связь по бренду — многие-ко-многим.
{
  const r = runSql(`
    SELECT (SELECT COUNT(*) FROM dim_product) AS products,
           (SELECT COUNT(DISTINCT brand) FROM dim_product) AS prod_brands,
           (SELECT COUNT(*) FROM dim_customer) AS customers,
           (SELECT COUNT(DISTINCT category) FROM dim_product) AS cats,
           (SELECT COUNT(*) FROM dim_promo) AS promos,
           (SELECT COUNT(DISTINCT brand) FROM dim_promo) AS promo_brands,
           (SELECT COUNT(*) FROM dim_product WHERE brand = 'Nettora') AS nettora_products,
           (SELECT COUNT(*) FROM dim_promo WHERE brand = 'Nettora') AS nettora_promos`);
  const [products, prodBrands, customers, cats, promos, promoBrands, cProd, cPromo] = r.rows[0];
  const quoted = { products: 47, prodBrands: 9, customers: 144, cats: 5, promos: 89, promoBrands: 9, cProd: 5, cPromo: 10 };
  const actual = { products, prodBrands, customers, cats, promos, promoBrands, cProd, cPromo };
  const bad = Object.keys(quoted).filter((k) => quoted[k] !== actual[k]);
  if (bad.length) {
    fail('mdl-007/008/011', `цифры справочников разошлись: ${bad.map((k) => `${k} ${quoted[k]}→${actual[k]}`).join(', ')}`);
  } else console.log(`  ok   mdl-007/008/011: справочники ${products}/${customers}/${promos}, «Nettora» — ${cProd} товаров и ${cPromo} акций`);
  // Многие-ко-многим требует неуникальности С ОБЕИХ сторон: станет ключ
  // уникальным хоть где-то — и mdl-011 будет учить несуществующему случаю.
  if (prodBrands >= products || promoBrands >= promos) {
    fail('mdl-011', 'brand стал уникален в одном из справочников — связь больше не многие-ко-многим');
  }
}

// mdl-013: главное число трека. Соединение по бренду вместо promo_id раздувает
// и строки, и выручку примерно вдесятеро — на этом держатся и вопрос, и разбор,
// и подсказка «сравните с полной выручкой таблицы».
{
  const r = runSql(`
    SELECT (SELECT ROUND(SUM(revenue)) FROM fact_sellout) AS total,
           (SELECT COUNT(*) FROM fact_sellout) AS rows_ok,
           (SELECT ROUND(SUM(f.revenue)) FROM fact_sellout f
              JOIN dim_product p ON p.product_id = f.product_id
              JOIN dim_promo m ON m.brand = p.brand) AS inflated,
           (SELECT COUNT(*) FROM fact_sellout f
              JOIN dim_product p ON p.product_id = f.product_id
              JOIN dim_promo m ON m.brand = p.brand) AS rows_inflated,
           (SELECT MIN(c) FROM (SELECT COUNT(*) c FROM dim_promo GROUP BY brand)) AS min_promos,
           (SELECT MAX(c) FROM (SELECT COUNT(*) c FROM dim_promo GROUP BY brand)) AS max_promos`);
  const [total, rowsOk, inflated, rowsInflated, minPromos, maxPromos] = r.rows[0];
  if (total !== 126911191 || inflated !== 1262668596 || rowsOk !== 118449 || rowsInflated !== 1173847) {
    fail('mdl-013', `цифры задания разошлись с базой: выручка ${total} (в тексте 126 911 191), раздутая ${inflated} (в тексте 1 262 668 596), строк ${rowsOk} → ${rowsInflated} (в тексте 118 449 → 1 173 847)`);
  } else if (minPromos !== 9 || maxPromos !== 11) {
    fail('mdl-013', `в задании «акций на бренд 9–11», в базе ${minPromos}–${maxPromos}`);
  } else {
    // Разбор учит признаку «превысило полный итог — значит посчитано многократно».
    // Если раздутая сумма вдруг перестанет превышать полную, признак исчезнет.
    if (inflated <= total) fail('mdl-013', 'раздутая выручка перестала превышать полную — признак из разбора не работает');
    console.log(`  ok   mdl-013: соединение по бренду ${rowsOk} → ${rowsInflated} строк, выручка ${total} → ${inflated} (×${(inflated / total).toFixed(1)})`);
  }
}

// --- model-core, tier 2: мера/колонка, фильтр-контекст, контекст строки,
// аддитивность, таблица дат. Тот же приём, что и на tier 1 mdl-013: числа
// в задании закрепляются запросом к той же базе.

// mdl-016, mdl-020, mdl-021: доля Nettora в выручке — 12.7% по всей базе,
// 19.1% по Токио. На них стоит и mdl-016 (мера vs колонка), и разбивка
// по регионам в mdl-021, где сумма регионов обязана сойтись с общим итогом.
{
  const r = runSql(`
    SELECT ROUND(SUM(f.revenue)) AS total,
           ROUND(SUM(CASE WHEN p.brand = 'Nettora' THEN f.revenue ELSE 0 END)) AS nettora,
           (SELECT ROUND(SUM(f2.revenue)) FROM fact_sellout f2
              JOIN dim_customer c2 ON c2.customer_id = f2.customer_id
              JOIN dim_region r2 ON r2.region_id = c2.region_id WHERE r2.region_name = 'Tokyo') AS tokyo_total,
           (SELECT ROUND(SUM(f2.revenue)) FROM fact_sellout f2
              JOIN dim_product p2 ON p2.product_id = f2.product_id
              JOIN dim_customer c2 ON c2.customer_id = f2.customer_id
              JOIN dim_region r2 ON r2.region_id = c2.region_id
              WHERE r2.region_name = 'Tokyo' AND p2.brand = 'Nettora') AS tokyo_nettora
    FROM fact_sellout f JOIN dim_product p ON p.product_id = f.product_id`);
  const [total, nettora, tokyoTotal, tokyoNettora] = r.rows[0];
  const share = Math.round((nettora / total) * 1000) / 10;
  const tokyoShare = Math.round((tokyoNettora / tokyoTotal) * 1000) / 10;
  if (nettora !== 16165815 || share !== 12.7) fail('mdl-016/020', `доля Nettora в тексте 12.7% (16 165 815 ¥), в базе ${share}% (${nettora} ¥)`);
  if (tokyoNettora !== 1691942 || tokyoTotal !== 8876489 || tokyoShare !== 19.1) {
    fail('mdl-016/020', `доля по Токио в тексте 19.1% (1 691 942 из 8 876 489), в базе ${tokyoShare}% (${tokyoNettora} из ${tokyoTotal})`);
  } else console.log(`  ok   mdl-016/020: доля Nettora ${share}% всего, ${tokyoShare}% по Токио`);

  const byRegion = runSql(`
    SELECT ROUND(SUM(f.revenue)) FROM fact_sellout f
      JOIN dim_product p ON p.product_id = f.product_id WHERE p.brand = 'Nettora'`);
  if (byRegion.rows[0][0] !== nettora) fail('mdl-021', 'сумма выручки Nettora разошлась сама с собой между запросами');
  else console.log('  ok   mdl-021: сумма по регионам сходится с общим итогом Nettora');
}

// mdl-019: конкретная ячейка матрицы — Токио × 2025 × Nettora против Токио
// без среза по бренду. На двух этих числах держится весь разбор фильтр-контекста.
{
  const r = runSql(`
    SELECT
      (SELECT ROUND(SUM(f.revenue)) FROM fact_sellout f
         JOIN dim_product p ON p.product_id = f.product_id
         JOIN dim_customer c ON c.customer_id = f.customer_id
         JOIN dim_region rg ON rg.region_id = c.region_id
         WHERE rg.region_name = 'Tokyo' AND f.week_start LIKE '2025%' AND p.brand = 'Nettora') AS with_brand,
      (SELECT ROUND(SUM(f.revenue)) FROM fact_sellout f
         JOIN dim_customer c ON c.customer_id = f.customer_id
         JOIN dim_region rg ON rg.region_id = c.region_id
         WHERE rg.region_name = 'Tokyo' AND f.week_start LIKE '2025%') AS all_brands`);
  const [withBrand, allBrands] = r.rows[0];
  if (withBrand !== 819771 || allBrands !== 3718723) {
    fail('mdl-019', `в задании 819 771 ¥ со срезом и 3 718 723 ¥ без него, в базе ${withBrand} и ${allBrands}`);
  } else console.log(`  ok   mdl-019: Токио×2025×Nettora ${withBrand} ¥, без среза по бренду ${allBrands} ¥`);
}

// mdl-023: три первые строки fact_sellout — на их revenue/units держится
// разбор про SUM внутри и вне контекста строки.
{
  const r = runSql(`SELECT sellout_id, revenue, units FROM fact_sellout WHERE sellout_id IN (1, 2, 3) ORDER BY sellout_id`);
  const quoted = [[1, 398.31, 2], [2, 399.28, 2], [3, 601.4, 3]];
  const same = r.rows.length === 3 && quoted.every((q, i) => q.every((v, j) => r.rows[i][j] === v));
  if (!same) fail('mdl-023', `первые три строки fact_sellout разошлись с текстом: в базе ${JSON.stringify(r.rows)}`);
  else console.log('  ok   mdl-023: первые три строки fact_sellout совпадают с текстом задания');
}

// mdl-026: остаток одного дистрибьютора (все товары) на конец Q4 2025 —
// на этих трёх числах и их арифметической сумме держится разбор.
{
  const r = runSql(`
    SELECT month_start, SUM(units_on_hand) FROM fact_stock
    WHERE distributor_id = (SELECT customer_id FROM dim_customer WHERE customer_type = 'distributor' LIMIT 1)
      AND month_start IN ('2025-10-01', '2025-11-01', '2025-12-01')
    GROUP BY month_start ORDER BY month_start`);
  const byMonth = Object.fromEntries(r.rows);
  const [oct, nov, dec] = ['2025-10-01', '2025-11-01', '2025-12-01'].map((m) => byMonth[m]);
  const sum = oct + nov + dec;
  if (oct !== 10325 || nov !== 15108 || dec !== 20846 || sum !== 46279) {
    fail('mdl-026', `в задании 10 325 / 15 108 / 20 846 = 46 279, в базе ${oct} / ${nov} / ${dec} = ${sum}`);
  } else console.log(`  ok   mdl-026: остаток дистрибьютора Q4 2025 — ${oct} / ${nov} / ${dec}, сумма ${sum}`);
}

// mdl-027: годовой остаток всех дистрибьюторов — то же расхождение, что уже
// поймано в датасете (см. verify-dataset.mjs), но здесь оно часть разбора,
// а не структурная проверка, и его число тоже обязано остаться неизменным.
{
  const r = runSql(`
    SELECT
      (SELECT SUM(units_on_hand) FROM fact_stock WHERE month_start LIKE '2025%') AS year_sum,
      (SELECT SUM(units_on_hand) FROM fact_stock WHERE month_start = '2025-12-01') AS december`);
  const [yearSum, december] = r.rows[0];
  if (yearSum !== 370142 || december !== 52350) {
    fail('mdl-027', `в задании 370 142 за год и 52 350 на декабрь, в базе ${yearSum} и ${december}`);
  } else console.log(`  ok   mdl-027: годовой остаток ${yearSum} против декабрьского ${december} (×${(yearSum / december).toFixed(1)})`);
}

// mdl-029, mdl-030: строка dim_date за 2025-03-03 — week_start совпадает
// с самой датой, month_start уходит на 1 марта, quarter=1. И следствие —
// выручка/отгрузки по кварталу 1 через разные колонки dim_date.
{
  const r = runSql(`SELECT date_id, week_start, month_start, quarter FROM dim_date WHERE date_id = '2025-03-03'`);
  const [dateId, weekStart, monthStart, quarter] = r.rows[0] ?? [];
  if (weekStart !== '2025-03-03' || monthStart !== '2025-03-01' || quarter !== 1) {
    fail('mdl-029', `в задании week_start=2025-03-03, month_start=2025-03-01, quarter=1; в базе ${weekStart}, ${monthStart}, ${quarter}`);
  } else console.log(`  ok   mdl-029: dim_date 2025-03-03 — неделя ${weekStart}, месяц ${monthStart}, квартал ${quarter}`);

  const sellinOnThatDate = runSql(`SELECT COUNT(*) FROM fact_sellin WHERE month_start = '2025-03-03'`);
  if (sellinOnThatDate.rows[0][0] !== 0) fail('mdl-029', 'в fact_sellin неожиданно появилась строка с датой 2025-03-03');

  const q1 = runSql(`
    SELECT
      (SELECT ROUND(SUM(f.revenue)) FROM fact_sellout f
         WHERE f.week_start IN (SELECT week_start FROM dim_date WHERE year = 2025 AND quarter = 1)) AS sellout_q1,
      (SELECT ROUND(SUM(f.net_amount)) FROM fact_sellin f
         WHERE f.month_start IN (SELECT DISTINCT month_start FROM dim_date WHERE year = 2025 AND quarter = 1)) AS sellin_q1`);
  const [selloutQ1, sellinQ1] = q1.rows[0];
  if (selloutQ1 !== 13512252 || sellinQ1 !== 9186879) {
    fail('mdl-030', `в задании продажи Q1 13 512 252 ¥, отгрузки 9 186 879 ¥; в базе ${selloutQ1} и ${sellinQ1}`);
  } else console.log(`  ok   mdl-030: Q1 2025 через общий календарь — продажи ${selloutQ1} ¥, отгрузки ${sellinQ1} ¥`);
}

// --- model-core, tier 3-4: роль календаря, мост, CALCULATE, time intelligence,
// слой подготовки, версионирование, размер модели. Тот же приём.

// mdl-031, mdl-054: две даты в fact_sellin расходятся по месяцу ровно
// у 1979 строк, и март 2025 по заказу и по отгрузке даёт разные суммы.
// Это и повод для роли календаря, и аргумент выбора колонки разбиения.
{
  const r = runSql(`
    SELECT
      (SELECT COUNT(*) FROM fact_sellin WHERE substr(ship_date,1,7) <> substr(order_date,1,7)) AS crossing,
      (SELECT COUNT(*) FROM fact_sellin) AS total,
      (SELECT ROUND(SUM(net_amount)) FROM fact_sellin WHERE substr(order_date,1,7) = '2025-03') AS by_order,
      (SELECT ROUND(SUM(net_amount)) FROM fact_sellin WHERE substr(ship_date,1,7) = '2025-03') AS by_ship,
      (SELECT ROUND(SUM(net_amount)) FROM fact_sellin WHERE substr(order_date,1,4) = '2025') AS year_order,
      (SELECT ROUND(SUM(net_amount)) FROM fact_sellin WHERE substr(ship_date,1,4) = '2025') AS year_ship`);
  const [crossing, total, byOrder, byShip, yearOrder, yearShip] = r.rows[0];
  if (crossing !== 1979 || total !== 15362 || byOrder !== 3303414 || byShip !== 3570458) {
    fail('mdl-031', `в задании 1979 из 15 362 и март 3 303 414 / 3 570 458; в базе ${crossing} из ${total} и ${byOrder} / ${byShip}`);
  } else console.log(`  ok   mdl-031: март по заказу ${byOrder} ¥, по отгрузке ${byShip} ¥ (${crossing} строк через границу)`);
  if (yearOrder !== 39104808 || yearShip !== 39023501) {
    fail('mdl-031', `в разборе год 39 104 808 / 39 023 501, в базе ${yearOrder} / ${yearShip}`);
  }
  // Разбор утверждает, что на годовом горизонте разница почти исчезает,
  // а на месячном заметна. Если это перестанет быть так — вывод сломается.
  const monthGap = Math.abs(byShip - byOrder) / byOrder;
  const yearGap = Math.abs(yearShip - yearOrder) / yearOrder;
  if (!(monthGap > yearGap * 3)) fail('mdl-031', 'разница по месяцу перестала заметно превышать годовую — вывод разбора не работает');
}

// mdl-034, mdl-035: размер моста «товар × акция». 465 пар — сумма произведений
// внутри каждого бренда, у «Nettora» это 5 × 10 = 50.
{
  const r = runSql(`
    SELECT
      (SELECT COUNT(*) FROM dim_product p JOIN dim_promo m ON m.brand = p.brand) AS bridge,
      (SELECT COUNT(*) FROM dim_product p JOIN dim_promo m ON m.brand = p.brand WHERE p.brand = 'Nettora') AS nettora_pairs,
      (SELECT MIN(c) FROM (SELECT COUNT(*) c FROM dim_product GROUP BY brand)) AS min_products,
      (SELECT MAX(c) FROM (SELECT COUNT(*) c FROM dim_product GROUP BY brand)) AS max_products`);
  const [bridge, nettoraPairs, minProducts, maxProducts] = r.rows[0];
  if (bridge !== 465 || nettoraPairs !== 50) {
    fail('mdl-035', `в задании мост 465 строк и 50 пар у «Nettora», в базе ${bridge} и ${nettoraPairs}`);
  } else console.log(`  ok   mdl-035: мост товар×акция — ${bridge} пар, у «Nettora» ${nettoraPairs}`);
  if (minProducts !== 4 || maxProducts !== 6) {
    fail('mdl-035', `в задании «товаров от 4 до 6» на бренд, в базе от ${minProducts} до ${maxProducts}`);
  }
}

// mdl-037, mdl-038, mdl-039: выручка брендов и срез по Токио — на них стоят
// разборы про замену фильтра и про долю через ALL.
{
  const r = runSql(`
    SELECT
      (SELECT ROUND(SUM(f.revenue)) FROM fact_sellout f JOIN dim_product p ON p.product_id = f.product_id WHERE p.brand = 'Aqualis') AS aqualis,
      (SELECT ROUND(SUM(f.revenue)) FROM fact_sellout f JOIN dim_product p ON p.product_id = f.product_id WHERE p.brand = 'Nettora') AS nettora,
      (SELECT ROUND(SUM(f.revenue)) FROM fact_sellout f JOIN dim_product p ON p.product_id = f.product_id
         JOIN dim_customer c ON c.customer_id = f.customer_id JOIN dim_region rg ON rg.region_id = c.region_id
         WHERE rg.region_name = 'Tokyo' AND p.brand = 'Aqualis') AS aqualis_tokyo,
      (SELECT ROUND(SUM(f.revenue)) FROM fact_sellout f JOIN dim_product p ON p.product_id = f.product_id WHERE p.brand = 'Fruvia') AS fruvia,
      (SELECT ROUND(SUM(revenue)) FROM fact_sellout) AS total`);
  const [aqualis, nettora, aqualisTokyo, fruvia, total] = r.rows[0];
  if (aqualis !== 18841733 || aqualisTokyo !== 1323959) {
    fail('mdl-037/038', `в заданиях «Aqualis» 18 841 733 ¥ и 1 323 959 ¥ по Токио, в базе ${aqualis} и ${aqualisTokyo}`);
  } else console.log(`  ok   mdl-037/038: «Aqualis» ${aqualis} ¥ всего, ${aqualisTokyo} ¥ в Токио`);
  if (aqualis + nettora !== 35007548) fail('mdl-037', `в разборе варианта сумма двух брендов 35 007 548, в базе ${aqualis + nettora}`);
  // mdl-039: доля «Fruvia» в разборе названа как 20.1%.
  const share = Math.round((fruvia / total) * 1000) / 10;
  if (fruvia !== 25465980 || share !== 20.1) {
    fail('mdl-039', `в разборе «Fruvia» 25 465 980 ¥ и доля 20.1%, в базе ${fruvia} и ${share}%`);
  } else console.log(`  ok   mdl-039/040: «Fruvia» ${fruvia} ¥ — доля ${share}% от ${total} ¥`);
}

// mdl-043, mdl-044: YTD к марту 2025 и сравнение с мартом 2024.
{
  const r = runSql(`
    SELECT
      (SELECT ROUND(SUM(revenue)) FROM fact_sellout WHERE week_start >= '2025-03-01' AND week_start < '2025-04-01') AS mar25,
      (SELECT ROUND(SUM(revenue)) FROM fact_sellout WHERE week_start >= '2024-03-01' AND week_start < '2024-04-01') AS mar24,
      (SELECT ROUND(SUM(revenue)) FROM fact_sellout WHERE week_start >= '2025-01-01' AND week_start < '2025-04-01') AS ytd,
      (SELECT ROUND(SUM(revenue)) FROM fact_sellout WHERE week_start LIKE '2024%') AS y2024`);
  const [mar25, mar24, ytd, y2024] = r.rows[0];
  const growth = Math.round(((mar25 / mar24) - 1) * 1000) / 10;
  if (mar25 !== 4694330 || mar24 !== 4392846 || ytd !== 12566159) {
    fail('mdl-043/044', `в заданиях март-25 4 694 330, март-24 4 392 846, YTD 12 566 159; в базе ${mar25}, ${mar24}, ${ytd}`);
  } else if (growth !== 6.9) {
    fail('mdl-044', `в разборе рост 6.9%, в базе ${growth}%`);
  } else console.log(`  ok   mdl-043/044: март-25 ${mar25} против марта-24 ${mar24} (+${growth}%), YTD ${ytd}`);
  if (y2024 !== 49518071) fail('mdl-044', `в разборе варианта выручка 2024 — 49 518 071, в базе ${y2024}`);
}

// mdl-045: календарь обязан быть непрерывным — на этом стоит весь разбор
// про time intelligence на календаре из фактов.
{
  const r = runSql(`
    SELECT COUNT(*) AS rows,
           CAST(julianday(MAX(date_id)) - julianday(MIN(date_id)) + 1 AS INTEGER) AS span,
           (SELECT COUNT(*) FROM dim_date WHERE year = 2025) AS y2025
    FROM dim_date`);
  const [rows, span, y2025] = r.rows[0];
  if (rows !== 912 || rows !== span || y2025 !== 365) {
    fail('mdl-045', `календарь: в задании 912 подряд идущих дней и 365 дней в 2025; в базе ${rows} строк на ${span} дней, в 2025 — ${y2025}`);
  } else console.log(`  ok   mdl-045: dim_date непрерывен — ${rows} дней подряд, 2025 год полный (${y2025})`);
}

// mdl-046, mdl-047: грязный слой. Четыре написания одной точки и четыре
// формата даты — это и есть предмет обоих заданий.
{
  const spellings = runSql(`
    SELECT COUNT(DISTINCT customer_name) FROM staging_raw_sellout
    WHERE REPLACE(TRIM(customer_name), 'Itiba', 'Ichiba') = 'Ichiba #1026'`);
  const formats = runSql(`
    SELECT COUNT(*) FROM (SELECT DISTINCT
      CASE WHEN sale_date LIKE '__.__.____' THEN 'dot'
           WHEN sale_date LIKE '__/__/____' THEN 'slash'
           WHEN length(sale_date) = 10 THEN 'iso' ELSE 'short' END AS f FROM staging_raw_sellout)`);
  const rows = runSql(`SELECT COUNT(*) FROM staging_raw_sellout`);
  if (spellings.rows[0][0] !== 4) {
    fail('mdl-046', `в задании «Ichiba #1026» в четырёх написаниях, в базе их ${spellings.rows[0][0]}`);
  } else console.log(`  ok   mdl-046: одна точка в ${spellings.rows[0][0]} написаниях (романизация × пробелы)`);
  if (formats.rows[0][0] !== 4 || rows.rows[0][0] !== 3110) {
    fail('mdl-047', `в задании 4 формата даты на 3110 строк, в базе ${formats.rows[0][0]} на ${rows.rows[0][0]}`);
  } else console.log(`  ok   mdl-047: ${formats.rows[0][0]} формата даты на ${rows.rows[0][0]} строк грязного слоя`);
}

// mdl-052, mdl-056: распределение строк факта по годам и свежий хвост —
// на них стоят и расчёт доли обновления, и разбор про обрезание истории.
{
  const r = runSql(`
    SELECT
      (SELECT COUNT(*) FROM fact_sellout WHERE week_start LIKE '2024%') AS y24,
      (SELECT COUNT(*) FROM fact_sellout WHERE week_start LIKE '2025%') AS y25,
      (SELECT COUNT(*) FROM fact_sellout WHERE week_start LIKE '2026%') AS y26,
      (SELECT COUNT(*) FROM fact_sellout WHERE week_start >= '2026-04-01') AS fresh,
      (SELECT COUNT(*) FROM fact_sellout) AS total`);
  const [y24, y25, y26, fresh, total] = r.rows[0];
  if (y24 !== 48391 || y25 !== 47122 || y26 !== 22936 || fresh !== 11353 || total !== 118449) {
    fail('mdl-052', `в заданиях 48 391 / 47 122 / 22 936, свежих 11 353 из 118 449; в базе ${y24} / ${y25} / ${y26}, ${fresh} из ${total}`);
  } else console.log(`  ok   mdl-052: по годам ${y24} / ${y25} / ${y26}, свежих ${fresh} (${Math.round((fresh / total) * 100)}%)`);
  if (total - y24 !== 70058) fail('mdl-056', `в задании после удаления 2024 остаётся 70 058 строк, в базе ${total - y24}`);
}

// mdl-082…mdl-089 (навык model-data-loading): числа журналов загрузки взяты
// из грязного слоя. 3 110 строк в 30 месячных файлах, июньский файл 2026 даёт
// 116 строк, повторов 110 пар (220 строк), уникальных 3 000, семь колонок,
// 144 клиента с разными ключами. Задание про «NOT ENFORCED» (mdl-088)
// добавляет к 144 одну повторную строку: 145 строк при 144 ключах.
{
  const r = runSql(`
    SELECT
      (SELECT COUNT(*) FROM staging_raw_sellout) AS total,
      (SELECT COUNT(DISTINCT source_file) FROM staging_raw_sellout) AS files,
      (SELECT COUNT(*) FROM staging_raw_sellout WHERE source_file = 'export_2026-06.csv') AS june,
      (SELECT MIN(source_file) FROM staging_raw_sellout) AS first_file,
      (SELECT MAX(source_file) FROM staging_raw_sellout) AS last_file,
      (SELECT COUNT(*) FROM pragma_table_info('staging_raw_sellout')) AS cols,
      (SELECT COUNT(DISTINCT sale_date || '|' || customer_name || '|' || sku_code || '|' || COALESCE(units, '~') || '|' || COALESCE(revenue, '~')) FROM staging_raw_sellout) AS uniq,
      (SELECT COUNT(*) FROM dim_customer) AS cust,
      (SELECT COUNT(DISTINCT customer_id) FROM dim_customer) AS cust_keys,
      (SELECT COUNT(*) FROM staging_raw_sellout WHERE customer_name GLOB '*[^ -~]*' OR sku_code GLOB '*[^ -~]*') AS non_ascii`);
  const [total, files, june, firstFile, lastFile, cols, uniq, cust, custKeys, nonAscii] = r.rows[0];
  const bad = [];
  if (total !== 3110) bad.push(`строк ${total}, в заданиях 3 110`);
  if (files !== 30 || firstFile !== 'export_2024-01.csv' || lastFile !== 'export_2026-06.csv') bad.push(`файлов ${files} (${firstFile}…${lastFile}), в заданиях 30 от 2024-01 до 2026-06`);
  if (june !== 116) bad.push(`в июньском файле ${june}, в mdl-083 116`);
  if (total - june !== 2994) bad.push(`после замены потеряно ${total - june}, в mdl-083 2 994`);
  if (cols !== 7) bad.push(`колонок ${cols}, в mdl-086 семь`);
  if (uniq !== 3000 || total - uniq !== 110) bad.push(`уникальных ${uniq}, повторов ${total - uniq}; в mdl-087 3 000 и 110`);
  if (cust !== 144 || custKeys !== 144) bad.push(`клиентов ${cust}, ключей ${custKeys}; в mdl-088 144`);
  if (nonAscii !== 0) bad.push(`в названиях клиентов и артикулах появилась не-латиница (${nonAscii}): пора добавлять задание про кодировку`);
  if (bad.length) fail('mdl-082…089', bad.join('; '));
  else console.log(`  ok   mdl-082…089: ${total} строк в ${files} файлах, июнь ${june}, уникальных ${uniq}, ${cols} колонок, ${cust} клиентов, не-латиницы нет`);
}

// mdl-055, mdl-057: кардинальность колонок факта. Весь разбор про размер
// модели держится на том, что sellout_id уникален, а product_id — нет.
{
  const r = runSql(`
    SELECT
      (SELECT COUNT(DISTINCT sellout_id) FROM fact_sellout) AS ids,
      (SELECT COUNT(DISTINCT revenue) FROM fact_sellout) AS rev,
      (SELECT COUNT(DISTINCT units) FROM fact_sellout) AS units,
      (SELECT COUNT(DISTINCT week_start) FROM fact_sellout) AS weeks,
      (SELECT COUNT(DISTINCT product_id) FROM fact_sellout) AS prods,
      (SELECT COUNT(*) FROM fact_sellout) AS total`);
  const [ids, rev, units, weeks, prods, total] = r.rows[0];
  const quoted = { ids: 118449, rev: 86389, units: 154, weeks: 131, prods: 47 };
  const actual = { ids, rev, units, weeks, prods };
  const bad = Object.keys(quoted).filter((k) => quoted[k] !== actual[k]);
  if (bad.length) {
    fail('mdl-055', `кардинальность разошлась: ${bad.map((k) => `${k} ${quoted[k]}→${actual[k]}`).join(', ')}`);
  } else console.log(`  ok   mdl-055/057: кардинальность sellout_id ${ids} / revenue ${rev} / units ${units} / week ${weeks} / product ${prods}`);
  // Задание держится на том, что суррогатный ключ уникален, а значит несжимаем:
  // появится в нём хоть один повтор — и «самая дорогая колонка» перестанет быть таковой.
  if (ids !== total) fail('mdl-055', `sellout_id перестал быть уникальным: ${ids} значений на ${total} строк`);
  if (!(rev < total)) fail('mdl-057', 'revenue стала уникальной — разбор про округление копеек потерял смысл');
}

// --- Tier 4 трека domain: «Суждение и влияние».
//
// Уровень концептуальный, но половина заданий опирается на конкретные числа
// датасета — и именно эти числа несут вывод. Если корреляция после снятия
// сезона перестанет падать или e-com-склад перестанет быть аномалией портфеля,
// задания начнут учить неверному, оставаясь безупречными на вид.
{
  const near = (a, b, tol = 0.005) => Math.abs(a - b) <= Math.max(0.05, Math.abs(b) * tol);

  // dom-049: весь вывод держится на паре корреляций. Первая описывает общую
  // сезонную волну, вторая — то, что от связи остаётся после её снятия.
  const corr = (xa, xb) => {
    const ma = xa.reduce((s, v) => s + v, 0) / xa.length;
    const mb = xb.reduce((s, v) => s + v, 0) / xb.length;
    let num = 0, da = 0, db = 0;
    for (let i = 0; i < xa.length; i++) {
      num += (xa[i] - ma) * (xb[i] - mb);
      da += (xa[i] - ma) ** 2;
      db += (xb[i] - mb) ** 2;
    }
    return num / Math.sqrt(da * db);
  };
  {
    const all = runSql(`
      SELECT substr(f.week_start, 1, 7) AS month,
             SUM(CASE WHEN p.brand = 'Aqualis' THEN f.units ELSE 0 END) AS water,
             SUM(CASE WHEN p.brand = 'Fruvia' THEN f.units ELSE 0 END) AS juice
      FROM fact_sellout f JOIN dim_product p ON p.product_id = f.product_id
      GROUP BY 1 ORDER BY 1`);
    const byMonth = Object.fromEntries(all.rows.map((r) => [r[0], { w: r[1], j: r[2] }]));
    const y2025 = all.rows.filter((r) => r[0].startsWith('2025'));
    const rLevels = corr(y2025.map((r) => r[1]), y2025.map((r) => r[2]));
    const wYoY = [], jYoY = [];
    for (const [month, v] of Object.entries(byMonth)) {
      const [y, m] = month.split('-');
      const prev = byMonth[`${+y - 1}-${m}`];
      if (prev) { wYoY.push(v.w / prev.w); jYoY.push(v.j / prev.j); }
    }
    const rYoY = corr(wYoY, jYoY);
    // Задание цитирует ещё и семь месяцев ряда — их читают глазами рядом с коэффициентом.
    const quoted = { '2025-01': [6510, 5756], '2025-02': [5663, 4357], '2025-04': [17482, 10567], '2025-06': [21181, 9266], '2025-07': [15792, 8702], '2025-11': [6499, 4291], '2025-12': [8162, 5396] };
    for (const [month, [w, j]] of Object.entries(quoted)) {
      if (byMonth[month].w !== w || byMonth[month].j !== j) {
        fail('dom-049', `${month}: в базе ${byMonth[month].w}/${byMonth[month].j}, в тексте ${w}/${j}`);
      }
    }
    if (!near(rLevels, 0.84, 0.02)) fail('dom-049', `корреляция уровней в базе ${rLevels.toFixed(2)}, в тексте 0.84`);
    else if (rYoY > 0.3) fail('dom-049', `после снятия сезона корреляция ${rYoY.toFixed(2)} — вывод задания «связь исчезает» больше не верен`);
    else if (wYoY.length !== 18) fail('dom-049', `пар месяцев год к году ${wYoY.length}, в тексте 18`);
    else console.log(`\n  ok   dom-049: корреляция вода/сок ${rLevels.toFixed(2)} по уровням против ${rYoY.toFixed(2)} год к году`);
  }

  // dom-050: задание живёт, только пока рейтинг по выручке ранжирует каналы,
  // а не людей — то есть пока портфель из одного e-com-склада берёт второе место.
  {
    const reps = runSql(`
      WITH rep_rev AS (
        SELECT c.rep_id, COUNT(DISTINCT c.customer_id) AS outlets, SUM(f.revenue) AS rev
        FROM dim_customer c JOIN fact_sellout f ON f.customer_id = c.customer_id
        WHERE f.week_start BETWEEN '2025-01-01' AND '2025-12-31'
        GROUP BY c.rep_id
      )
      SELECT r.rep_name, rr.outlets, ROUND(rr.rev) AS rev
      FROM rep_rev rr JOIN dim_rep r ON r.rep_id = rr.rep_id
      WHERE r.role = 'rep' ORDER BY rr.rev DESC LIMIT 3`);
    const quotedTop = [['Haruka Yamada', 8, 5042930], ['Sakura Tanaka', 2, 4616915], ['Miyu Hayashi', 7, 4335843]];
    quotedTop.forEach((q, i) => {
      const row = reps.rows[i];
      if (!row || row[0] !== q[0] || row[1] !== q[1] || !near(row[2], q[2])) {
        fail('dom-050', `место ${i + 1}: в базе ${row?.join(' / ')}, в тексте ${q.join(' / ')}`);
      }
    });
    const portfolio = runSql(`
      SELECT c.customer_name, ROUND(SUM(f.revenue)) AS rev
      FROM dim_customer c JOIN fact_sellout f ON f.customer_id = c.customer_id
      JOIN dim_rep r ON r.rep_id = c.rep_id
      WHERE r.rep_name = 'Sakura Tanaka' AND f.week_start BETWEEN '2025-01-01' AND '2025-12-31'
      GROUP BY c.customer_id ORDER BY rev DESC`);
    if (portfolio.rows.length !== 2 || !near(portfolio.rows[0][1], 4591844) || !near(portfolio.rows[1][1], 25071)) {
      fail('dom-050', `портфель в базе ${JSON.stringify(portfolio.rows)}, в тексте 4591844 и 25071`);
    }
    const byChannel = runSql(`
      SELECT c.channel, ROUND(SUM(f.revenue) / COUNT(DISTINCT c.customer_id)) AS per_outlet
      FROM dim_customer c JOIN fact_sellout f ON f.customer_id = c.customer_id
      WHERE f.week_start BETWEEN '2025-01-01' AND '2025-12-31'
      GROUP BY c.channel`);
    const quotedChannels = { ecom: 3222912, pharmacy: 345636, modern_trade: 277651, traditional_trade: 21706 };
    for (const [channel, per] of byChannel.rows) {
      if (!near(per, quotedChannels[channel])) fail('dom-050', `${channel}: в базе ${per} на точку, в тексте ${quotedChannels[channel]}`);
    }
    const ratio = quotedChannels.ecom / quotedChannels.traditional_trade;
    if (Math.round(ratio) !== 148) fail('dom-050', `разрыв между каналами в базе ×${ratio.toFixed(0)}, в тексте ×148`);
    else if (!failed) console.log(`  ok   dom-050: один e-com-склад даёт 99.5% портфеля второго места, разрыв каналов ×${ratio.toFixed(0)}`);
  }

  // dom-051: доказательство эффекта акции держится на контрольных группах.
  // Если хоть одна из них тоже вырастет, задание начнёт учить неверному выводу.
  {
    const period = (from, to) => `SUM(CASE WHEN f.week_start BETWEEN '${from}' AND '${to}' THEN f.units ELSE 0 END)`;
    const r = runSql(`
      SELECT CASE WHEN p.brand = 'Krosti' THEN c.channel ELSE 'other_mt' END AS grp,
             ${period('2025-07-07', '2025-08-04')} AS before,
             ${period('2025-08-11', '2025-09-08')} AS during
      FROM fact_sellout f
      JOIN dim_product p ON p.product_id = f.product_id
      JOIN dim_customer c ON c.customer_id = f.customer_id
      WHERE p.division = 'FMCG' AND (p.brand = 'Krosti' OR c.channel = 'modern_trade')
      GROUP BY 1`);
    const got = Object.fromEntries(r.rows.map((row) => [row[0], [row[1], row[2]]]));
    const quoted = { modern_trade: [1515, 4869], traditional_trade: [130, 127], ecom: [4262, 4486], other_mt: [13809, 11448] };
    for (const [grp, [before, during]] of Object.entries(quoted)) {
      if (!got[grp] || got[grp][0] !== before || got[grp][1] !== during) {
        fail('dom-051', `${grp}: в базе ${got[grp]?.join(' → ')}, в тексте ${before} → ${during}`);
      }
    }
    // Смысл задания: воздействие выросло, все контроли — нет.
    const lift = got.modern_trade[1] / got.modern_trade[0];
    const controlsFlat = ['traditional_trade', 'ecom', 'other_mt'].every((g) => got[g][1] / got[g][0] < 1.1);
    if (lift < 3 || !controlsFlat) fail('dom-051', 'контрольные группы больше не «стоят на месте» — конструкция доказательства сломалась');
    else console.log(`  ok   dom-051: акция ×${lift.toFixed(2)} в сетях, все три контрольные группы не выросли`);
  }

  // dom-052 и dom-053 пересказывают декомпозицию «Nettora» из dom-043 словами —
  // те же четыре числа, но уже внутри текста письма, где их никто не пересчитает.
  {
    const r = runSql(`
      SELECT d.year, ROUND(SUM(f.revenue)) AS revenue, COUNT(DISTINCT f.customer_id) AS outlets
      FROM fact_sellout f
      JOIN dim_product p ON p.product_id = f.product_id
      JOIN dim_date d ON d.date_id = f.week_start
      WHERE p.brand = 'Nettora' AND d.quarter = 2 AND d.year IN (2024, 2026)
      GROUP BY d.year ORDER BY d.year`);
    const quoted = [[2024, 2121702, 79], [2026, 1079055, 33]];
    quoted.forEach((q, i) => {
      const row = r.rows[i];
      if (!row || row[0] !== q[0] || !near(row[1], q[1]) || row[2] !== q[2]) {
        fail('dom-052', `в базе ${row?.join(' / ')}, в письме ${q.join(' / ')}`);
      }
    });
    const lost = quoted[0][2] - quoted[1][2];
    if (lost !== 46) fail('dom-052', `в письме «46 точек из 79», в базе потеряно ${lost}`);
    else if (!failed) console.log('  ok   dom-052: «46 точек из 79» и обе выручки в письме совпадают с датасетом');
  }

  // dom-058: три верные выручки — вся суть задания в том, что расходятся
  // не расчёты, а вопросы. Разрыв обязан сохраняться и быть объяснимым.
  {
    const sellIn = runSql(`
      SELECT ROUND(SUM(gross_amount)) AS gross, ROUND(SUM(discount_amount)) AS discount,
             ROUND(SUM(net_amount)) AS net, ROUND(100.0 * SUM(discount_amount) / SUM(gross_amount), 1) AS pct
      FROM fact_sellin WHERE month_start BETWEEN '2025-01-01' AND '2025-12-01'`).rows[0];
    const sellOut = runSql(`
      SELECT ROUND(SUM(revenue)) AS total FROM fact_sellout
      WHERE week_start BETWEEN '2025-01-01' AND '2025-12-31'`).rows[0][0];
    const quoted = [42713947, 3609138, 39104808, 8.4];
    if (quoted.some((q, i) => !near(sellIn[i], q))) {
      fail('dom-058', `sell-in в базе ${sellIn.join(' / ')}, в тексте ${quoted.join(' / ')}`);
    } else if (!near(sellOut, 51533887)) {
      fail('dom-058', `sell-out в базе ${sellOut}, в тексте 51533887`);
    } else if (!(sellOut > sellIn[0] && sellIn[0] > sellIn[2])) {
      fail('dom-058', 'порядок трёх выручок изменился — объяснение разрывов в разборе больше не верно');
    } else {
      console.log(`  ok   dom-058: три выручки 2025 — ${sellOut} / ${sellIn[0]} / ${sellIn[2]} (скидки ${sellIn[3]}%)`);
    }

    // Те же три выручки процитированы во вводной карточке трека (intro.idea) —
    // на них держится её главный тезис «расходятся вопросы, а не расчёты».
    // Число в тексте становится условием сборки независимо от того, в каком
    // поле пака оно лежит: до этой проверки текст вне задания гейт не видел
    // вовсе и мог разойтись с датасетом молча.
    const introIdea = readPack('domain-core').intro?.idea ?? '';
    const expectedMln = [sellOut, sellIn[0], sellIn[2]].map((v) => (v / 1e6).toFixed(1));
    const missing = expectedMln.filter((m) => !introIdea.includes(m));
    if (missing.length) {
      fail('domain-core', `intro.idea не цитирует выручки ${missing.join(' / ')} млн — карточка разошлась с датасетом`);
    } else {
      console.log(`  ok   domain-core intro: три выручки ${expectedMln.join(' / ')} млн совпадают с датасетом`);
    }
  }
}

// --- python-core: утверждения о движке, которые называет разбор.
//
// Проверка эталонов выше запускает только write/fill. Код predict-заданий гейт
// не исполняет вовсе — у них нет эталона, — а между тем почти каждый разбор
// в этом паке утверждает что-то о поведении pandas: какой будет текст ошибки,
// сколько строк вернёт transform, что сделает groupby с пропущенным ключом.
// Такое утверждение ничем не отличается от числа в тексте: человек выполнит его
// ровно на том движке, о котором оно говорит (история sql-027, §2 ROADMAP).
// Блок поставлен при финальной вычитке разборов python-пака; каждая строка
// здесь — предложение, которое сейчас напечатано в explain или в варианте ответа.
{
  const py = async (code) => (await runPython(code)).rows[0][0];
  const pyExpect = async (id, code, want, note) => {
    const got = await py(code);
    if (String(got) !== want) fail(id, `${note}: ожидалось «${want}», движок дал «${got}»`);
    else console.log(`  ok   ${id}: ${note}`);
  };

  // py-002: вариант ответа цитирует сообщение ValueError дословно.
  await pyExpect('py-002', `
try:
    dim_product[(dim_product['list_price'] > 100) and (dim_product['brand'] == 'Aqualis')]
    result = 'ошибки не было'
except Exception as e:
    result = f'{type(e).__name__}: {str(e).split(".")[0]}'
`, 'ValueError: The truth value of a Series is ambiguous', 'and на Series по-прежнему даёт процитированный ValueError');

  // py-001: разбор объясняет, что без скобок первым вычисляется 'Aqualis' & (...)
  // и это именно TypeError, а не тихо неверная выборка.
  await pyExpect('py-001', `
try:
    dim_product[dim_product['brand'] == 'Aqualis' & (dim_product['list_price'] > 100)]
    result = 'ошибки не было'
except Exception as e:
    result = type(e).__name__
`, 'TypeError', 'приоритет & над == по-прежнему роняет фильтр без скобок');

  // py-006: вариант ответа разделяет два случая — чего у Series нет вовсе
  // и что у неё есть, но не принимает columns=.
  await pyExpect('py-006', `
s = dim_product['brand']
try:
    s.rename(columns={'brand': 'b'})
    ren = 'ошибки не было'
except Exception as e:
    ren = type(e).__name__
result = f"{hasattr(s, 'columns')}/{hasattr(s, 'merge')}/{ren}"
`, 'False/False/TypeError', 'у Series нет .columns и .merge, а .rename(columns=) даёт TypeError');

  // py-014: разбор объясняет, почему именованная агрегация лучше списка функций.
  // Оба утверждения о списке — падение на всей таблице и двухуровневый заголовок
  // при сужении до колонки — проверяются, а не принимаются на веру.
  await pyExpect('py-014', `
try:
    dim_product.groupby('division').agg(['count', 'mean'])
    whole = 'ошибки не было'
except Exception as e:
    whole = type(e).__name__
multi = isinstance(dim_product.groupby('division')[['list_price']].agg(['count', 'mean']).columns, pd.MultiIndex)
result = f'{whole}/{multi}'
`, 'TypeError/True', 'список функций падает на всей таблице и даёт MultiIndex на колонке');

  // py-017: разбор называет масштаб таблицы и обещает проверку «сумма долей
  // равна числу дистрибьюторов». Второе — не украшение, а способ поймать
  // подмену transform на agg: при неверной группировке доли не сойдутся в 12.
  await pyExpect('py-017', `
r = fact_sellin.copy()
r['line_share'] = r['net_amount'] / r.groupby('distributor_id')['net_amount'].transform('sum')
result = f"{len(fact_sellin)}/{fact_sellin['distributor_id'].nunique()}/{round(float(r['line_share'].sum()), 6)}"
`, '15362/12/12.0', 'в fact_sellin 15 362 строки и 12 дистрибьюторов, сумма долей = 12');

  // py-018: разбор утверждает, что выравнивание по индексу оставляет ровно
  // 47 посчитанных строк и 118 402 пустых. Это опаснее сплошного NaN, и обе
  // цифры названы в тексте.
  await pyExpect('py-018', `
a = fact_sellout.groupby('product_id')['units'].sum()
r = fact_sellout['units'] / a
result = f'{int(r.notna().sum())}/{int(r.isna().sum())}'
`, '47/118402', 'деление с разными индексами даёт 47 чисел и 118 402 NaN');

  // py-026: разбор называет границы разброса по брендам — шесть позиций
  // у самых широких линеек и четыре у самых узких, с поимённым перечислением.
  await pyExpect('py-026', `
vc = dim_product['brand'].value_counts()
top = sorted(vc[vc == vc.max()].index)
bottom = sorted(vc[vc == vc.min()].index)
result = f"{len(vc)}/{vc.max()}:{','.join(top)}/{vc.min()}:{','.join(bottom)}"
`, '9/6:Aqualis,Fruvia,Krosti,Milvara/4:Gastrivo,Rhinolar', 'девять брендов, от шести позиций до четырёх — совпадает с разбором');

  // py-030: вариант ответа цитирует сообщение ValueError дословно.
  await pyExpect('py-030', `
m = fact_sellout.merge(dim_product[['product_id', 'brand']], on='product_id')
m['week_start'] = pd.to_datetime(m['week_start'])
m['quarter'] = m['week_start'].dt.to_period('Q').astype(str)
sub = m[(m['week_start'] >= '2025-01-01') & (m['week_start'] < '2026-01-01')]
try:
    sub.pivot(index='brand', columns='quarter', values='revenue')
    result = 'ошибки не было'
except Exception as e:
    result = f'{type(e).__name__}: {e}'
`, 'ValueError: Index contains duplicate entries, cannot reshape', 'pivot на сырых данных по-прежнему падает процитированным сообщением');

  // py-032: числа 58 → 29 напечатаны в условии и в разборе.
  await pyExpect('py-032', `
result = f"{staging_raw_sellout['sku_code'].nunique()}/{staging_raw_sellout['sku_code'].str.upper().nunique()}"
`, '58/29', 'приведение регистра схлопывает 58 кодов в 29');

  /*
   * py-033 держится на разрыве между двумя числами: строковая нормализация
   * даёт 52, а реальных точек 45. Разрыв создают семь точек сети, записанных
   * в двух системах романизации, — его и проверяем отдельно. Совпади эти числа,
   * задание начнёт учить обратному тому, ради чего написано: что регистр
   * и пробелы — это ещё не нормализация сущности.
   */
  await pyExpect('py-033', `
s = staging_raw_sellout['customer_name']
canon = s.str.strip().str.upper().str.replace('ITIBA', 'ICHIBA', regex=False)
result = f"{s.nunique()}/{s.str.strip().str.upper().nunique()}/{canon.nunique()}"
`, '104/52/45', 'нормализация формы даёт 52 при 45 настоящих точках');

  // py-038: разбор держится на том, что pandas предупреждает, но не падает,
  // и колонка не появляется. В pandas 3 с copy-on-write это поведение меняется —
  // проверка обязана уронить сборку в день обновления Pyodide, а не после.
  await pyExpect('py-038', `
import warnings
df = fact_sellout.copy()
with warnings.catch_warnings(record=True) as w:
    warnings.simplefilter('always')
    df[df['revenue'] > 3000]['flag'] = 1
    kinds = sorted({type(x.message).__name__ for x in w})
result = f"{'flag' in df.columns}/{','.join(kinds)}"
`, 'False/SettingWithCopyWarning', 'цепочечное присваивание молча теряет колонку и даёт SettingWithCopyWarning');

  // py-068: присваивание без .copy() даёт второе имя, колонка видна в оригинале.
  await pyExpect('py-068', `
src = dim_product.copy()
backup = src
backup['archived'] = True
alias = 'archived' in src.columns
src2 = dim_product.copy()
real = src2.copy()
real['archived'] = True
result = f"{alias}/{'archived' in src2.columns}"
`, 'True/False', 'backup = df — второе имя, а .copy() оригинал не трогает');

  // py-069, py-072, py-073: числа, процитированные в разборах.
  await pyExpect('py-069', `
d = fact_sellin['discount_amount'] / fact_sellin['gross_amount']
result = f"{len(fact_sellin)}/{round(d.min() * 100)}/{round(d.max() * 100)}"
`, '15362/3/14', 'строк в fact_sellin и граничные доли скидки 3% и 14%');
  await pyExpect('py-072', `
m = dim_product.groupby('category')['list_price'].mean().round(2)
g = dim_product['list_price'] - dim_product.groupby('category')['list_price'].transform('mean')
result = f"{m['Beverages']}/{m['OTC']}/{abs(g.groupby(dim_product['category']).sum()).max() < 1e-6}"
`, '95.33/423.17/True', 'средние Beverages и OTC, отклонения внутри категории суммируются в ноль');
  await pyExpect('py-073', `
piv = dim_product.pivot_table(index='category', columns='division', values='product_id', aggfunc='count', fill_value=0)
nonzero = int((piv > 0).sum().sum())
result = f"{piv.loc['Beverages','FMCG']}/{piv.loc['Dairy','FMCG']}/{piv.loc['Snacks','FMCG']}/{piv.loc['Home care','FMCG']}/{piv.loc['OTC','Pharma']}/{piv.loc['Beverages','Pharma']}/{piv.values.sum()}/{nonzero}"
`, '12/6/6/5/18/0/47/5', 'раскладка 47 товаров по категориям и дивизионам, пять непустых пар');

  // py-075, py-076, py-077, py-078: числа про пропуски и форматы в справочнике и выгрузке.
  await pyExpect('py-075', `result = int(dim_customer['rep_id'].isna().sum())`, '12', 'клиентов без представителя');
  await pyExpect('py-076', `
c = dim_customer
result = f"{int(c['served_by_distributor_id'].notna().sum())}/{int((c['served_by_distributor_id'] != None).sum())}/{int((c['served_by_distributor_id'] == float('nan')).sum())}"
`, '132/144/0', '«!= None» оставляет все строки, «== NaN» не находит ни одной');
  await pyExpect('py-077', `
s = staging_raw_sellout
bad = int(s['revenue'].str.contains(',', regex=False).sum())
lost = int((pd.to_numeric(s['revenue'], errors='coerce').isna() & s['revenue'].notna()).sum())
result = f"{bad}/{lost}/{len(s)}/{int(s['revenue'].isna().sum())}/{round(s['revenue'].str.replace(',', '.').astype(float).sum() / 1e6, 2)}"
`, '1465/1465/3110/179/1.53', 'запятых в revenue, потери to_numeric, строк, пустых, сумма');
  await pyExpect('py-078', `
d = staging_raw_sellout['sale_date']
result = f"{int(d.str.contains('.', regex=False).sum())}/{int(d.str.contains('-', regex=False).sum())}/{int(d.str.contains('/', regex=False).sum())}/{int(d.str.contains('.').sum())}"
`, '803/1543/764/3110', 'даты через точку, дефис, слэш и ловушка шаблона «.»');

  // py-079…083: повторы в выгрузке. Все числа процитированы в разборах и ловушках.
  await pyExpect('py-079', `
s = staging_raw_sellout
key = [c for c in s.columns if c != 'raw_id']
rev = pd.to_numeric(s['revenue'].str.replace(',', '.'))
dup = s.duplicated(subset=key)
result = f"{len(s)}/{s.duplicated().sum()}/{s.drop(columns='raw_id').duplicated().sum()}/{dup.sum()}/{s.duplicated(subset=key, keep=False).sum()}/{round(dup.sum() / len(s) * 100, 1)}"
`, '3110/0/110/110/220/3.5', 'в выгрузке 3110 строк: по всей строке повторов 0, без raw_id 110, строк в парах 220, доля лишних 3,5%');
  await pyExpect('py-082', `
s = staging_raw_sellout
key = [c for c in s.columns if c != 'raw_id']
result = f"{len(s.drop_duplicates())}/{len(s.drop_duplicates(subset=key))}"
`, '3110/3000', 'drop_duplicates() без subset не убирает ничего, с ключом остаётся 3000');
  await pyExpect('py-083', `
s = staging_raw_sellout
key = [c for c in s.columns if c != 'raw_id']
rev = pd.to_numeric(s['revenue'].str.replace(',', '.'))
result = f"{round(rev[s.duplicated(subset=key)].sum(), 2)}/{round(rev[s.duplicated(subset=key, keep=False)].sum(), 2)}/{round(rev.sum(), 2)}/{round(rev[s.duplicated(subset=key)].sum() / rev.sum() * 100, 1)}"
`, '56940.68/113881.36/1530784.5/3.7', 'выручка повторных копий, ловушка keep=False вдвое больше, вся выручка выгрузки и доля 3,7%');

  // py-084…088 и карточка py-conditions: np.select берёт первое сработавшее условие.
  await pyExpect('py-084', `
price = dim_product['list_price']
bad = pd.Series(np.select([price >= 100, price >= 300], ['mid', 'premium'], default='budget')).value_counts()
good = pd.Series(np.select([price >= 300, price >= 100], ['premium', 'mid'], default='budget')).value_counts()
result = f"{len(price)}/{int((price >= 100).sum())}/{int((price >= 300).sum())}/{bad.get('premium', 0)}/{bad['mid']}/{bad['budget']}/{good['premium']}/{good['mid']}/{good['budget']}"
`, '47/32/11/0/32/15/11/21/15', 'при порядке «от 100, от 300» premium пуст; при обратном порядке 11/21/15');
  await pyExpect('py-087', `
channel = dim_customer['channel']
cond = [channel == 'modern_trade', channel == 'pharmacy']
ok = pd.Series(np.select(cond, ['chains', 'pharmacies'], default='other')).value_counts()
bad = pd.Series(np.select(cond, ['chains', 'pharmacies'])).value_counts()
rest = channel[~channel.isin(['modern_trade', 'pharmacy'])].value_counts()
result = f"{ok['other']}/{ok['chains']}/{ok['pharmacies']}/{bad['0']}/{rest['distributor']}/{rest['ecom']}/{rest['traditional_trade']}"
`, '64/42/38/64/12/8/44', 'сегменты точек и метка «0» без default; состав other: 12 дистрибьюторов, 8 онлайн, 44 розницы');
  await pyExpect('py-088', `
f = fact_sellout
promo = f['promo_id'].notna()
big = f['units'] >= 20
a = pd.Series(np.select([promo, big], ['promo', 'big'], default='regular')).value_counts()
b = pd.Series(np.select([big, promo], ['big', 'promo'], default='regular')).value_counts()
result = f"{a['regular']}/{a['promo']}/{a['big']}/{b['promo']}/{b['big']}/{int((promo & big).sum())}"
`, '82647/23849/11953/21084/14718/2765', 'метки promo/big/regular и ловушка с обратным порядком; пересечение 2765 строк');
  await pyExpect('py-conditions (карточка)', `
units = fact_sellin['units']
a = pd.Series(np.select([units >= 100, units >= 50], ['large', 'medium'], default='small')).value_counts()
b = pd.Series(np.select([units >= 50, units >= 100], ['medium', 'large'], default='small')).value_counts()
result = f"{a['small']}/{a['large']}/{a['medium']}/{b['medium']}/{b.get('large', 0)}"
`, '8063/4223/3076/7299/0', 'заказы по размеру: 8063 мелких, 4223 крупных, 3076 средних; в ошибочной записи large пуст, medium 7299');

  // py-089…093 и карточка py-binning: pd.cut, pd.qcut и значение на границе.
  await pyExpect('py-089', `
u = fact_sellout['units']
lab = ['small', 'medium', 'large']
inf = float('inf')
a = pd.cut(u, [0, 5, 10, inf], labels=lab).value_counts()
b = pd.cut(u, [0, 5, 10, inf], labels=lab, right=False).value_counts()
result = f"{int((u == 5).sum())}/{a['small']}/{a['medium']}/{a['large']}/{b['small']}/{b['medium']}/{b['large']}"
`, '9249/65074/22830/30545/55825/29122/33502', 'продаж ровно на 5 штук и размеры групп при right=True и right=False');
  await pyExpect('py-090', `
rev = fact_sellout.groupby('customer_id')['revenue'].sum()
s = pd.cut(rev, bins=[0, 100000, 500000, float('inf')], labels=['small', 'medium', 'large']).value_counts()
t = pd.qcut(rev, 3).value_counts().tolist()
result = f"{len(rev)}/{s['small']}/{s['medium']}/{s['large']}/{round(rev.min())}/{t}"
`, '132/41/23/68/13604/[44, 44, 44]', '132 точки: 41 мелких, 23 средних, 68 крупных; минимум выручки 13604; qcut на три даёт по 44');
  await pyExpect('py-092', `
r = fact_sellout.groupby('customer_id')['revenue'].sum().reset_index()
r['q'] = pd.qcut(r['revenue'], 4, labels=['Q1', 'Q2', 'Q3', 'Q4'])
g = r.groupby('q', observed=True)['revenue'].sum().round(0)
result = f"{int(g['Q1'])}/{int(g['Q2'])}/{int(g['Q3'])}/{int(g['Q4'])}/{round(g['Q4'] / r['revenue'].sum() * 100)}/{round(g['Q4'] / 1e6, 1)}/{round(r['revenue'].sum() / 1e6, 1)}"
`, '1403142/9356810/23302412/92848828/73/92.8/126.9', 'выручка по квартилям точек и доля верхней четверти 73%');
  await pyExpect('py-093', `
u = fact_sellout['units']
lab = ['small', 'medium', 'large']
inf = float('inf')
ok = pd.cut(u, bins=[0, 5, 10, inf], labels=lab).value_counts()
t1 = pd.cut(u, bins=[0, 5, 10, inf], labels=lab, right=False).value_counts()
t2 = pd.cut(u, bins=[1, 5, 10, inf], labels=lab)
result = f"{len(u)}/{int(u.min())}/{ok['small']}/{ok['medium']}/{ok['large']}/{t1['small']}/{t1['medium']}/{t1['large']}/{int(t2.isna().sum())}/{t2.value_counts()['small']}"
`, '118449/1/65074/22830/30545/55825/29122/33502/14329/50745', 'размеры групп продаж и обе ловушки: right=False и нижняя граница 1 (14329 пропусков)');
  await pyExpect('py-binning (карточка)', `
rev = fact_sellout.groupby('customer_id')['revenue'].sum()
q = pd.qcut(rev, 4, labels=['Q1', 'Q2', 'Q3', 'Q4'])
c = pd.cut(rev, 4, labels=['Q1', 'Q2', 'Q3', 'Q4']).value_counts()
qs = rev.quantile([.25, .5, .75]).round(0).astype(int).tolist()
share = round(rev[q == 'Q4'].sum() / rev.sum() * 100)
result = f"{q.value_counts().tolist()}/{qs}/{share}/{c['Q1']}/{c['Q2']}/{c['Q3']}/{c['Q4']}/{round(rev.max() / 1e6, 2)}"
`, '[33, 33, 33, 33]/[61922, 504794, 875606]/73/124/1/4/3/11.15', 'квартили выручки точек, доля верхней четверти и перекос pd.cut(x, 4): 124/1/4/3');

  // py-094…098 и карточка py-outliers: граница Тьюки, граница по товару и доля акций.
  await pyExpect('py-094', `
f = fact_sellout
u = f['units']
q1, q3 = u.quantile(0.25), u.quantile(0.75)
upper = q3 + 1.5 * (q3 - q1)
flag = u > upper
result = f"{len(f)}/{q1}/{q3}/{upper}/{int(flag.sum())}/{round(flag.mean() * 100, 1)}/{round(u[flag].sum() / u.sum() * 100, 1)}"
`, '118449/3.0/11.0/23.0/10926/9.2/38.2', 'квартили units 3 и 11, граница 23, выше неё 10926 строк (9,2%), несущих 38,2% штук');
  await pyExpect('py-096', `
f = fact_sellout
top = f.nlargest(3, 'units')
result = f"{top['units'].tolist()}/{top['promo_id'].notna().tolist()}"
`, '[232, 194, 185]/[True, True, True]', 'три самые крупные продажи 232, 194 и 185 штук все акционные');
  await pyExpect('py-097', `
f = fact_sellout
g = f.groupby('product_id')['units']
q1 = g.transform('quantile', 0.25)
q3 = g.transform('quantile', 0.75)
flag = f['units'] > q3 + 1.5 * (q3 - q1)
u = f['units']
upper = u.quantile(0.75) + 1.5 * (u.quantile(0.75) - u.quantile(0.25))
top = f.loc[u > upper, 'product_id'].value_counts()
result = f"{int(flag.sum())}/{int(top.head(4).sum())}/{round(top.head(4).sum() / int((u > upper).sum()) * 100)}/{sorted(top.head(4).index.tolist())}"
`, '7250/3312/30/[1, 2, 7, 24]', 'граница по товару помечает 7250 строк; четыре товара (1, 2, 7, 24) дают 30% строк общей границы');
  await pyExpect('py-098', `
f = fact_sellout
g = f.groupby('product_id')['units']
q1 = g.transform('quantile', 0.25)
q3 = g.transform('quantile', 0.75)
flag = f['units'] > q3 + 1.5 * (q3 - q1)
u = f['units']
upper = u.quantile(0.75) + 1.5 * (u.quantile(0.75) - u.quantile(0.25))
result = f"{round(f.loc[flag, 'promo_id'].notna().mean() * 100, 1)}/{int(f.loc[flag, 'promo_id'].notna().sum())}/{round(f.loc[u > upper, 'promo_id'].notna().mean() * 100, 1)}/{round(f['promo_id'].notna().mean() * 100, 1)}"
`, '39.2/2840/20.1/20.1', 'доля акций среди помеченных: по товару 39,2% (2840 строк), по общей границе 20,1%, во всей таблице 20,1%');
  await pyExpect('py-outliers (карточка)', `
u = fact_sellin['units']
q1, q3 = u.quantile(0.25), u.quantile(0.75)
upper = q3 + 1.5 * (q3 - q1)
flag = u > upper
sig = u > u.mean() + 3 * u.std()
result = f"{q1}/{q3}/{upper}/{int(flag.sum())}/{round(flag.mean() * 100, 1)}/{round(u[flag].sum() / u.sum() * 100, 1)}/{round(u.mean() + 3 * u.std())}/{int(sig.sum())}/{int(flag.sum() - sig.sum())}"
`, '13.0/107.0/248.0/669/4.4/20.2/327/292/377', 'заказы дистрибьюторов: граница 248, 669 заказов (4,4%) несут 20,2% штук; правило трёх отклонений даёт границу 327 и теряет 377 заказов');

  // py-099…102 и карточка py-rfm: потерянные точки Nettora и сегменты для возврата.
  await pyExpect('py-100', `
ids = dim_product.loc[dim_product['brand'] == 'Nettora', 'product_id']
n = fact_sellout[fact_sellout['product_id'].isin(ids)]
last = n.groupby('customer_id')['week_start'].max()
result = f"{len(last)}/{int((last < '2026-03-01').sum())}/{int((last == fact_sellout['week_start'].max()).sum())}/{fact_sellout['week_start'].max()}"
`, '79/46/22/2026-06-29', 'у Nettora 79 точек, 46 не покупали с 1 марта 2026, у 22 последняя покупка в последней неделе данных');
  await pyExpect('py-101', `
ids = dim_product.loc[dim_product['brand'] == 'Nettora', 'product_id']
n = fact_sellout[fact_sellout['product_id'].isin(ids)]
c = n.groupby('customer_id').agg(last=('week_start', 'max'), revenue=('revenue', 'sum'))
top = pd.qcut(c['revenue'], 4, labels=False) == 3
lost = c['last'] < '2026-03-01'
a = c.loc[lost & top, 'revenue'].sum()
result = f"{round(a)}/{int((lost & top).sum())}/{int(lost.sum())}/{int(top.sum())}/{round(a / c['revenue'].sum() * 100, 1)}/{round(a / c.loc[lost, 'revenue'].sum() * 100)}/{round(c.loc[lost, 'revenue'].sum() / c['revenue'].sum() * 100, 1)}"
`, '5908899/9/46/20/36.6/81/45.1', 'выручка девяти потерянных из верхней четверти: 5908899, 36,6% бренда и 81% выручки ушедших; ушедшие вместе дают 45,1%');
  await pyExpect('py-102', `
ids = dim_product.loc[dim_product['brand'] == 'Nettora', 'product_id']
n = fact_sellout[fact_sellout['product_id'].isin(ids)]
c = n.groupby('customer_id').agg(last=('week_start', 'max'), revenue=('revenue', 'sum'))
top = pd.qcut(c['revenue'], 4, labels=False) == 3
lost = c['last'] < '2026-03-01'
a = pd.Series(np.select([lost & top, lost], ['return_first', 'return_later'], default='active'), name='s').value_counts()
b = pd.Series(np.select([lost, lost & top], ['return_later', 'return_first'], default='active'), name='s').value_counts()
result = f"{a['active']}/{a['return_later']}/{a['return_first']}/{len(c)}/{b['return_later']}/{b.get('return_first', 0)}"
`, '33/37/9/79/46/0', 'сегменты Nettora 33/37/9 (всего 79); при обратном порядке return_first пуст, return_later 46');
  await pyExpect('py-rfm (карточка)', `
ids = dim_product.loc[dim_product['brand'] == 'Pyrexan', 'product_id']
p = fact_sellout[fact_sellout['product_id'].isin(ids)]
c = p.groupby('customer_id').agg(revenue=('revenue', 'sum'))
c['m'] = pd.qcut(c['revenue'], 4, labels=False)
good = pd.Series(np.select([c['m'] == 3, c['m'] >= 1], ['core', 'regular'], default='tail')).value_counts()
m = pd.qcut(p['revenue'], 4, labels=False)
bad = pd.Series(np.select([m == 3, m >= 1], ['core', 'regular'], default='tail')).value_counts()
result = f"{len(c)}/{good['core']}/{good['regular']}/{good['tail']}/{int(bad.sum())}"
`, '38/10/18/10/8357', 'Pyrexan: 38 точек, 10 core, 18 regular, 10 tail; на строках продаж было бы 8357 записей');

  // Ловушки второй партии (2026-10-08): числа, названные в их сообщениях.
  const pyTrapped = async (id) => (await runPython(readPack('python-core').tasks.find((t) => t.id === id).traps[0].code)).rows;
  const pyGood = async (id) => (await runPython(readPack('python-core').tasks.find((t) => t.id === id).solution)).rows;
  {
    const bad56 = (await pyTrapped('py-056')).map((r) => r[3]);
    const good56 = (await pyGood('py-056')).map((r) => r[3]);
    if (Math.min(...bad56) !== 0.95 || Math.max(...bad56) !== 0.98 || Math.min(...good56) !== 1.02 || Math.max(...good56) !== 1.06) {
      fail('py-056', `ловушка: ${Math.min(...bad56)}–${Math.max(...bad56)}, эталон ${Math.min(...good56)}–${Math.max(...good56)}`);
    } else console.log('  ok   py-056 (ловушка): перевёрнутое отношение 0,95–0,98 против 1,02–1,06');
    // py-083: три ловушки — keep=False, duplicated() без subset, to_numeric(errors="coerce")
    const t83 = readPack('python-core').tasks.find((x) => x.id === 'py-083').traps;
    const r83 = [];
    for (const tr of t83) r83.push((await runPython(tr.code)).rows[0][0]);
    if (JSON.stringify(r83) !== JSON.stringify([113881.36, 0, 28765.72])) fail('py-083', `ловушки дали ${JSON.stringify(r83)}, ожидалось [113881.36, 0, 28765.72]`);
    else console.log('  ok   py-083 (ловушки): keep=False 113881,36; duplicated() без subset 0; coerce 28765,72 вместо 56940,68');
    await pyExpect('py-083 (запятые)', `
s = staging_raw_sellout
key = [c for c in s.columns if c != 'raw_id']
d = s.duplicated(subset=key)
result = f"{int(d.sum())}/{int((d & s['revenue'].str.contains(',', na=False)).sum())}"
`, '110/53', 'из 110 повторных копий 53 записаны с десятичной запятой');
    const t88 = readPack('python-core').tasks.find((x) => x.id === 'py-088').traps;
    const r88 = (await runPython(t88[1].code)).rows;
    if (JSON.stringify(r88.map((r) => r.join(':')).sort()) !== JSON.stringify(['0:82647', 'big:11953', 'promo:23849'])) fail('py-088', `ловушка без default дала ${JSON.stringify(r88)}`);
    else console.log('  ok   py-088 (ловушка): без default метка «0» на 82647 строк');

    // Ловушки write-заданий (2026-10-11): числа, названные в их сообщениях.
    const sizes = async (id) => [(await pyTrapped(id)).length, (await pyGood(id)).length];
    const eq = (id, got, want, note) => {
      if (JSON.stringify(got) !== JSON.stringify(want)) fail(id, `${note}: ожидалось ${JSON.stringify(want)}, получено ${JSON.stringify(got)}`);
      else console.log(`  ok   ${id} (ловушка): ${note}`);
    };
    eq('py-035', [(await pyTrapped('py-035'))[0], (await pyGood('py-035'))[0]], [['2024-01-31T00:00:00.000', 6738], ['2024-01-01T00:00:00.000', 6738]], 'частота M подписывает месяц последним днём, суммы те же');
    eq('py-001', await sizes('py-001'), [38, 6], '| вместо &: 38 строк вместо 6');
    eq('py-009', await sizes('py-009'), [0, 5], '== None всегда ложно: 0 строк вместо 5');
    eq('py-004', await sizes('py-004'), [0, 2], '== вместо .str.contains: 0 строк вместо 2');
    // Вторая партия того же дня: флаг вместо фильтра и перевёрнутое отношение.
    eq('py-039', await sizes('py-039'), [118449, 37596], 'флаг без фильтра: вся таблица, 118 449 строк вместо 37 596');
    const t70 = await pyTrapped('py-070');
    const g70 = await pyGood('py-070');
    eq('py-070', [t70[0][1], g70[0][1], t70[4][1], g70[4][1]], [0.01, 76, 0.04, 25.6], 'pack_size / list_price даёт сотые доли вместо цены за единицу');
  }
  {
    const sqlPack = readPack('sql-core');
    const sqlTrap = (id) => runSql(sqlPack.tasks.find((t) => t.id === id).traps[0].code).rows;
    const sqlGood = (id) => runSql(sqlPack.tasks.find((t) => t.id === id).solution).rows;
    const same = (id, got, want, note) => {
      if (JSON.stringify(got) !== JSON.stringify(want)) fail(id, `${note}: ожидалось ${JSON.stringify(want)}, получено ${JSON.stringify(got)}`);
      else console.log(`  ok   ${id} (ловушка): ${note}`);
    };
    const t18 = sqlTrap('sql-018');
    same('sql-018', [t18.length, t18.map((r) => r[1]), sqlGood('sql-018').length], [3, ['Fruvia Orange 1 L', 'Aqualis Still 5 L', 'Fruvia Apple 1 L'], 27], 'без PARTITION три строки на каталог вместо 27');
    const pick = (rows, key, col) => rows.find((r) => r[0] === key)[col];
    same('sql-019', [pick(sqlTrap('sql-019'), '2025-07-07', 2), pick(sqlTrap('sql-019'), '2025-12-29', 2), pick(sqlGood('sql-019'), '2025-07-07', 2), pick(sqlGood('sql-019'), '2025-12-29', 2)], [2781.4, 2586.3, 5581, 1617.5], 'накопительное среднее против скользящего на двух неделях');
    same('sql-020', [sqlTrap('sql-020').slice(1, 3).map((r) => r[3]), sqlGood('sql-020').slice(1, 3).map((r) => r[3])], [[10.1, 15.5], [11.3, 18.4]], 'деление на текущий месяц вместо предыдущего');
    const t52 = sqlTrap('sql-052');
    const g52 = sqlGood('sql-052');
    same('sql-052', [t52.find((r) => r[1] === 'Nanami Watanabe')[3], Math.max(...t52.map((r) => r[3])), g52.find((r) => r[1] === 'Nanami Watanabe')[3], Math.max(...g52.map((r) => r[3])), t52.length], [5, 25, 2, 6, 25], 'рейтинг без PARTITION BY team: 25 мест вместо 6');
    same('sql-064', [sqlTrap('sql-064')[0], sqlGood('sql-064')[0]], [[3327, 1384], [2088, 1337]], 'MIN вместо MAX: акционных недель 3 из 11');
    same('sql-065', [sqlTrap('sql-065').filter((r) => ['Aqualis', 'Milvara'].includes(r[0])).map((r) => [r[0], r[3]]).sort(), sqlGood('sql-065').filter((r) => ['Aqualis', 'Milvara'].includes(r[0])).map((r) => [r[0], r[3]]).sort()], [[['Aqualis', 88.5], ['Milvara', 39.6]], [['Aqualis', 138.8], ['Milvara', 56.2]]], 'база по всем неделям занижает лифт');
    same('sql-067', [sqlTrap('sql-067')[0], sqlGood('sql-067')[0]], [[56.6, 56.6], [56.6, 207.2]], 'канал не применён: оба лифта по всем каналам');
    const months = runSql('SELECT COUNT(DISTINCT month_start) FROM fact_price').rows[0][0];
    same('sql-068', [sqlTrap('sql-068')[0][0], sqlTrap('sql-068')[0][3], sqlGood('sql-068')[0][0], sqlGood('sql-068')[0][3], months], [299430, 6852364, 9981, 231546, 30], 'прайс без условия на месяц размножает продажи в 30 раз');

    // Ловушки write-заданий (2026-10-11): числа, названные в их сообщениях.
    {
      const t75 = sqlTrap('sql-075');
      const g75 = sqlGood('sql-075');
      same('sql-075', [t75[0][1], g75[0][1], t75[4][1], g75[4][1]], [63.8, 61.2, 66.6, 63.4], 'среднее avg_price вместо выручки на штуку: январь 63,8 против 61,2, май 66,6 против 63,4');
      const t116 = sqlTrap('sql-116');
      const g116 = sqlGood('sql-116');
      same('sql-116', [t116.map((r) => r[0]), g116.filter((r) => r[1] === 0).map((r) => r[0])], [['ecom', 'modern_trade', 'traditional_trade'], ['distributor', 'pharmacy']], 'условие в WHERE роняет два канала из пяти');
      const t003 = sqlTrap('sql-003');
      same('sql-003', [t003.length, sqlGood('sql-003').length, t003.filter((r) => r[2] === 'Aqualis' && r[3] <= 100).map((r) => r[3]).sort((a, b) => a - b)], [11, 6, [38, 38, 62, 62, 79]], 'OR без скобок: 11 строк вместо 6, дешёвый Aqualis в ответе');
      same('sql-100', [sqlTrap('sql-100')[0], sqlGood('sql-100')[0]], [['Aqualis', 4835], ['Aqualis', 88]], 'COUNT вместо COUNT(DISTINCT): строки продаж вместо точек');
      same('sql-029', [sqlTrap('sql-029')[0], sqlGood('sql-029')[0]], [['Vitanor Omega-3 x60', 812], ['Vitanor Forte x30', 742]], 'без OFFSET 1 вернулся первый по цене, а не второй');
      // Вторая партия того же дня.
      same('sql-096', [sqlTrap('sql-096').map((r) => r[0]), sqlGood('sql-096').map((r) => r[0])], [['Aqualis', 'Milvara', 'Krosti', 'Fruvia', 'Nettora'], ['Nettora', 'Fruvia', 'Krosti', 'Milvara', 'Aqualis']], 'без DESC порядок обратный: сверху Aqualis 67.83, а не Nettora 201.6');
      const t15 = sqlTrap('sql-015');
      same('sql-015', [t15.length, t15.every((r) => r[1] === 0 && r[2] === 0), sqlGood('sql-015').every((r) => r[1] > 0 && r[2] > 0)], [9, true, true], '= NULL и != NULL не истинны: нули у всех девяти брендов');
      const t45 = sqlTrap('sql-045');
      const g45 = sqlGood('sql-045');
      same('sql-045', [t45.find((r) => r[0] === 'ecom').slice(2), g45.find((r) => r[0] === 'ecom').slice(2)], [[10100, 2553], [8, 3222912]], 'COUNT вместо COUNT(DISTINCT): 10 100 «точек» вместо 8, выручка на точку 2 553 вместо 3 222 912');
      // Третья партия того же дня: уровень 3. Вторая и последующие ловушки берутся по индексу.
      const trapAt = (id, i) => runSql(sqlPack.tasks.find((t) => t.id === id).traps[i].code).rows;
      const t16 = sqlTrap('sql-016');
      const g16 = sqlGood('sql-016');
      const fmcg = (rows) => rows.filter((r) => r[0] === 'FMCG').reduce((s, r) => s + r[3], 0);
      same('sql-016', [t16.find((r) => r[1] === 'Aqualis')[3], g16.find((r) => r[1] === 'Aqualis')[3], Math.round(fmcg(t16) * 10) / 10, Math.round(fmcg(g16))], [15.5, 20.9, 74.5, 100], 'знаменатель по всей компании: Aqualis 15,5% вместо 20,9%, FMCG в сумме 74,5% вместо 100');
      same('sql-021', [trapAt('sql-021', 0)[0], trapAt('sql-021', 1)[0], sqlGood('sql-021')[0]], [[3110, 2747, 363], [3110, 3110, 0], [3110, 3000, 110]], 'склейка с NULL роняет 253 строки в «дубли», DISTINCT * с raw_id не находит ни одного');
      same('sql-041', [sqlTrap('sql-041')[0], sqlGood('sql-041')[0]], [[4370, 4370], [4370, 43700]], 'DISTINCT по ключу факта прячет размножение: 4 370 против 43 700');
      same('sql-046', [sqlTrap('sql-046')[0], sqlGood('sql-046')[0]], [[284, 261, 0], [284, 261, 545]], 'AND вместо OR: total_chain 0 вместо 545');
      same('sql-106', [trapAt('sql-106', 0).length, trapAt('sql-106', 1).length, sqlGood('sql-106').length], [104, 0, 59], 'условие в ON оставляет все 104 имени, внутреннее соединение даёт пусто вместо 59');
      // Четвёртая партия того же дня: уровень 4.
      const t55 = sqlTrap('sql-055');
      same('sql-055', [t55[0][2], t55.slice(1).every((r) => r[3] === 0.1), sqlGood('sql-055')[11][3]], [null, true, 1], 'LAG вместо FIRST_VALUE: рост к прошлому месяцу, 0,1 везде, январь пуст');
      const brand = (rows, name, col) => rows.find((r) => r[0] === name)[col];
      same('sql-072', [brand(sqlTrap('sql-072'), 'Rhinolar', 1), brand(sqlGood('sql-072'), 'Rhinolar', 1), brand(sqlTrap('sql-072'), 'Vitanor', 2), brand(sqlGood('sql-072'), 'Vitanor', 2)], [87, 86.7, 46.6, 46.4], 'прайс по товару без месяца: 30 копий каждой строки, числа чуть выше');
      same('sql-073', [brand(sqlTrap('sql-073'), 'Rhinolar', 1), brand(sqlGood('sql-073'), 'Rhinolar', 1), sqlTrap('sql-073').every((r) => r[1] < sqlGood('sql-073').find((g) => g[0] === r[0])[1])], [33.5, 55.1, true], 'COUNT вместо SUM(units): доля строк занижена у всех девяти брендов');
      same('sql-078', [trapAt('sql-078', 0).map((r) => r[2]), trapAt('sql-078', 1).map((r) => r[2]), sqlGood('sql-078').map((r) => r[2])], [[0.9, -8.9, -9.6], [17.9, 31, 35.6], [15.4, 27, 30.9]], 'без ABS ошибка схлопывается в смещение, AVG по строкам завышает');
      same('sql-079', [sqlTrap('sql-079').map((r) => r.slice(2, 4)), sqlGood('sql-079').map((r) => r.slice(2, 4))], [[[30.7, 30.7], [49.2, 49.2]], [[30.7, 30.4], [49.2, 45.4]]], 'wmape посчитан как AVG: колонки совпали, у мелких 49,2 вместо 45,4');
      const t81 = trapAt('sql-081', 0);
      same('sql-081', [t81.every((r) => r[1] === r[2]), brand(trapAt('sql-081', 1), 'Aqualis', 1), brand(trapAt('sql-081', 1), 'Nettora', 1), brand(sqlGood('sql-081'), 'Nettora', 1)], [true, 14.7, -11, 11], 'ABS в смещении делает его ошибкой, обратная разность ставит наверх не того');
      same('sql-084', [trapAt('sql-084', 0), trapAt('sql-084', 1), sqlGood('sql-084')], [[['promo', 12385, -9.4, 30.8]], [['promo', 406, -15.6, 32.1]], [['plain', 846, -6, 30.2], ['promo', 406, -15.6, 32.1]]], 'соединение по бренду без месяца даёт одну группу из 12 385 пар, внутреннее оставляет 406');
      same('sql-104', [trapAt('sql-104', 0).length, trapAt('sql-104', 1).length, sqlGood('sql-104').length], [3, 0, 27], 'без даты в ON остаётся 3 точки, условия в WHERE дают пусто вместо 27');
      // Пятая партия того же дня: уровень 5. У трёх заданий ловушки живут на расчётном шаге.
      const stepOf = (id) => sqlPack.tasks.find((t) => t.id === id).steps[0];
      const stepTrap = (id, i) => runSql(stepOf(id).traps[i].code).rows;
      const stepGood = (id) => runSql(stepOf(id).solution).rows;
      same('sql-070', [stepTrap('sql-070', 0)[0], stepTrap('sql-070', 1)[0], stepGood('sql-070')[0]], [[540472, 104645, 435827], [540472, 418578, 121893], [540472, 313934, 226538]], 'AVG без ×3 завышает прирост почти вдвое, SUM четырёх недель против трёх занижает');
      same('sql-076', [stepTrap('sql-076', 0).map((r) => r[3]), stepTrap('sql-076', 1).map((r) => r[2]), stepGood('sql-076').map((r) => r[3]), stepGood('sql-076').map((r) => r[2])], [[10.9, 20.4], [73.9, 73.5], [9.9, 31.7], [74.3, 70.4]], 'доля по строкам вместо штук, цена как среднее цен строк');
      const t83 = stepTrap('sql-083', 0);
      same('sql-083', [t83.length, t83.every((r) => r[2] === 0), brand(stepTrap('sql-083', 1), 'Nettora', 1), brand(stepTrap('sql-083', 1), 'Pyrexan', 3), brand(stepGood('sql-083'), 'Nettora', 3)], [9, true, 39.3, 30.6, -14.4], 'LAG после соединения даёт нулевую ошибку эталона у всех девяти брендов, AVG процентов сдвигает числа');
      const t22 = trapAt('sql-022', 0);
      const t22i = trapAt('sql-022', 1);
      same('sql-022', [t22[0].slice(1), sqlGood('sql-022')[0].slice(1), t22i[0][3], t22i.slice(1).every((r) => r[3] === 1)], [[28203, 8194, 3.44], [28203, 11574, 2.44], 2, true], 'фильтр недель до 1 декабря теряет четыре недели, целочисленное деление даёт 2 и 1');
      same('sql-057', [trapAt('sql-057', 0)[0], trapAt('sql-057', 1)[0], sqlGood('sql-057')[0]], [[1315, 22.3, 58.9], [3690, 60.2, 61.3], [1315, 60.2, 21.9]], 'среднее по строкам продаж и остаток по всем дистрибьюторам');
      same('sql-058', [trapAt('sql-058', 0).length, sqlGood('sql-058').length], [397, 18], 'без месяца в плане строка на каждый месяц плана');
      const t60 = trapAt('sql-060', 0);
      same('sql-060', [t60.length, t60[t60.length - 1][2], trapAt('sql-060', 1).length, sqlGood('sql-060').length], [14, 49.3, 33, 15], '<= 50 не доходит до половины, накопление без DESC берёт хвост');
      // Шестая партия того же дня: уровни 1 и 2.
      same('sql-004', [trapAt('sql-004', 0)[0].slice(0, 1).concat(trapAt('sql-004', 0)[0][2]), sqlGood('sql-004')[0].slice(0, 1).concat(sqlGood('sql-004')[0][2])], [['Aqualis Still 0.5 L', 38], ['Vitanor Omega-3 x60', 812]], 'без DESC наверху самые дешёвые');
      same('sql-024', [trapAt('sql-024', 0)[0][2], trapAt('sql-024', 1)[0][2], sqlGood('sql-024')[0][2]], [28.5, 275, 256.5], 'размер скидки вместо цены, минус 10 вместо 10%');
      same('sql-026', [trapAt('sql-026', 0).length, sqlGood('sql-026').length], [0, 2], "LIKE 'Forte%' не находит слово внутри названия");
      same('sql-009', [trapAt('sql-009', 0), trapAt('sql-009', 1).length, sqlGood('sql-009').length], [[['Aqualis', 29, 110.66]], 9, 5], 'без GROUP BY одна строка, без WHERE девять брендов');
      same('sql-012', [trapAt('sql-012', 0), brand(trapAt('sql-012', 1), 'Fruvia', 1), brand(trapAt('sql-012', 1), 'Krosti', 1), brand(sqlGood('sql-012'), 'Fruvia', 1), brand(sqlGood('sql-012'), 'Krosti', 1)], [[['Krosti', 25859233]], 4159831, 2931750, 5132050, 4095221], 'без GROUP BY одна строка, граница 1 июня теряет четыре недели');
      const t30 = trapAt('sql-030', 0);
      same('sql-030', [t30.length, t30.filter((r) => r[1] === null).length, trapAt('sql-030', 1).length, sqlGood('sql-030').length], [38, 17, 17, 38], '= NULL в CASE оставляет 17 пустых подписей, IS NULL в WHERE оставляет 17 строк из 38');
      same('sql-032', [trapAt('sql-032', 0)[0], sqlGood('sql-032')[0]], [[38, 812], [218, 812]], 'без WHERE минимум по всему каталогу, максимум случайно совпал');
      const t34 = trapAt('sql-034', 0);
      same('sql-034', [t34.length, t34.map((r) => r[2]), sqlGood('sql-034').length], [2, [29, 18], 5], 'GROUP BY только по дивизиону: две строки с произвольной категорией');
      const t36 = trapAt('sql-036', 0);
      same('sql-036', [t36.length, t36.every((r) => r[0] === 'Krosti Salt 90 g'), trapAt('sql-036', 1).length, sqlGood('sql-036').length], [7, true, 939, 7], 'соединение по customer_id даёт одно имя, без недели 939 строк');
      same('sql-109', [trapAt('sql-109', 0)[0][0], trapAt('sql-109', 1)[0][0], sqlGood('sql-109')[0][0]], [9016, null, 4702], 'месяц без года берёт три июня, равенство с «2025-06» даёт NULL');
      same('sql-110', [trapAt('sql-110', 0)[0][1], trapAt('sql-110', 1)[0][1], sqlGood('sql-110')[0][1]], [17891, 38413, 20740], '< вместо <= теряет июнь, без отбора месяцев целый год');
      same('sql-111', [trapAt('sql-111', 0)[0][1], trapAt('sql-111', 1), sqlGood('sql-111')[0][1]], [418846, [['2024', 636978]], 198270], 'без отбора месяцев целый год, без GROUP BY одна строка');
      same('sql-113', [trapAt('sql-113', 0).map((r) => r[1]), trapAt('sql-113', 1).length, sqlGood('sql-113').map((r) => r[1])], [[5487, 4370, 1191], 1, [79, 79, 37]], 'COUNT без DISTINCT считает строки, без GROUP BY одна строка');
      same('sql-120', [trapAt('sql-120', 0).map((r) => r[1]), trapAt('sql-120', 1), sqlGood('sql-120').map((r) => r[1])], [[9269, 27622, 61042], [['2024-06-01', 7633]], [1046, 2363, 4224]], 'без бренда весь каталог, без GROUP BY одна строка');
      // Седьмая партия того же дня: три многошаговых задания уровня 4, ловушки на расчётном шаге.
      const t61a = stepTrap('sql-061', 0);
      const t61b = stepTrap('sql-061', 1);
      same('sql-061', [[t61a[0][3], t61a[7][3]], [t61b[0][3], Math.round(t61b.reduce((s, r) => s + r[3], 0))], [stepGood('sql-061')[0][3], stepGood('sql-061')[7][3]]], [[3.6, 1.8], [17.8, 100], [8.9, 4.3]], 'знаменатель за три года, знаменатель по восьмёрке: доли в сумме 100%');
      const t62a = stepTrap('sql-062', 0);
      same('sql-062', [t62a[0][1], t62a.every((r) => r[3] === 0), stepTrap('sql-062', 1)[0][0], stepGood('sql-062')[0][0]], [25014720000, true, 'Miyagi', 'Saitama'], 'SUM(population) раздувает население, сортировка по душевой выручке ставит наверх Miyagi');
      same('sql-063', [brand(stepTrap('sql-063', 0), 'Aqualis', 2), brand(stepTrap('sql-063', 0), 'Gastrivo', 2), brand(stepGood('sql-063'), 'Aqualis', 2), brand(stepGood('sql-063'), 'Gastrivo', 2)], [73.83, 513.1, 59.58, 459.7], 'цена, взвешенная выручкой, уходит вверх');
    }
  }
}

// --- Песочница: вопросы к данным (src/content/sandbox.json).
//
// У песочницы нет эталона по замыслу — это единственный экран, где никто
// не проверяет ответ. Но список вопросов делает собственное утверждение,
// и оно проверяемо: «на этих данных у каждого есть ответ» (так и написано
// в i18n, sandbox.questionsIntro). Вопрос, явление которого из датасета ушло,
// хуже отсутствующего вопроса — человек ищет то, чего нет, и винит себя,
// а гейта, который бы это поймал, у песочницы иначе нет вовсе.
//
// Поэтому у каждого вопроса здесь проба: запрос плюс утверждение о его
// результате. Пробы живут в гейте, а не рядом с вопросами, чтобы готовый
// ответ не уезжал в бандл экрана, который принципиально ничего не проверяет.
// Связь «вопрос ↔ проба» проверяется в обе стороны: незакрытый вопрос —
// это дыра, осиротевшая проба — след удалённого вопроса. Захардкоженный
// список уже однажды промолчал о непроверенном файле (см. блок переводов
// ниже), и здесь та же ловушка обезврежена явной сверкой ключей.
//
// Утверждения намеренно сформулированы отношениями («вчетверо дороже»,
// «выбивается втрое»), а не точными числами: числа генератор двигает
// при каждой правке сюжета, а явление обязано пережить правку — иначе
// вопрос перестаёт иметь смысл. Точное число закрепляется только там,
// где оно процитировано в тексте вопроса.
{
  const { questions } = JSON.parse(readFileSync(path.join(root, 'src', 'content', 'sandbox.json'), 'utf8'));
  const GROUPS = new Set(['overview', 'trend', 'distribution', 'stock', 'promo', 'people', 'quality']);
  const schemaTables = new Set(
    JSON.parse(readFileSync(path.join(root, 'public', 'data', 'schema.json'), 'utf8')).tables.map((t) => t.table)
  );

  /** Одна строка результата пробы — почти все утверждения ниже смотрят ровно на неё. */
  const one = (sql) => runSql(sql).rows[0];

  /**
   * Проба: запрос доказывает, что явление, о котором спрашивает вопрос,
   * ещё в данных. Возвращает строку для лога при успехе или строку с причиной
   * при провале — так в логе видно не «ok», а что именно сейчас в датасете.
   */
  const probes = {
    'q-portfolio': () => {
      const rows = runSql(`
        SELECT p.division, COUNT(DISTINCT p.brand) brands, COUNT(DISTINCT p.product_id) skus, SUM(s.revenue) rev
        FROM fact_sellout s JOIN dim_product p ON p.product_id = s.product_id
        GROUP BY p.division ORDER BY p.division`).rows;
      if (rows.length !== 2) return { ok: false, why: `дивизионов ${rows.length}, а вопрос обещает два (FMCG и Pharma)` };
      if (rows.some((r) => r[1] < 2 || r[3] <= 0)) return { ok: false, why: 'в дивизионе меньше двух брендов или нет выручки' };
      return { ok: true, note: rows.map((r) => `${r[0]}: ${r[1]} брендов, ${r[2]} SKU`).join('; ') };
    },

    'q-channels': () => {
      const rows = runSql(`
        SELECT c.channel, SUM(s.revenue) rev FROM fact_sellout s
        JOIN dim_customer c ON c.customer_id = s.customer_id
        GROUP BY c.channel ORDER BY rev DESC`).rows;
      if (rows.length < 3) return { ok: false, why: `каналов ${rows.length} — раскладывать нечего` };
      const gap = rows[0][1] / rows[1][1];
      if (gap < 1.3) return { ok: false, why: `лидер отрывается всего в ${gap.toFixed(2)} раза — «насколько он отрывается» потеряло смысл` };
      return { ok: true, note: `лидер ${rows[0][0]}, отрыв от второго в ${gap.toFixed(2)} раза` };
    },

    'q-abc': () => {
      const rows = runSql(`
        SELECT p.product_id, SUM(s.revenue) rev FROM fact_sellout s
        JOIN dim_product p ON p.product_id = s.product_id GROUP BY p.product_id ORDER BY rev DESC`).rows;
      const total = rows.reduce((a, r) => a + r[1], 0);
      const topCount = Math.ceil(rows.length * 0.2);
      const topShare = (rows.slice(0, topCount).reduce((a, r) => a + r[1], 0) / total) * 100;
      // Весь смысл вопроса в том, что правило НЕ выполняется. Если верхние 20%
      // однажды дадут около 80%, проверять станет нечего — вопрос выродится
      // в подтверждение общего места, и его надо будет переписать.
      if (topShare > 60) return { ok: false, why: `верхние 20% SKU дают ${topShare.toFixed(1)}% — правило 20/80 почти выполняется, проверять нечего` };
      return { ok: true, note: `верхние 20% SKU (${topCount} из ${rows.length}) дают ${topShare.toFixed(1)}% выручки, а не 80%` };
    },

    'q-water-season': () => {
      const rows = runSql(`
        SELECT CAST(strftime('%m', s.week_start) AS INT) mon, SUM(s.units) units
        FROM fact_sellout s JOIN dim_product p ON p.product_id = s.product_id
        WHERE p.subcategory = 'Water' GROUP BY mon ORDER BY units DESC`).rows;
      if (rows.length !== 12) return { ok: false, why: `месяцев с продажами воды ${rows.length}, а не 12` };
      const ratio = rows[0][1] / rows[rows.length - 1][1];
      if (ratio < 2) return { ok: false, why: `пик выше провала лишь в ${ratio.toFixed(1)} раза — сезона, о котором спрашивают, больше нет` };
      return { ok: true, note: `пик месяц ${rows[0][0]}, провал месяц ${rows[rows.length - 1][0]}, разрыв в ${ratio.toFixed(1)} раза` };
    },

    'q-false-correlation': () => {
      // Премиса вопроса — «в 2025 году шли почти синхронно». Считаем Пирсона
      // по месяцам прямо в SQL: без высокой сырой корреляции вопрос начинается
      // с неправды. Год назван в тексте не для красоты — на всём периоде связь
      // заметно слабее (0.69 против 0.84), и «почти синхронно» было бы
      // преувеличением. Тот же 2025-й стоит в dom-049, где эта корреляция
      // разбирается заданием: ответы треков обязаны сходиться.
      const rho = (from, to) =>
        one(`
          WITH m AS (
            SELECT strftime('%Y-%m', s.week_start) ym,
              SUM(CASE WHEN p.subcategory = 'Water' THEN s.units ELSE 0 END) w,
              SUM(CASE WHEN p.subcategory = 'Juices' THEN s.units ELSE 0 END) j
            FROM fact_sellout s JOIN dim_product p ON p.product_id = s.product_id
            WHERE s.week_start BETWEEN '${from}' AND '${to}' GROUP BY ym)
          SELECT COUNT(*), (AVG(w * j) - AVG(w) * AVG(j)) /
                 (SQRT(AVG(w * w) - AVG(w) * AVG(w)) * SQRT(AVG(j * j) - AVG(j) * AVG(j))) FROM m`);
      const [months, r2025] = rho('2025-01-01', '2025-12-31');
      if (months !== 12) return { ok: false, why: `в 2025 году ${months} месяцев с продажами, а не 12` };
      if (r2025 === null || r2025 < 0.75) return { ok: false, why: `корреляция воды и сока за 2025 год ${r2025}, вопрос же говорит «шли почти синхронно»` };
      // Вопрос отправляет сравнить с тем же месяцем 2024 года — этот год
      // обязан быть в данных целиком, иначе вторая половина вопроса повисает.
      const [months2024] = rho('2024-01-01', '2024-12-31');
      if (months2024 !== 12) return { ok: false, why: `в 2024 году ${months2024} месяцев — сравнивать «с тем же месяцем прошлого года» не с чем` };
      return { ok: true, note: `корреляция воды и сока за 2025 год ${r2025.toFixed(2)}, 2024-й для сравнения на месте` };
    },

    'q-launch': () => {
      const newest = one(`SELECT product_name, launch_date FROM dim_product ORDER BY launch_date DESC LIMIT 1`);
      if (newest[0] !== 'Vitanor Forte x30') return { ok: false, why: `самая новая позиция теперь «${newest[0]}», а вопрос называет «Vitanor Forte x30»` };
      if (!String(newest[1]).startsWith('2025-09')) return { ok: false, why: `дата вывода ${newest[1]}, а вопрос говорит «осенью 2025-го»` };
      const pts = runSql(`
        SELECT strftime('%Y-%m', s.week_start) m, COUNT(DISTINCT s.customer_id) pts
        FROM fact_sellout s JOIN dim_product p ON p.product_id = s.product_id
        WHERE p.product_name = 'Vitanor Forte x30' GROUP BY m ORDER BY m`).rows;
      if (pts.length < 6) return { ok: false, why: `месяцев продаж новинки ${pts.length} — раскатку не разглядеть` };
      const first = pts[0][1];
      const last = pts[pts.length - 1][1];
      if (!(last >= first * 3)) return { ok: false, why: `точек было ${first}, стало ${last} — раскатки, о которой спрашивают, не видно` };
      return { ok: true, note: `новинка разошлась с ${first} точек до ${last} за ${pts.length} месяцев` };
    },

    'q-brand-drop': () => {
      const r = one(`
        WITH b AS (
          SELECT strftime('%Y-%m', s.week_start) m, COUNT(DISTINCT s.customer_id) pts, SUM(s.revenue) rev
          FROM fact_sellout s JOIN dim_product p ON p.product_id = s.product_id
          WHERE p.brand = 'Nettora' AND s.units > 0 GROUP BY m)
        SELECT (SELECT pts FROM b ORDER BY m LIMIT 1), (SELECT rev FROM b ORDER BY m LIMIT 1),
               (SELECT pts FROM b ORDER BY m DESC LIMIT 1), (SELECT rev FROM b ORDER BY m DESC LIMIT 1)`);
      const [pts0, rev0, pts1, rev1] = r;
      const dropPts = 1 - pts1 / pts0;
      if (dropPts < 0.3) return { ok: false, why: `точек «Nettora» стало меньше лишь на ${(dropPts * 100).toFixed(0)}% — падения, о котором спрашивают, нет` };
      // Главное в вопросе — что выручка на точку при этом не упала, иначе
      // разложение «точки против объёма» перестаёт что-либо различать.
      const perPoint0 = rev0 / pts0;
      const perPoint1 = rev1 / pts1;
      if (perPoint1 <= perPoint0) return { ok: false, why: 'выручка на точку тоже упала — разложение «меньше точек или меньше берут» больше не даёт контраста' };
      return {
        ok: true,
        note: `точек ${pts0} → ${pts1} (−${(dropPts * 100).toFixed(0)}%), выручка на точку ${perPoint0.toFixed(0)} → ${perPoint1.toFixed(0)} (растёт)`,
      };
    },

    'q-chain-weight': () => {
      const rows = runSql(`
        SELECT c.chain_name, COUNT(DISTINCT c.customer_id) pts, SUM(s.revenue) rev
        FROM fact_sellout s JOIN dim_customer c ON c.customer_id = s.customer_id
        WHERE c.chain_name IN ('Bazario', 'Prima') GROUP BY c.chain_name`).rows;
      const wb = rows.find((r) => r[0] === 'Bazario');
      const dixy = rows.find((r) => r[0] === 'Prima');
      if (!wb || !dixy) return { ok: false, why: 'в данных больше нет сети Bazario или «Prima», а вопрос называет обе' };
      if (wb[1] !== 3 || dixy[1] !== 5) return { ok: false, why: `точек Bazario ${wb[1]} и «Prima» ${dixy[1]}, а в тексте вопроса три и пять` };
      if (!(wb[2] > dixy[2] * 3)) return { ok: false, why: 'выручка Bazario больше не превышает «Prima» втрое — парадокс «меньше точек, больше денег» исчез' };
      return { ok: true, note: `Bazario ${wb[1]} точки / ${Math.round(wb[2])}, «Prima» ${dixy[1]} точек / ${Math.round(dixy[2])}` };
    },

    'q-weeks-of-supply': () => {
      const rows = runSql(`
        WITH so AS (
          SELECT c.served_by_distributor_id d, SUM(s.units) / 26.0 weekly
          FROM fact_sellout s JOIN dim_customer c ON c.customer_id = s.customer_id
          WHERE s.week_start >= '2026-01-01' GROUP BY d),
        st AS (
          SELECT distributor_id d, SUM(units_on_hand) onhand FROM fact_stock
          WHERE month_start = (SELECT MAX(month_start) FROM fact_stock) GROUP BY d)
        SELECT dc.customer_name, st.onhand / so.weekly weeks FROM st
        JOIN so ON so.d = st.d JOIN dim_customer dc ON dc.customer_id = st.d
        ORDER BY weeks DESC`).rows;
      if (rows.length < 5) return { ok: false, why: `дистрибьюторов с остатком и продажами ${rows.length} — сравнивать не с чем` };
      const median = rows[Math.floor(rows.length / 2)][1];
      const ratio = rows[0][1] / median;
      if (ratio < 2.5) return { ok: false, why: `худший запас всего в ${ratio.toFixed(1)} раза выше медианы — «выбивается из общего ряда» больше не про кого` };
      return { ok: true, note: `${rows[0][0]}: ${rows[0][1].toFixed(1)} недели против медианных ${median.toFixed(1)}` };
    },

    'q-sellin-sellout': () => {
      const rows = runSql(`
        WITH si AS (SELECT strftime('%Y', month_start) || '-' || ((CAST(strftime('%m', month_start) AS INT) + 2) / 3) q, SUM(units) u FROM fact_sellin GROUP BY q),
             so AS (SELECT strftime('%Y', week_start) || '-' || ((CAST(strftime('%m', week_start) AS INT) + 2) / 3) q, SUM(units) u FROM fact_sellout GROUP BY q)
        SELECT si.q, 1.0 * si.u / so.u ratio FROM si JOIN so ON so.q = si.q ORDER BY ratio DESC`).rows;
      if (rows.length < 8) return { ok: false, why: `кварталов с обеими метриками ${rows.length} — ряда не выйдет` };
      const worst = rows[0];
      const rest = rows.slice(1);
      if (worst[1] < 1.15) return { ok: false, why: `максимальное расхождение отгрузки и полки ${worst[1].toFixed(2)} — квартала, где они разошлись, больше нет` };
      const restMax = Math.max(...rest.map((r) => r[1]));
      if (restMax > 1.12) return { ok: false, why: `остальные кварталы тоже разъехались (до ${restMax.toFixed(2)}) — искомый перестал быть единственным` };
      return { ok: true, note: `${worst[0]}: отгрузка / полка = ${worst[1].toFixed(2)} против ${restMax.toFixed(2)} в остальных` };
    },

    'q-promo-cost': () => {
      // Глубина скидки берётся ровно та, что названа в тексте (30%), а не
      // «самая глубокая»: у бренда есть и 33% (механика 2+1), и на первом
      // заходе проба сверяла именно её — то есть подтверждала не то, о чём
      // спрашивает вопрос. Числа в тексте закрепляются буквально, иначе
      // проверка зелёная, а человек смотрит на другую акцию.
      const rows = runSql(`
        SELECT pr.discount_pct, SUM(s.units) units, SUM(s.revenue) / SUM(s.units) per_unit
        FROM fact_sellout s JOIN dim_promo pr ON pr.promo_id = s.promo_id
        WHERE pr.brand = 'Milvara' GROUP BY pr.discount_pct`).rows;
      const deep = rows.find((r) => r[0] === 30);
      const shallow = rows.filter((r) => r[0] <= 10).sort((a, b) => b[1] - a[1])[0];
      if (!deep) return { ok: false, why: 'у «Milvara» больше нет акции со скидкой 30%, которую называет вопрос' };
      if (!shallow) return { ok: false, why: 'у «Milvara» не осталось акции с мелкой скидкой — сравнивать глубокую не с чем' };
      if (!(deep[1] > shallow[1] * 3)) return { ok: false, why: `глубокая скидка дала ${deep[1]} штук против ${shallow[1]} — «кратного роста в штуках» больше нет` };
      const base = one(`
        SELECT SUM(s.revenue) / SUM(s.units) FROM fact_sellout s
        JOIN dim_product p ON p.product_id = s.product_id
        WHERE p.brand = 'Milvara' AND s.promo_id IS NULL`)[0];
      // Порядок «глубокая < мелкая < без промо» и есть ответ на вопрос
      // «во что обошёлся объём»: каждая ступень скидки срезает выручку со штуки.
      if (!(deep[2] < shallow[2] && shallow[2] < base)) {
        return { ok: false, why: `выручка на штуку ${deep[2].toFixed(1)} / ${shallow[2].toFixed(1)} / ${base.toFixed(1)} — ступени «глубокая, мелкая, без промо» перестали идти по возрастанию` };
      }
      return { ok: true, note: `на штуку: ${deep[2].toFixed(1)} при 30%, ${shallow[2].toFixed(1)} при ${shallow[0]}%, ${base.toFixed(1)} без промо` };
    },

    'q-price-mix': () => {
      const rows = runSql(`
        SELECT c.channel, AVG(s.avg_price) price, COUNT(DISTINCT p.division) divisions
        FROM fact_sellout s JOIN dim_customer c ON c.customer_id = s.customer_id
        JOIN dim_product p ON p.product_id = s.product_id GROUP BY c.channel`).rows;
      const pharmacy = rows.find((r) => r[0] === 'pharmacy');
      const mt = rows.find((r) => r[0] === 'modern_trade');
      if (!pharmacy || !mt) return { ok: false, why: 'в данных нет канала pharmacy или modern_trade, о которых спрашивает вопрос' };
      const ratio = pharmacy[1] / mt[1];
      // «Почти вчетверо» стоит в тексте вопроса — это цитата числа, и она
      // закрепляется, а не проверяется на глаз.
      if (ratio < 3.4 || ratio > 4.6) return { ok: false, why: `аптека дороже сетей в ${ratio.toFixed(2)} раза, а вопрос говорит «почти вчетверо»` };
      // Разгадка вопроса — что в аптеке продаётся только один дивизион.
      if (pharmacy[2] !== 1) return { ok: false, why: `в аптечном канале теперь ${pharmacy[2]} дивизиона — разгадка «дело не в цене, а в ассортименте» пропала` };
      return { ok: true, note: `аптека ${pharmacy[1].toFixed(0)} против сетей ${mt[1].toFixed(0)} (в ${ratio.toFixed(2)} раза), в аптеке один дивизион` };
    },

    'q-target-hit': () => {
      const reps = one(`SELECT COUNT(DISTINCT rep_id) FROM fact_target WHERE month_start >= '2026-01-01'`)[0];
      if (reps !== 25) return { ok: false, why: `представителей с планом ${reps}, а вопрос называет 25` };
      const rows = runSql(`
        WITH f AS (
          SELECT c.rep_id, p.division, date(s.week_start, 'start of month') m, SUM(s.revenue) rev
          FROM fact_sellout s JOIN dim_customer c ON c.customer_id = s.customer_id
          JOIN dim_product p ON p.product_id = s.product_id GROUP BY c.rep_id, p.division, m)
        SELECT t.month_start, COUNT(*) plans, SUM(CASE WHEN f.rev >= t.target_revenue THEN 1 ELSE 0 END) hit
        FROM fact_target t LEFT JOIN f ON f.rep_id = t.rep_id AND f.division = t.division AND f.m = t.month_start
        WHERE t.month_start >= '2026-01-01' GROUP BY t.month_start ORDER BY t.month_start`).rows;
      const worstRate = Math.max(...rows.map((r) => r[2] / r[1]));
      // Суть вопроса — что план не выполняет подавляющее большинство и это
      // говорит о нормативе, а не о людях. Если план начнёт выполнять половина,
      // вывод перестанет следовать из данных.
      if (worstRate > 0.5) return { ok: false, why: `в лучший месяц план выполнили ${(worstRate * 100).toFixed(0)}% — перекос норматива исчез` };
      return { ok: true, note: `план выполняют от ${Math.min(...rows.map((r) => r[2]))} до ${Math.max(...rows.map((r) => r[2]))} из 25 в месяц` };
    },

    'q-per-capita': () => {
      const rows = runSql(`
        SELECT r.region_name, r.population, SUM(s.revenue) / r.population per_capita
        FROM fact_sellout s JOIN dim_customer c ON c.customer_id = s.customer_id
        JOIN dim_region r ON r.region_id = c.region_id GROUP BY r.region_id ORDER BY per_capita DESC`).rows;
      if (rows.length < 8) return { ok: false, why: `регионов с продажами ${rows.length} — рейтинг не построить` };
      const biggest = [...rows].sort((a, b) => b[1] - a[1])[0];
      const rank = rows.findIndex((r) => r[0] === biggest[0]) + 1;
      // Вопрос построен на том, что ожидание «крупнейшие регионы сверху»
      // не подтверждается. Если крупнейший однажды окажется в верхних строках,
      // спрашивать «предположите, почему складывается именно так» будет не о чем.
      if (rank <= rows.length / 2) return { ok: false, why: `самый населённый регион (${biggest[0]}) стоит ${rank}-м из ${rows.length} — контринтуитивности, ради которой вопрос написан, больше нет` };
      return { ok: true, note: `самый населённый регион (${biggest[0]}) — ${rank}-й из ${rows.length} по выручке на душу` };
    },

    'q-dirty-export': () => {
      const r = one(`
        SELECT (SELECT COUNT(*) FROM staging_raw_sellout) total,
               (SELECT COUNT(*) FROM staging_raw_sellout r LEFT JOIN dim_product p ON p.sku_code = r.sku_code WHERE p.sku_code IS NULL) unmatched,
               (SELECT COUNT(*) FROM staging_raw_sellout WHERE revenue LIKE '%,%') comma,
               (SELECT COUNT(*) FROM staging_raw_sellout WHERE sale_date LIKE '__.__.____') dotted,
               (SELECT COUNT(*) FROM staging_raw_sellout WHERE customer_name <> TRIM(customer_name)) padded`);
      const [total, unmatched, comma, dotted, padded] = r;
      if (!(unmatched > 0)) return { ok: false, why: 'выгрузка полностью сходится с dim_product — считать «сколько строк не находит пару» нечего' };
      if (!(comma > 0 && dotted > 0 && padded > 0)) return { ok: false, why: `грязь ушла из выгрузки: запятых ${comma}, дат через точку ${dotted}, строк с пробелами ${padded}` };
      /*
       * Ловушка вопроса — в том, что несовпадение объясняется регистром
       * и лечится приведением к нему, а не потерянными товарами. Проверяем
       * обе половины: строки без пары есть, и после UPPER их не остаётся.
       * Провал второй половины означал бы, что часть кодов не находит пару
       * по другой причине, — и «разберитесь почему» вело бы не туда.
       */
      const byUpper = one(`
        SELECT COUNT(*) FROM staging_raw_sellout r
        LEFT JOIN dim_product p ON UPPER(p.sku_code) = UPPER(r.sku_code) WHERE p.sku_code IS NULL`)[0];
      if (byUpper !== 0) return { ok: false, why: `после приведения регистра без пары остаются ${byUpper} строк — причина расхождения уже не только в регистре` };
      return { ok: true, note: `${unmatched} из ${total} строк не находят пару по регистру, после UPPER не остаётся ни одной` };
    },
  };

  const ids = questions.map((q) => q.id);
  if (new Set(ids).size !== ids.length) fail('sandbox', 'дублирующиеся id вопросов');

  for (const q of questions) {
    if (!GROUPS.has(q.group)) fail(q.id, `неизвестная группа «${q.group}»`);
    for (const table of q.tables) {
      if (!schemaTables.has(table)) fail(q.id, `вопрос отсылает к таблице «${table}», которой нет в schema.json`);
    }
    for (const locale of ['ru', 'en']) {
      const text = q[locale];
      if (!text?.title || !text?.question) fail(q.id, `нет заголовка или текста на локали ${locale}`);
      else if (text.question.length < 60) fail(q.id, `текст на ${locale} короче 60 символов — это заголовок, а не постановка задачи`);
    }
    // Таблицы вопроса должны хотя бы упоминаться в его пробе: иначе проба
    // проверяет одно, а человека посылают смотреть в другое место.
    const probe = probes[q.id];
    if (!probe) {
      fail(q.id, 'у вопроса нет пробы в verify-content.mjs — некому подтвердить, что ответ на него в данных есть');
      continue;
    }
    const res = probe();
    if (!res.ok) fail(q.id, res.why);
    else console.log(`  ok   ${q.id}: ${res.note}`);
  }

  for (const id of Object.keys(probes)) {
    if (!ids.includes(id)) fail('sandbox', `проба «${id}» не соответствует ни одному вопросу — вопрос удалили, а проверку забыли`);
  }

  if (!failed) console.log(`  ok   песочница: ${questions.length} вопросов, у каждого проба на датасете`);
}

// --- Песочница: готовые запросы (src/content/recipes.json).
//
// Рецепт обещает больше, чем вопрос: не «ответ на это в данных есть»,
// а «вот рабочий код, вставьте и запускайте». Обещание проверяется
// единственным честным способом — код выполняется теми же исполнителями,
// что и эталоны заданий, и обязан вернуть непустой результат. Рецепт,
// падающий с ошибкой, хуже отсутствующего: человек берёт его как опору
// и первым делом отлаживает чужую опечатку.
//
// Второе обещание — «то же самое на другом языке»: у рецепта два варианта
// кода, SQL и pandas, и они обязаны дать один результат. Это тот же довод,
// по которому сверяется карточка сравнения инструментов: эталона мы не
// знаем и не обязаны знать, важно, что два разных движка на одних данных
// приходят к одному ответу.
//
// Третье — перевод. Код зависит от локали, потому что комментарии внутри
// него и есть подсказка про ручки (см. шапку content/recipes.ts). Но
// **переводу дозволены только комментарии**: строки кода без них обязаны
// совпасть пословно. Отсюда экономия, ради которой правило и заведено, —
// прогонять достаточно одну локаль, а не обе. Без этой сверки английский
// рецепт был бы единственным кодом в приложении, который никто не выполнял.
{
  const { recipes } = JSON.parse(readFileSync(path.join(root, 'src', 'content', 'recipes.json'), 'utf8'));
  const GROUPS = new Set(['slice', 'trend', 'compare', 'join', 'quality']);
  /** Комментарий целой строкой — единственная форма, в которой рецепту позволена проза. */
  const commentLine = (line, env) => (env === 'sql' ? /^\s*--/.test(line) : /^\s*#/.test(line));
  const codeOnly = (text, env) => text.split('\n').filter((l) => !commentLine(l, env)).join('\n');

  const ids = recipes.map((r) => r.id);
  if (new Set(ids).size !== ids.length) fail('recipes', 'дублирующиеся id рецептов');

  for (const r of recipes) {
    if (!GROUPS.has(r.group)) fail(r.id, `неизвестная группа «${r.group}»`);
    for (const table of r.tables) {
      if (!schemaTableNames.has(table)) fail(r.id, `рецепт отсылает к таблице «${table}», которой нет в schema.json`);
    }
    for (const locale of ['ru', 'en']) {
      const text = r[locale];
      if (!text?.title || !text?.intent || !text?.pitfall) fail(r.id, `нет заголовка, задачи или ловушки на локали ${locale}`);
      if (!Array.isArray(text?.knobs) || text.knobs.length < 2) fail(r.id, `на локали ${locale} меньше двух ручек — рецепт без ручек это готовый ответ, а не заготовка`);
    }

    for (const env of ['sql', 'python']) {
      const ru = r.code?.[env]?.ru;
      const en = r.code?.[env]?.en;
      if (typeof ru !== 'string' || typeof en !== 'string') {
        fail(r.id, `нет кода ${env} на обеих локалях`);
        continue;
      }
      // Перевод меняет комментарии и только их.
      if (codeOnly(ru, env) !== codeOnly(en, env)) {
        fail(r.id, `${env}: перевод изменил не только комментарии — сам код обязан совпасть пословно`);
      }
      // Кириллица в непрокомментированной строке означает, что проза
      // уехала в сам запрос, и английский рецепт покажет русский текст.
      for (const line of en.split('\n')) {
        if (!commentLine(line, env) && /[А-Яа-яЁё]/.test(line)) fail(r.id, `${env}: кириллица в строке кода «${line.trim()}»`);
      }
      // Ручки обязаны быть названы и внутри кода: панель остаётся на экране,
      // а работать человек будет в редакторе.
      const comments = ru.split('\n').filter((l) => commentLine(l, env));
      if (comments.length < 2) fail(r.id, `${env}: меньше двух строк комментария — в редакторе рецепт останется без подсказки про ручки`);
      for (const line of ru.concat('\n', en).split('\n')) {
        // 48 знаков — не вкусовщина: в редакторе на 375px помещается 37
        // (замер шириной textarea.sql делённой на ширину знака моноширинным
        // шрифтом), перенос по словам там мягкий, и строка до 48 знаков
        // разрывается ровно один раз. Всё, что длиннее, на телефоне
        // становится тремя строками и перестаёт читаться отступами.
        if (line.length > 48) fail(r.id, `${env}: строка ${line.length} знаков — «${line.trim().slice(0, 30)}…» на телефоне разорвётся больше одного раза`);
      }
    }
  }

  // Исполнение. Прогоняется русская локаль: английская уже сверена с ней
  // построчно выше, и разойтись они могут только комментарием.
  for (const r of recipes) {
    let a = null;
    let b = null;
    try {
      a = runSql(r.code.sql.ru);
    } catch (e) {
      fail(r.id, `sql не выполняется: ${e.message}`);
    }
    try {
      b = await runPython(r.code.python.ru);
    } catch (e) {
      fail(r.id, `pandas не выполняется: ${e.message}`);
    }
    if (!a || !b) continue;
    if (!a.rows.length) fail(r.id, 'sql вернул пустой результат — рецепту нечего показать');
    if (!b.rows.length) fail(r.id, 'pandas вернул пустой результат — рецепту нечего показать');
    if (r.match === false) {
      if (!r.matchWhy) fail(r.id, 'match: false без matchWhy — расхождение движков обязано быть объяснено, а не просто разрешено');
      else console.log(`  ok   ${r.id}: сверка движков отключена намеренно — ${r.matchWhy}`);
      continue;
    }
    if (a.rows.length !== b.rows.length) {
      fail(r.id, `строк не поровну: sql ${a.rows.length}, pandas ${b.rows.length}`);
      continue;
    }
    if (a.columns.join(',') !== b.columns.join(',')) {
      fail(r.id, `колонки разошлись: sql [${a.columns.join(', ')}], pandas [${b.columns.join(', ')}]`);
      continue;
    }
    let mismatch = null;
    for (let i = 0; i < a.rows.length && !mismatch; i++) {
      for (let j = 0; j < a.columns.length; j++) {
        const x = a.rows[i][j];
        const y = b.rows[i][j];
        // «Нет значения» два движка пишут по-разному: SQL отдаёт NULL,
        // pandas — NaN, который в JSON превращается в пропущенное поле.
        // Это одно и то же утверждение, и разводить их значило бы ловить
        // разницу форматов вместо разницы ответов.
        const empty = (v) => v === null || v === undefined || (typeof v === 'number' && Number.isNaN(v));
        if (empty(x) && empty(y)) continue;
        // Допуск в единицу — не небрежность: сумма float складывается
        // движками в разном порядке, и расхождение в последнем разряде
        // говорит о порядке сложения, а не о разной цифре.
        const same = typeof x === 'number' && typeof y === 'number' ? Math.abs(x - y) <= 1 : x === y;
        if (!same) mismatch = `строка ${i + 1}, колонка ${a.columns[j]}: sql «${x}», pandas «${y}»`;
      }
    }
    if (mismatch) fail(r.id, `sql и pandas дали разное — ${mismatch}`);
    else console.log(`  ok   ${r.id}: sql и pandas сходятся (${a.rows.length} строк, колонки ${a.columns.join(', ')})`);
  }

  if (!failed) console.log(`  ok   песочница: ${recipes.length} готовых запросов, каждый выполнен обоими исполнителями`);
}

// --- Онбординг: один вопрос — три ответа (src/content/tools-compare.json).
//
// Карточка на экране «С чего начать» показывает новичку один и тот же вопрос,
// решённый в SQL, в pandas и мерой DAX. Утверждение карточки сформулировано
// прямо в её тексте: данные одни, инструменты разные, **ответы обязаны
// сойтись**. Здесь оно и проверяется — единственным честным способом:
// оба исполнимых фрагмента прогоняются теми же исполнителями, что и эталоны
// заданий, и результаты сверяются между собой.
//
// Без этого блока три фрагмента были бы единственным местом в приложении,
// где код живёт на честном слове. Эталон задания падает вместе с базой,
// число в разборе сверяется с датасетом, вопрос песочницы подтверждается
// пробой — а код, показанный на первом экране, тихо протух бы при первой
// правке генератора, и именно у того читателя, которому не с чем сверить.
//
// **Суть проверки — что два разных движка на одних данных приходят к одному.**
// Сначала у карточки не было и записанного результата: девять брендов в JSON
// казались третьим источником правды рядом с датасетом. С 2026-10-12 результат
// показан на экране общей таблицей под двумя фрагментами, и потому лежит
// в `result` — но не источником, а снимком, прижатым к обоим движкам тем же
// способом, что числа окна задания на главной (showcase.json): разойдись
// снимок с базой хоть в одной ячейке, сборка упадёт, а не человек прочитает
// таблицу, которую запрос над ней уже не возвращает.
//
// У DAX исполнителя нет и не будет — движок закрытый, в браузер не переносится.
// Проверяется ровно это: фрагмент помечен runnable: false и сам говорит,
// почему. Асимметрия названа вслух в тексте карточки, а не оставлена
// читателю в качестве упражнения.
{
  const compare = JSON.parse(readFileSync(path.join(root, 'src', 'content', 'tools-compare.json'), 'utf8'));
  const byTrack = new Map(compare.answers.map((a) => [a.track, a]));

  for (const locale of ['ru', 'en']) {
    if (!compare.question?.[locale]) fail('tools-compare', `нет текста вопроса на локали ${locale}`);
  }
  for (const a of compare.answers) {
    for (const locale of ['ru', 'en']) {
      if (!a.note?.[locale]) fail('tools-compare', `${a.track}: нет пояснения на локали ${locale}`);
    }
    // Пояснения локализованы, а `code` — одна строка на обе локали, и это
    // честно ровно до тех пор, пока в нём нет естественного языка. Проверка
    // появилась по следу реального дефекта: DAX-фрагмент нёс три строки
    // русских комментариев, и в английской локали карточка показывала
    // английский заголовок, английский вопрос, английское пояснение —
    // и русский код между ними. Комментарий в коде здесь вдобавок всегда
    // дубль: то, что он объясняет, объясняет и `note` под блоком.
    if (/[А-Яа-яЁё]/.test(a.code)) {
      fail(
        'tools-compare',
        `${a.track}: в коде есть кириллица — этот текст не переводится (code один на обе локали), объяснению место в note`
      );
    }
  }

  const sqlAnswer = byTrack.get('sql');
  const pyAnswer = byTrack.get('python');
  const daxAnswer = byTrack.get('model');

  if (!sqlAnswer?.runnable || !pyAnswer?.runnable) {
    fail('tools-compare', 'ответы sql и python обязаны быть исполнимыми — иначе сверять между собой нечего');
  } else {
    const a = runSql(sqlAnswer.code);
    const b = await runPython(pyAnswer.code);
    if (!a.rows.length) fail('tools-compare', 'sql-фрагмент вернул пустоту');
    else if (a.rows.length !== b.rows.length) {
      fail('tools-compare', `строк не поровну: sql ${a.rows.length}, pandas ${b.rows.length}`);
    } else if (a.columns.length !== b.columns.length) {
      fail('tools-compare', `колонок не поровну: sql ${a.columns.join(', ')}, pandas ${b.columns.join(', ')}`);
    } else {
      // Сверка по порядку: оба фрагмента сортируют явно, и порядок строк —
      // часть ответа на вопрос («от большего к меньшему»). Допуск в рубль —
      // не небрежность: сумма float складывается движками в разном порядке,
      // и расхождение в последнем разряде говорит о порядке сложения,
      // а не о разной цифре. Всё, что больше, — уже разные ответы.
      let mismatch = null;
      for (let i = 0; i < a.rows.length && !mismatch; i++) {
        for (let j = 0; j < a.columns.length; j++) {
          const x = a.rows[i][j];
          const y = b.rows[i][j];
          const same = typeof x === 'number' && typeof y === 'number' ? Math.abs(x - y) <= 1 : x === y;
          if (!same) mismatch = `строка ${i + 1}, колонка ${a.columns[j]}: sql «${x}», pandas «${y}»`;
        }
      }
      if (mismatch) fail('tools-compare', `ответы разошлись — ${mismatch}`);
      else {
        console.log(
          `  ok   онбординг: sql и pandas на одном вопросе дают одно и то же (${a.rows.length} строк, колонки ${a.columns.join(', ')})`
        );
      }

      // Таблица на экране — снимок `result`. Сверяется с sql точно: оба
      // округлены одним ROUND, и расхождение здесь значит, что база
      // поменялась, а таблица осталась прежней.
      const shown = compare.result;
      if (!shown?.rows?.length) fail('tools-compare', 'нет result — таблице под фрагментами нечего показывать');
      else if (JSON.stringify(shown.columns) !== JSON.stringify(a.columns)) {
        fail('tools-compare', `колонки result (${shown.columns}) не те, что вернул sql (${a.columns})`);
      } else if (JSON.stringify(shown.rows) !== JSON.stringify(a.rows)) {
        fail('tools-compare', 'result разошёлся с тем, что сейчас возвращает sql-фрагмент: пересчитать снимок');
      } else {
        console.log(`  ok   онбординг: таблица на экране совпадает с ответом обоих движков (${shown.rows.length} строк)`);
      }
    }
  }

  // Потолок длины строки кода. На широком экране три фрагмента стоят
  // в три колонки по ~300px, а код здесь листается вбок, а не переносится
  // (см. .compare-item pre.sql-block в styles.css). Строка длиннее уезжает
  // за край, и сравнение форм превращается в сравнение полос прокрутки.
  // 36 знаков моноширинного 12px — ширина колонки за вычетом полей блока.
  const COMPARE_LINE_MAX = 36;
  for (const ans of compare.answers) {
    const long = ans.code.split('\n').filter((l) => l.length > COMPARE_LINE_MAX);
    if (long.length) {
      fail('tools-compare', `${ans.track}: строка кода длиннее ${COMPARE_LINE_MAX} знаков — «${long[0]}»`);
    }
  }

  if (daxAnswer?.runnable !== false) {
    fail('tools-compare', 'фрагмент DAX помечен исполнимым, хотя движка DAX не существует ни в браузере, ни в гейте');
  } else if (!/DAX/.test(daxAnswer.note.ru) && !/DAX/.test(daxAnswer.note.en)) {
    // Непроверяемый фрагмент обязан сам сказать, что он непроверяемый:
    // иначе читатель, привыкший к «здесь всё выполняется», решит, что
    // и эта формула прогнана по данным.
    fail('tools-compare', 'пояснение к DAX не называет причину, по которой его нельзя выполнить');
  } else {
    console.log('  ok   онбординг: фрагмент DAX помечен неисполнимым и объясняет почему');
  }
}

// --- Переводы на английский: параллельные файлы `<pack>.en.json`
// и `<lessons>.en.json` (см. PackTranslation/LessonTranslation в content/types.ts).
// Перевод накладывается на русский пак по id в рантайме (content/index.ts,
// applyTranslation) — здесь не пересчитывается сам мёрдж, а ловится то же,
// что ловит validateTranslation() в рантайме, но на этапе сборки, без запуска
// приложения: перевод, ссылающийся на несуществующий id, или расходящееся
// число вариантов predict-задания.
/**
 * Технические якоря перевода — имена функций, таблиц и колонок.
 *
 * Гейт выше сверяет **число** вариантов, а не то, что переведён тот самый
 * текст. Дважды оказалось, что не тот: у `mdl-041` первый вариант ответа
 * (он же верный) и обе подсказки говорили про `SUMX` и перебор
 * `fact_sellout`, а русское задание — про переход контекста у `FILTER`;
 * у `mdl-028` подсказка спрашивала про регион отгрузки вместо связи
 * двух колонок дат. Англоязычный ученик видел бессмысленный «верный» ответ,
 * и заметить это можно было только чтением обоих файлов подряд.
 *
 * Признак, который работает без знания языка: **идентификаторы перевод
 * не меняет.** `CALCULATE`, `fact_sellout`, `np.where` обязаны пережить
 * перевод; если из русского предложения они исчезли, переведено другое
 * предложение. Числа в сверку не входят намеренно — их запись зависит
 * от локали (126 911 191 против 126,911,191), а сами значения держатся
 * блоками сверки с датасетом выше.
 *
 * Сверка односторонняя (что было в RU и пропало в EN): английский текст
 * законно называет вещи, которых в русском нет, — «SKUs», «CTEs» во
 * множественном числе, раскрытые аббревиатуры. Замер до постановки:
 * 2083 пары, ноль ложных срабатываний.
 */
const anchorsOf = (s) =>
  [...s.matchAll(/\b[A-Z]{3,}s?\b|\b[a-z]+(?:_[a-z0-9]+)+\b|\b[a-z]+\.[a-z_]+\b/g)].map((m) =>
    m[0].replace(/([A-Z])s$/, '$1')
  );

function lostAnchors(ru, en) {
  if (typeof ru !== 'string' || typeof en !== 'string') return [];
  const present = anchorsOf(en);
  return [...new Set(anchorsOf(ru).filter((a) => !present.includes(a)))];
}

/** Поля, где перевод идёт предложение в предложение и сопоставим позиционно. */
function translationPairs(orig, tr) {
  const pairs = [];
  (tr.options ?? []).forEach((o, i) => {
    pairs.push([`варианте ${i + 1}`, orig.options?.[i]?.label, o.label]);
    pairs.push([`разборе варианта ${i + 1}`, orig.options?.[i]?.why, o.why]);
  });
  (tr.items ?? []).forEach((o, i) => {
    pairs.push([`пункте ${i + 1}`, orig.items?.[i]?.label, o.label]);
    pairs.push([`разборе пункта ${i + 1}`, orig.items?.[i]?.why, o.why]);
  });
  (tr.hints ?? []).forEach((h, i) => pairs.push([`подсказке ${i + 1}`, orig.hints?.[i], h]));
  (tr.steps ?? []).forEach((st, i) => {
    const os = orig.steps?.[i];
    if (st.question) pairs.push([`вопросе шага ${i + 1}`, os?.question, st.question]);
    if (st.goal) pairs.push([`постановке шага ${i + 1}`, os?.goal, st.goal]);
    (st.hints ?? []).forEach((h, k) => pairs.push([`подсказке ${k + 1} шага ${i + 1}`, os?.hints?.[k], h]));
    (st.options ?? []).forEach((o, k) => {
      pairs.push([`варианте ${k + 1} шага ${i + 1}`, os?.options?.[k]?.label, o.label]);
      pairs.push([`разборе варианта ${k + 1} шага ${i + 1}`, os?.options?.[k]?.why, o.why]);
    });
    (st.items ?? []).forEach((o, k) => {
      pairs.push([`пункте ${k + 1} шага ${i + 1}`, os?.items?.[k]?.label, o.label]);
      pairs.push([`разборе пункта ${k + 1} шага ${i + 1}`, os?.items?.[k]?.why, o.why]);
    });
  });
  if (tr.predictQuestion) pairs.push(['вопросе', orig.predictQuestion, tr.predictQuestion]);
  if (tr.orderQuestion) pairs.push(['вопросе', orig.orderQuestion, tr.orderQuestion]);
  if (tr.explain) pairs.push(['разборе', orig.explain, tr.explain]);
  return pairs;
}

{
  const checkPackTranslation = (packId) => {
    const enPath = path.join(root, 'src', 'content', 'packs', `${packId}.en.json`);
    if (!existsSync(enPath)) return;
    const pack = readPack(packId);
    const tr = JSON.parse(readFileSync(enPath, 'utf8'));
    const skillIds = new Set(pack.skills.map((s) => s.id));
    const taskById = new Map(pack.tasks.map((t) => [t.id, t]));
    let ok = true;
    checkMilestones(pack, tr.tierMilestones, tr.tierNames, `${packId}.en`);
    for (const s of tr.skills ?? []) {
      if (!skillIds.has(s.id)) {
        fail(`${packId}.en`, `скилл перевода ${s.id} не существует в паке ${packId}`);
        ok = false;
      }
    }
    for (const t of tr.tasks ?? []) {
      const orig = taskById.get(t.id);
      if (!orig) {
        fail(`${packId}.en`, `задание перевода ${t.id} не существует в паке ${packId}`);
        ok = false;
        continue;
      }
      if (t.options && (orig.options ?? []).length !== t.options.length) {
        fail(`${packId}.en`, `у задания ${t.id} ${t.options.length} переведённых вариантов вместо ${(orig.options ?? []).length}`);
        ok = false;
      }
      if (t.waveItems && (orig.waveItems ?? []).length !== t.waveItems.length) {
        fail(`${packId}.en`, `у задания ${t.id} ${t.waveItems.length} переведённых карточек вместо ${(orig.waveItems ?? []).length}`);
        ok = false;
      }
      if (t.items && (orig.items ?? []).length !== t.items.length) {
        fail(`${packId}.en`, `у задания ${t.id} ${t.items.length} переведённых пунктов вместо ${(orig.items ?? []).length}`);
        ok = false;
      }
      if (t.steps && (orig.steps ?? []).length !== t.steps.length) {
        fail(`${packId}.en`, `у задания ${t.id} ${t.steps.length} переведённых шагов вместо ${(orig.steps ?? []).length}`);
        ok = false;
      }
      // Ловушки расчётного шага: так же строго, как у задания ниже — русское
      // объяснение под английским интерфейсом ничего не ломает, а значит, молчит.
      (orig.steps ?? []).forEach((os, i) => {
        if (os.kind !== 'compute') return;
        const have = (t.steps?.[i]?.traps ?? []).length;
        if ((os.traps ?? []).length !== have) {
          fail(`${packId}.en`, `у задания ${t.id} на шаге ${i + 1} ${have} переведённых ловушек вместо ${(os.traps ?? []).length}`);
          ok = false;
        }
      });
      // Строже, чем у вариантов: непереведённая ловушка не ломает загрузку,
      // а молча показывает английскому интерфейсу русское объяснение.
      if ((orig.traps ?? []).length !== (t.traps ?? []).length) {
        fail(`${packId}.en`, `у задания ${t.id} ${(t.traps ?? []).length} переведённых ловушек вместо ${(orig.traps ?? []).length}`);
        ok = false;
      }
      const ruHints = orig.blankHints ?? [];
      const enHints = t.blankHints ?? [];
      if (ruHints.some(Boolean) || enHints.length) {
        const same =
          ruHints.length === enHints.length && ruHints.every((h, i) => Boolean(h) === Boolean(enHints[i]));
        if (!same) {
          fail(`${packId}.en`, `у задания ${t.id} blankHints перевода не повторяют по позициям русские (какие пропуски подписаны, а какие нет)`);
          ok = false;
        }
      }
      for (const [where, ru, en] of translationPairs(orig, t)) {
        const lost = lostAnchors(ru, en);
        if (!lost.length) continue;
        fail(`${packId}.en`, `у задания ${t.id} в ${where} перевод потерял ${lost.join(', ')} — похоже, переведён не тот текст`);
        ok = false;
      }
    }
    if (ok) {
      console.log(
        `  ok   ${packId}.en: перевод покрывает ${(tr.skills ?? []).length} из ${pack.skills.length} скиллов и ${(tr.tasks ?? []).length} из ${pack.tasks.length} заданий, все id существуют`
      );
    }
  };

  const checkLessonsTranslation = (lessonsFileId) => {
    const enPath = path.join(root, 'src', 'content', 'packs', `${lessonsFileId}.en.json`);
    if (!existsSync(enPath)) return;
    const { lessons } = JSON.parse(readFileSync(path.join(root, 'src', 'content', 'packs', `${lessonsFileId}.json`), 'utf8'));
    const { lessons: lessonsEn } = JSON.parse(readFileSync(enPath, 'utf8'));
    const skillIds = new Set(lessons.map((l) => l.skill));
    const bySkill = new Map(lessons.map((l) => [l.skill, l]));
    let ok = true;
    for (const l of lessonsEn) {
      if (!skillIds.has(l.skill)) {
        fail(`${lessonsFileId}.en`, `перевод карточки ссылается на несуществующий скилл ${l.skill}`);
        ok = false;
        continue;
      }
      // `example` и `wrong` необязательны в LessonTranslation: у sql и python
      // это исполнимый код, и переводить там нечего, у model и domain — проза
      // сценария, и она переведена. Условие то же, что у кодовых полей задания
      // (checkCodeLocaleNeutral): поле, оставленное без перевода, показывается
      // англичанину как есть — значит естественного языка в нём быть не может.
      // Проверяется не «переведи всё», а «не переводишь — держи нейтральным».
      const ru = bySkill.get(l.skill);
      for (const field of ['example', 'wrong']) {
        if (l[field] !== undefined) continue;
        if (/[А-Яа-яЁё]/.test(ru[field] ?? '')) {
          fail(`${lessonsFileId}.en`, `у карточки ${l.skill} поле ${field} без перевода, но с кириллицей — англичанин увидит русский текст`);
          ok = false;
        }
      }
    }
    if (ok) console.log(`  ok   ${lessonsFileId}.en: перевод покрывает ${lessonsEn.length} из ${lessons.length} карточек, все id существуют`);
  };

  // Список файлов перевода берётся с диска, а не задаётся руками. Захардкоженный
  // список уже один раз промолчал: `model-lessons.en.json` появился, а в перечне
  // его не было — гейт четыре карточки tier 4 просто не проверял и отрапортовал
  // «в порядке». Тот же класс дефекта, что «новый трек надо подключать к плееру
  // вручную»: пропуск не виден, потому что проверка не падает, а исчезает.
  const packsDir = path.join(root, 'src', 'content', 'packs');
  const enFiles = readdirSync(packsDir).filter((f) => f.endsWith('.en.json'));
  for (const f of enFiles) {
    const id = f.replace(/\.en\.json$/, '');
    if (id.endsWith('-lessons')) checkLessonsTranslation(id);
    else checkPackTranslation(id);
  }
  console.log(`  ok   файлов перевода на диске: ${enFiles.length}, все проверены`);
}

// --- Обзор недели на брифе и итог недели называют приёмы одинаково.
/**
 * «К субботе вы сможете» в понедельник и «Что теперь умеете» в субботу
 * обещают и подводят итог одним и тем же списком, и совпадать им должно
 * дословно: название приёма и строка синтаксиса рядом. Проверять совпадение
 * готовых строк нечем без браузера, поэтому проверяется причина: обе стороны
 * берут строки из одного места (weekSkillLines и skillConstruct в
 * StoryWeekSummary.tsx), и ни одна не собирает строку синтаксиса у себя.
 */
{
  const ui = (name) => readFileSync(path.join(root, 'src', 'ui', name), 'utf8');
  const brief = ui('StoryMode.tsx');
  const summary = ui('StoryWeekSummary.tsx');
  const inlineForm = /\.form\?*\.split\(/;
  const shared =
    /weekSkillLines\(/.test(brief) &&
    /skillConstruct\(/.test(summary) &&
    !inlineForm.test(brief) &&
    (summary.match(new RegExp(inlineForm.source, 'g')) ?? []).length === 1; // единственное место — сам skillConstruct
  if (shared) console.log('  ok   обзор недели и итог недели берут приёмы и синтаксис из одного места');
  else {
    fail(
      'week-preview',
      'обзор недели (StoryMode.tsx) и итог недели (StoryWeekSummary.tsx) обязаны брать название приёма и строку синтаксиса из weekSkillLines/skillConstruct, а не собирать их у себя: иначе понедельник обещает одно, а суббота подводит итог другими словами'
    );
  }
}

// --- Порядок слов панели вставки отражает, что задания просят чаще.
/**
 * Панель показывает без прокрутки первые PANEL_VISIBLE_WORDS слов, остальные —
 * за прокруткой. Порядок постоянный (SQL_PANEL_ORDER), уровень только
 * фильтрует, поэтому «стоит на виду» решает одно: место в списке. Правило:
 * слово за пределами видимой части не может встречаться в эталонах write и fill
 * чаще, чем любое слово внутри неё. Так JOIN и ON лежали в четвёртом ряду
 * (sql-098), пока на виду стояли OR (2 эталона из 67) и LIMIT (3).
 *
 * Не «каждое слово эталона среди первых N»: эталонов с ROUND, BETWEEN, CASE,
 * WITH, OVER много, и в три ряда они все не влезут. Прокрутка законна для
 * редких слов, а не для частых. Частота считается по всем заданиям разом:
 * уровень задания слово уже не двигает.
 */
{
  const sqlPack = JSON.parse(readFileSync(path.join(root, 'src', 'content', 'packs', 'sql-core.json'), 'utf8'));
  const solutions = sqlPack.tasks
    .filter((t) => (t.mode === 'write' || t.mode === 'fill') && t.solution)
    .map((t) => t.solution.toUpperCase().replace(/'[^']*'/g, "''"));
  const escapeRe = (x) => x.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const usage = (kw) => {
    const re = new RegExp(`${/^[A-Z]/.test(kw) ? '\\b' : ''}${escapeRe(kw)}${/[A-Z]$/.test(kw) ? '\\b' : ''}`);
    return solutions.filter((sol) => re.test(sol)).length;
  };
  const counted = SQL_PANEL_ORDER.map((kw, i) => ({ kw, i, n: usage(kw) }));
  const inside = counted.slice(0, PANEL_VISIBLE_WORDS);
  const floor = inside.reduce((m, x) => (x.n < m.n ? x : m));
  const above = counted.slice(PANEL_VISIBLE_WORDS).filter((x) => x.n > floor.n + PANEL_ORDER_NOISE);
  if (above.length) {
    fail(
      'panel-order',
      `за прокруткой стоят слова, которые просят чаще, чем «${floor.kw}» на виду (${floor.n}): ${above
        .map((x) => `«${x.kw}» (место ${x.i + 1}, ${x.n})`)
        .join(', ')}`
    );
  } else {
    console.log(
      `  ok   порядок панели: на виду ${PANEL_VISIBLE_WORDS} слов, самое редкое из них «${floor.kw}» (${floor.n} из ${solutions.length}), за прокруткой чаще не просят`
    );
  }
}

// --- Ссылки на задания по внутреннему id в тексте, который читает человек.
/**
 * `sql-025` и подобное — адрес внутри пака, а не имя, которое где-нибудь
 * показано. На экране задания видны уровень, название навыка, режим
 * и заголовок; идентификатора нет нигде, включая адресную строку. Поэтому
 * фраза «сравните это с sql-024» для читателя не разрешается ни во что:
 * он не может ни узнать это задание, ни открыть его. Замер до постановки
 * гейта — 130 таких мест в паках обеих локалей.
 *
 * Чинится это описанием словами: «в задании про цену со скидкой». Описание
 * переживает и перенумерацию, и перевод, а id не переживает даже вставку
 * одного задания в середину пачки.
 *
 * Запрет действует только на поля, которые попадают на экран. Внутренние
 * комментарии в `.ts`, ROADMAP и сам ключ `id` под него не подпадают
 * намеренно: там id — это адрес по назначению, и он полезен.
 */
{
  const HUMAN_FIELDS = new Set([
    'brief',
    'goal',
    'hints',
    'explain',
    'predictQuestion',
    'orderQuestion',
    'question',
    'label',
    'why',
    'wrongWhy',
    'reads',
    'selfCheck',
    'summary',
  ]);
  const TASK_REF = /\b(?:sql|py|dom|mdl)-\d{3}\b/;
  const packsDir = path.join(root, 'src', 'content', 'packs');
  const files = readdirSync(packsDir).filter((f) => f.endsWith('.json'));

  /*
   * Id навыков (py-index, sql-fanout…) под шаблон заданий не попадают —
   * у них нет \d{3} на конце. Строить для них отдельный общий шаблон вида
   * [a-z]+-[a-z-]+ нельзя: он поймает случайные дефисные слова вроде e-com,
   * которые id не являются. Вместо этого собираем настоящий список id
   * из ru-паков (id навыка одинаков в обеих локалях) и ищем целым словом.
   */
  const skillIds = new Set();
  for (const file of files) {
    if (file.endsWith('.en.json')) continue;
    const pack = JSON.parse(readFileSync(path.join(packsDir, file), 'utf8'));
    for (const s of pack.skills ?? []) skillIds.add(s.id);
  }
  const SKILL_REF = new RegExp(
    `\\b(?:${[...skillIds].map((id) => id.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('|')})\\b`
  );

  let hits = 0;
  let scanned = 0;
  for (const file of files) {
    const walk = (node, key, where) => {
      if (typeof node === 'string') {
        if (!HUMAN_FIELDS.has(key)) return;
        scanned++;
        const m = node.match(TASK_REF) ?? node.match(SKILL_REF);
        if (m) {
          fail(file, `${where} поле ${key} ссылается на «${m[0]}» — читателю этот id нигде не показан, нужно описание словами`);
          hits++;
        }
        return;
      }
      if (Array.isArray(node)) return node.forEach((v, i) => walk(v, key, `${where}[${i}]`));
      if (node && typeof node === 'object') {
        const self = node.id ?? node.skill;
        const next = typeof self === 'string' ? `${self}:` : where;
        for (const [k, v] of Object.entries(node)) walk(v, k, next);
      }
    };
    walk(JSON.parse(readFileSync(path.join(packsDir, file), 'utf8')), null, `${file}:`);
  }
  if (!hits) console.log(`  ok   ссылок на задания по id в видимом тексте нет: ${scanned} полей в ${files.length} паках`);
}

// --- Позиционные отсылки («в предыдущем задании», «см. следующее») и персонажи
// кампании в общем пуле свободного режима.
/**
 * «Как в отборе накануне», «см. следующее задание», Аоки-сан, «пятничный
 * запрос» — верны только при одном конкретном порядке или только внутри
 * кампании. Свободный режим задания перемешивает (interleave), повторяет
 * по SRS и после правок порядка ставит по-другому — такая отсылка для
 * читателя не разрешается ни во что.
 *
 * Чинится тем же способом, что и ссылки по id: описанием по содержанию
 * («как при отборе товаров бренда») или самим фактом/выводом с числом.
 * Отсылки по содержанию от порядка не зависят и гейтом не ловятся.
 *
 * storymode.ts не проверяется: там персонажи и день недели — законная
 * часть кампании, а не текст свободного режима.
 */
{
  const HUMAN_FIELDS = new Set([
    'brief',
    'goal',
    'hints',
    'explain',
    'predictQuestion',
    'orderQuestion',
    'question',
    'label',
    'why',
    'wrongWhy',
    'reads',
    'selfCheck',
    'summary',
  ]);
  const RU_POSITIONAL = /(предыдущ|прошл|следующ)\S*\s+задани|задании\s+этого\s+навыка|Аоки|Мори-сан|Ито-сан|Танака-сан|пятничн/i;
  // Tanaka сужен до формы «-san»: в domain-core «Sakura Tanaka» — обычный
  // представитель из датасета, а не персонаж кампании (тот встречается
  // только как «Tanaka san» в storymode.ts) — первый прогон гейта поймал
  // это как ложное срабатывание.
  const EN_POSITIONAL = /\b(previous|next|last|preceding)\s+(task|exercise)\b|\bAoki\b|\bMori\b|\bIto[- ]san\b|\bTanaka[- ]san\b/i;
  const packsDir = path.join(root, 'src', 'content', 'packs');
  const files = readdirSync(packsDir).filter((f) => f.endsWith('.json'));

  let hits = 0;
  let scanned = 0;
  for (const file of files) {
    const pattern = file.endsWith('.en.json') ? EN_POSITIONAL : RU_POSITIONAL;
    const walk = (node, key, where) => {
      if (typeof node === 'string') {
        if (!HUMAN_FIELDS.has(key)) return;
        scanned++;
        const m = node.match(pattern);
        if (m) {
          fail(file, `${where} поле ${key} — позиционная отсылка «${m[0]}»: заменить на отсылку по содержанию или на сам факт`);
          hits++;
        }
        return;
      }
      if (Array.isArray(node)) return node.forEach((v, i) => walk(v, key, `${where}[${i}]`));
      if (node && typeof node === 'object') {
        const self = node.id ?? node.skill;
        const next = typeof self === 'string' ? `${self}:` : where;
        for (const [k, v] of Object.entries(node)) walk(v, k, next);
      }
    };
    walk(JSON.parse(readFileSync(path.join(packsDir, file), 'utf8')), null, `${file}:`);
  }
  if (!hits) console.log(`  ok   позиционных отсылок и персонажей кампании в свободном режиме нет: ${scanned} полей в ${files.length} паках`);
}

/*
 * Окно с настоящим заданием на главной новичка (src/ui/TaskShowcase.tsx).
 *
 * Тексты окно берёт из пака, а числа результатов — из showcase.json, и это
 * единственное место приложения, где вывод запроса показан без запуска
 * движка. Без этой проверки числа были бы вторым источником правды о
 * датасете, который молча разойдётся с ним при следующей генерации, — ровно
 * поэтому прежняя картинка QueryLoop обходилась полосками без значений.
 * Проверяется вся цепочка, которую окно утверждает: ловушка возвращает
 * «неверное», исправленная строка превращает её в запрос, возвращающий
 * «верное», и это совпадает с эталоном задания.
 */
{
  const sc = JSON.parse(readFileSync(path.join(root, 'src', 'content', 'showcase.json'), 'utf8'));
  const at = `showcase.json (${sc.taskId})`;
  const task = readPack('sql-core').tasks.find((t) => t.id === sc.taskId);
  const trap = task?.traps?.[sc.trap];
  const enTask = readPack('sql-core.en').tasks.find((t) => t.id === sc.taskId);
  const same = (a, b) => JSON.stringify({ columns: a.columns, rows: a.rows }) === JSON.stringify(b);
  if (!task || !trap) {
    fail(at, `в sql-core нет задания или ловушки №${sc.trap}: окно на главной пропадёт молча`);
  } else if (!enTask?.traps?.[sc.trap]?.message) {
    fail(at, 'у ловушки нет английского разбора: окно в английской локали останется без объяснения');
  } else if (trap.code.split(sc.fixFrom).length !== 2) {
    fail(at, `«${sc.fixFrom}» должно встречаться в коде ловушки ровно один раз: окно подсвечивает эту строку и правит её`);
  } else {
    const fixed = trap.code.replace(sc.fixFrom, sc.fixTo);
    const wrong = runSql(trap.code);
    const right = runSql(fixed);
    const reference = runSql(task.solution);
    if (!same(wrong, sc.wrong)) fail(at, `ловушка вернула ${JSON.stringify(wrong.rows)}, в окне записано ${JSON.stringify(sc.wrong.rows)}`);
    else if (!same(right, sc.right)) fail(at, `исправленный запрос вернул ${JSON.stringify(right.rows)}, в окне записано ${JSON.stringify(sc.right.rows)}`);
    else if (!same(reference, sc.right)) fail(at, `исправленный запрос не совпадает с эталоном задания: эталон ${JSON.stringify(reference.rows)}`);
    else if (Math.max(...trap.code.split('\n').map((l) => l.length), fixed.split('\n').find((l) => l.includes(sc.fixTo)).length) > 37)
      fail(at, 'строка кода в окне длиннее 37 знаков: на телефоне она перенесётся (ширина .sql-block)');
    else console.log(`  ok   окно на главной: ловушка ${sc.taskId} даёт ${sc.wrong.rows[0]}, исправленная строка — ${sc.right.rows[0]}, как эталон`);
  }
}

console.log(failed ? `\n${failed} проблем в контенте` : '\nКонтент в порядке');
// --- Рисунки заданий (`figure`, см. TaskFigure в content/types.ts) ---------
// Рисунок задан данными, поэтому проверяется как данные: допустимый вид, статус
// из закрытого списка, номера колонок внутри таблицы, английский повторяет форму
// русского (виды, длины списков, числа и тоны), а числа, снятые с Kaiyo, равны
// числам базы. Без последнего «3 110 строк» в рисунке разъехалось бы с датасетом.
{
  const KINDS = new Set(['runlog', 'chain', 'bars', 'table']);
  const STATUSES = new Set(['succeeded', 'failed', 'skipped', 'running', 'queued']);
  const TONES = new Set(['ok', 'warn', 'err']);
  const CYR = /[А-Яа-яЁё]/;
  const strings = (v, out = []) => {
    if (typeof v === 'string') out.push(v);
    else if (Array.isArray(v)) v.forEach((x) => strings(x, out));
    else if (v && typeof v === 'object') Object.values(v).forEach((x) => strings(x, out));
    return out;
  };
  /** Форма без прозы: строки обнуляются, остаются виды, статусы, тоны, числа и длины списков. */
  const shape = (v, key = '') => {
    if (typeof v === 'string') return ['kind', 'status', 'tone'].includes(key) ? v : '';
    if (Array.isArray(v)) return v.map((x) => shape(x, key));
    if (v && typeof v === 'object') return Object.fromEntries(Object.entries(v).map(([k, x]) => [k, shape(x, k)]));
    return v;
  };
  const one = (q) => db.exec(q)[0].values[0][0];
  const truth = {
    stagingRows: one('SELECT COUNT(*) FROM staging_raw_sellout'),
    stagingFiles: one('SELECT COUNT(DISTINCT source_file) FROM staging_raw_sellout'),
  };
  const checkFigure = (id, f, where) => {
    const at = `${id} (${where})`;
    if (!KINDS.has(f.kind)) return fail(at, `figure.kind «${f.kind}» не из ${[...KINDS].join(', ')}`);
    for (const fact of f.facts ?? []) if (fact.tone && !TONES.has(fact.tone)) fail(at, `тон «${fact.tone}» вне ok/warn/err`);
    if (f.kind === 'runlog') {
      f.rows.forEach((r, i) => {
        if (!STATUSES.has(r.status)) fail(at, `строка ${i + 1}: статус «${r.status}» вне списка`);
        if (r.cells.length !== f.head.length) fail(at, `строка ${i + 1}: ${r.cells.length} ячеек при ${f.head.length} колонках`);
      });
      if (!(f.statusCol >= 0 && f.statusCol < f.head.length)) fail(at, 'statusCol вне таблицы');
      if (f.valueCol !== undefined && !(f.valueCol >= 0 && f.valueCol < f.head.length)) fail(at, 'valueCol вне таблицы');
    }
    if (f.kind === 'table') {
      f.rows.forEach((r, i) => {
        if (r.length !== f.head.length) fail(at, `строка ${i + 1}: ${r.length} ячеек при ${f.head.length} колонках`);
      });
    }
    if (f.kind === 'chain') {
      f.steps.forEach((s, i) => {
        if (s.status && !STATUSES.has(s.status)) fail(at, `шаг ${i + 1}: статус «${s.status}» вне списка`);
        if (s.status && !s.statusLabel) fail(at, `шаг ${i + 1}: статус без подписи`);
      });
    }
    if (f.kind === 'bars') {
      for (const g of f.groups) for (const b of g.bars) if (!(b.value >= 0)) fail(at, `полоса «${b.label}»: значение не число`);
    }
    // Числа, снятые с датасета: число должно быть в рисунке цифрами (пробелы и запятые не считаются).
    for (const [key, val] of Object.entries(f.dataset ?? {})) {
      if (truth[key] === undefined) fail(at, `dataset.${key}: неизвестный ключ`);
      else if (val !== truth[key]) fail(at, `dataset.${key} = ${val}, а в базе ${truth[key]}`);
      else if (!strings(f).some((str) => str.replace(/[\s, ]/g, '') === String(val)) && !JSON.stringify(f).includes(`"value":${val}`)) {
        fail(at, `dataset.${key} = ${val} объявлен, но в рисунке этого числа нет`);
      }
    }
  };
  let count = 0;
  for (const packId of packs) {
    const pack = readPack(packId);
    const enPath = path.join(root, 'src', 'content', 'packs', `${packId}.en.json`);
    const enTasks = new Map(existsSync(enPath) ? JSON.parse(readFileSync(enPath, 'utf8')).tasks.map((t) => [t.id, t]) : []);
    for (const t of pack.tasks) {
      if (!t.figure) continue;
      count++;
      checkFigure(t.id, t.figure, 'ru');
      const en = enTasks.get(t.id)?.figure;
      if (!en) {
        fail(t.id, 'у рисунка нет английского перевода (figure в model-core.en.json)');
        continue;
      }
      checkFigure(t.id, en, 'en');
      if (JSON.stringify(shape(t.figure)) !== JSON.stringify(shape(en))) fail(t.id, 'английский рисунок не повторяет форму русского (виды, длины, числа, тоны)');
      for (const str of strings(en)) {
        if (CYR.test(str)) fail(t.id, `в английском рисунке кириллица: «${str}»`);
        if (/—/.test(str)) fail(t.id, 'в английском рисунке тире');
      }
      for (const str of strings(t.figure)) if (/—/.test(str)) fail(t.id, 'в русском рисунке длинное тире');
    }
  }
  console.log(`  ok   рисунки заданий: ${count} проверено (формы, статусы, числа Kaiyo)`);
}

process.exit(failed ? 1 : 0);
