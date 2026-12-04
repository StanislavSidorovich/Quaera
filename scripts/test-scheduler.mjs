/**
 * Тесты SRS-планировщика.
 *
 * `src/srs/scheduler.ts` — ядро продукта: от него зависит порядок выдачи
 * заданий и интервалы повторения. Логика чистая, без побочных эффектов,
 * поэтому тестируется напрямую, без моков и без браузера.
 *
 * Запуск: npm run test:scheduler (входит в npm run verify).
 */
import { execSync } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const outDir = mkdtempSync(path.join(tmpdir(), 'quaera--'));

try {
  execSync(
    `npx tsc "${path.join(root, 'src/srs/scheduler.ts')}" ` +
      `--target ES2020 --module ES2020 --moduleResolution bundler ` +
      `--rootDir "${path.join(root, 'src')}" --outDir "${outDir}" --skipLibCheck`,
    { cwd: root, stdio: 'inherit' }
  );

  const {
    initialSkillState,
    review,
    gradeFromAttempt,
    mastery,
    isDue,
    isUnlocked,
    selectSession,
    planRetry,
  } = await import(pathToFileURL(path.join(outDir, 'srs', 'scheduler.js')).href);

  let failed = 0;
  const fail = (name, msg) => {
    console.log(` FAIL  ${name}: ${msg}`);
    failed++;
  };
  const ok = (name) => console.log(` ok    ${name}`);
  const assertEq = (name, actual, expected) => {
    if (actual !== expected) fail(name, `ожидалось ${JSON.stringify(expected)}, получено ${JSON.stringify(actual)}`);
    else ok(name);
  };
  const assertTrue = (name, cond, detail = '') => {
    if (!cond) fail(name, detail || 'условие ложно');
    else ok(name);
  };

  const skill = (id, tier, prereqs = []) => ({ id, track: 'sql', title: id, tier, summary: 'x'.repeat(40), prereqs });
  const task = (id, skillId, level = 1) => ({
    id,
    track: 'sql',
    skill: skillId,
    level,
    mode: 'write',
    title: id,
    brief: 'b',
    goal: 'g',
    hints: ['h'],
    explain: 'e'.repeat(80),
  });

  // --- gradeFromAttempt: оценка выводится из хода решения, не спрашивается.
  assertEq('gradeFromAttempt: неверно → 1', gradeFromAttempt({ correct: false, wrongAttempts: 3, hintsUsed: 0 }), 1);
  assertEq('gradeFromAttempt: верно после ошибок → 2', gradeFromAttempt({ correct: true, wrongAttempts: 1, hintsUsed: 0 }), 2);
  assertEq('gradeFromAttempt: верно с подсказкой → 3', gradeFromAttempt({ correct: true, wrongAttempts: 0, hintsUsed: 2 }), 3);
  assertEq('gradeFromAttempt: верно с первого раза без подсказок → 4', gradeFromAttempt({ correct: true, wrongAttempts: 0, hintsUsed: 0 }), 4);

  // --- review: провал сбрасывает интервал и возвращает в эту же сессию.
  {
    const now = new Date('2026-01-01T00:00:00.000Z');
    const state = review({ ...initialSkillState(), ease: 2.5, intervalDays: 10 }, 1, now);
    assertEq('review(1): интервал сброшен', state.intervalDays, 0);
    assertTrue('review(1): due менее чем через час (вернуть в этой же сессии)', new Date(state.dueAt).getTime() - now.getTime() <= 3600_000);
    assertEq('review(1): лёгкость снижена, не обнулена', state.ease, 2.3);
    assertEq('review(1): lapses увеличен', state.lapses, 1);
  }

  // --- review: первое успешное повторение назначает короткий интервал.
  {
    const s2 = review(initialSkillState(), 2);
    assertEq('review(2) с нуля: интервал 1 день', s2.intervalDays, 1);
    const s4 = review(initialSkillState(), 4);
    assertEq('review(4) с нуля: интервал 2 дня', s4.intervalDays, 2);
  }

  // --- review: интервал растёт с лёгкостью и не превышает 180 дней.
  {
    // Каждое повторение — в свой срок: в один присест интервал не растёт вовсе
    // (см. проверку ниже), и потолок так было бы не достать.
    let state = initialSkillState();
    let at = new Date('2026-01-01T00:00:00.000Z');
    for (let i = 0; i < 20; i++) {
      state = review(state, 4, at);
      at = new Date(state.dueAt);
    }
    assertTrue('review: интервал ограничен 180 днями', state.intervalDays <= 180, `получено ${state.intervalDays}`);
    assertTrue('review: ease ограничен сверху 2.8', state.ease <= 2.8, `получено ${state.ease}`);
  }

  // --- mastery: 0 для нетронутого навыка, растёт с интервалом и оценкой.
  assertEq('mastery: нетронутый навык → 0', mastery(undefined), 0);
  {
    const weak = review(initialSkillState(), 2);
    let strong = review(initialSkillState(), 4);
    strong = review(strong, 4, new Date(strong.dueAt));
    strong = review(strong, 4, new Date(strong.dueAt));
    assertTrue('mastery: сильнее после нескольких хороших повторений', mastery(strong) > mastery(weak));
  }

  // --- review: успехи в один присест интервал не растят.
  //
  // Кампания даёт по два-четыре задания на один приём за день. Пока каждое
  // из них шло отдельным повторением, день 6 отправлял LEFT JOIN на 39 дней
  // (2 → 5 → 14 → 39), а неделя 4 — даты и ряды на 180: приёмы самых трудных
  // дней пропадали из повторений на месяцы.
  {
    const t0 = new Date('2026-03-01T09:00:00.000Z');
    const minutes = (n) => new Date(t0.getTime() + n * 60000);
    let s = review(initialSkillState(), 4, t0);
    const first = s.intervalDays;
    const firstEase = s.ease;
    for (let i = 1; i <= 3; i++) s = review(s, 4, minutes(10 * i));
    assertEq('review: четыре успеха за полчаса — интервал первого', s.intervalDays, first);
    assertEq('review: в присест лёгкость не раскачивается', s.ease, firstEase);
    assertEq('review: повторения в присест всё же посчитаны', s.reps, 4);
    const nextDay = review(s, 4, new Date(t0.getTime() + DAY(1)));
    assertTrue('review: на следующий день интервал снова растёт', nextDay.intervalDays > first, `получено ${nextDay.intervalDays}`);
    // Провал, а за ним успех в тот же присест: успех назначает первый интервал.
    const lapsed = review(review(initialSkillState(), 1, t0), 4, minutes(5));
    assertEq('review: успех после провала в присест — первый интервал', lapsed.intervalDays, 2);
  }

  // --- isDue
  {
    const now = new Date('2026-01-10T00:00:00.000Z');
    assertTrue('isDue: нетронутый навык всегда due', isDue(undefined, now));
    const future = { ...initialSkillState(), dueAt: new Date(now.getTime() + DAY(1)).toISOString() };
    const past = { ...initialSkillState(), dueAt: new Date(now.getTime() - DAY(1)).toISOString() };
    assertTrue('isDue: будущая дата не due', !isDue(future, now));
    assertTrue('isDue: прошедшая дата due', isDue(past, now));
  }
  function DAY(n) {
    return n * 86400000;
  }

  // --- isUnlocked: разблокируется только когда все предпосылки пройдены (grade >= 2).
  {
    const s = skill('b', 1, ['a']);
    assertTrue('isUnlocked: без состояния предпосылки — заблокирован', !isUnlocked(s, {}));
    assertTrue(
      'isUnlocked: предпосылка пройдена с плохой оценкой (1) — всё ещё заблокирован',
      !isUnlocked(s, { a: { ...initialSkillState(), reps: 1, lastGrade: 1 } })
    );
    assertTrue(
      'isUnlocked: предпосылка пройдена с оценкой ≥2 — разблокирован',
      isUnlocked(s, { a: { ...initialSkillState(), reps: 1, lastGrade: 2 } })
    );
  }

  // --- selectSession: просроченные повторения идут раньше нового материала.
  {
    const skills = [skill('a', 1), skill('b', 1)];
    const tasks = [task('t-a1', 'a'), task('t-b1', 'b')];
    const now = new Date('2026-01-10T00:00:00.000Z');
    const states = {
      a: { ...initialSkillState(), reps: 1, lastGrade: 3, dueAt: new Date(now.getTime() - DAY(1)).toISOString() },
    };
    const { tasks: session } = selectSession({ skills, tasks, states, solvedTaskIds: new Set(), size: 1, now });
    assertEq('selectSession: просроченный навык выбран первым', session[0]?.skill, 'a');
  }

  // --- selectSession: новые навыки не превышают maxNewSkills и уважают prereqs.
  {
    const skills = [skill('a', 1), skill('b', 2, ['a']), skill('c', 1)];
    const tasks = [task('t-a1', 'a'), task('t-b1', 'b'), task('t-c1', 'c')];
    const { tasks: session } = selectSession({ skills, tasks, states: {}, solvedTaskIds: new Set(), size: 5, maxNewSkills: 1 });
    assertTrue('selectSession: без прогресса вводится не больше maxNewSkills навыков', session.length <= 1);
    assertTrue(
      'selectSession: первый навык без предпосылок (b не мог быть введён раньше a)',
      session.every((t) => t.skill !== 'b')
    );
  }

  // --- review: оценка 2 двигает интервал вперёд, а не топчется на месте.
  //
  // Раньше вторая ветка возвращала 2 при входе <= 2, а третья умножала на
  // ease * 0.7 и при низкой лёгкости давала тот же день. Навык, который
  // человек стабильно решает верно со второй попытки, оставался просроченным
  // каждое занятие и вытеснял новый материал: на симуляции человек застревал
  // на пяти навыках из девятнадцати. Проверка на монотонность, а не на числа:
  // числа — вопрос настройки, движение вперёд — инвариант.
  {
    let state = initialSkillState();
    let at = new Date('2026-01-01T00:00:00.000Z');
    let stuck = 0;
    for (let i = 0; i < 12; i++) {
      const before = state.intervalDays;
      state = review(state, 2, at);
      at = new Date(state.dueAt);
      if (i > 0 && state.intervalDays <= before) stuck++;
    }
    assertEq('review(2): интервал растёт на каждом повторении', stuck, 0);
    assertTrue('review(2): за 12 повторений интервал вышел за неделю', state.intervalDays > 7, `получено ${state.intervalDays}`);
  }

  // --- selectSession: у занятия состав, а не приоритет.
  //
  // Синтетика: десять навыков просрочены, пять ещё не тронуты. До правки
  // просроченные забирали все пять слотов, и новый материал не показывался
  // больше никогда — человек упирался в круг из повторений и уходил.
  {
    const now = new Date('2026-02-01T00:00:00.000Z');
    const skills = [];
    const tasks = [];
    for (let i = 0; i < 10; i++) {
      skills.push(skill(`old-${i}`, 1));
      tasks.push(task(`t-old-${i}-a`, `old-${i}`), task(`t-old-${i}-b`, `old-${i}`, 2));
    }
    for (let i = 0; i < 5; i++) {
      skills.push(skill(`new-${i}`, 2));
      tasks.push(task(`t-new-${i}`, `new-${i}`));
    }
    const states = {};
    const solved = new Set();
    for (let i = 0; i < 10; i++) {
      states[`old-${i}`] = {
        ...initialSkillState(),
        reps: 2,
        lastGrade: 2,
        intervalDays: 3,
        lastReviewedAt: new Date(now.getTime() - DAY(4 + i)).toISOString(),
        dueAt: new Date(now.getTime() - DAY(1)).toISOString(),
      };
      solved.add(`t-old-${i}-a`);
    }
    const { tasks: session } = selectSession({ skills, tasks, states, solvedTaskIds: solved, size: 5, now });
    const dueSteps = session.filter((t) => states[t.skill] && new Date(states[t.skill].dueAt) <= now);
    assertTrue('selectSession: повторения не занимают занятие целиком', dueSteps.length <= 3, `повторений ${dueSteps.length} из ${session.length}`);
    assertTrue(
      'selectSession: новый навык показан, хотя просроченного хватило бы на всё занятие',
      session.some((t) => t.skill.startsWith('new-')),
      `состав: ${session.map((t) => t.skill).join(', ')}`
    );
  }

  // --- selectSession: последний шаг — передышка, если ей есть чем быть.
  //
  // Определение выбрано замером: уже решённое задание на навыке, чей срок
  // не наступит и в ближайшие сутки. Не «навык освоен на такую-то оценку»:
  // у отвечающего верно со второй попытки оценка 2 — потолок, и такой фильтр
  // отсекал бы ровно того, ради кого шаг заводится.
  {
    const now = new Date('2026-02-01T00:00:00.000Z');
    const skills = [skill('due-1', 1), skill('due-2', 1), skill('calm', 1), skill('fresh', 2)];
    const tasks = [
      task('t-due-1', 'due-1'),
      task('t-due-2', 'due-2'),
      task('t-calm-a', 'calm'),
      task('t-calm-b', 'calm', 2),
      task('t-fresh', 'fresh'),
    ];
    const states = {
      'due-1': { ...initialSkillState(), reps: 1, lastGrade: 2, intervalDays: 2, dueAt: new Date(now.getTime() - DAY(1)).toISOString(), lastReviewedAt: new Date(now.getTime() - DAY(3)).toISOString() },
      'due-2': { ...initialSkillState(), reps: 1, lastGrade: 2, intervalDays: 2, dueAt: new Date(now.getTime() - DAY(1)).toISOString(), lastReviewedAt: new Date(now.getTime() - DAY(3)).toISOString() },
      calm: { ...initialSkillState(), reps: 2, lastGrade: 2, intervalDays: 9, dueAt: new Date(now.getTime() + DAY(7)).toISOString(), lastReviewedAt: new Date(now.getTime() - DAY(2)).toISOString() },
    };
    const solved = new Set(['t-calm-a']);
    const { tasks: session, restTaskId } = selectSession({ skills, tasks, states, solvedTaskIds: solved, size: 4, now });
    const last = session[session.length - 1];
    assertEq('selectSession: занятие кончается знакомым навыком', last?.skill, 'calm');
    assertTrue('selectSession: передышка — уже решённое задание', solved.has(last?.id), `получено ${last?.id}`);
    assertEq('selectSession: restTaskId называет тот же шаг', restTaskId, last?.id);
  }

  // --- selectSession: срок, истекающий сегодня, передышкой не считается.
  //
  // На интервале в один день срок наступает прямо посреди занятия, и такой
  // шаг оказывается повторением впритык, а не отдыхом. Замер поймал это
  // последним шагом, помеченным как повторение.
  {
    const now = new Date('2026-02-01T00:00:00.000Z');
    const skills = [skill('edge', 1), skill('other', 2)];
    const tasks = [task('t-edge-a', 'edge'), task('t-edge-b', 'edge', 2), task('t-other', 'other')];
    const states = {
      edge: { ...initialSkillState(), reps: 1, lastGrade: 2, intervalDays: 1, dueAt: new Date(now.getTime() + 3600000).toISOString(), lastReviewedAt: new Date(now.getTime() - DAY(1)).toISOString() },
    };
    const { tasks: session, restTaskId } = selectSession({ skills, tasks, states, solvedTaskIds: new Set(['t-edge-a']), size: 2, now });
    assertTrue(
      'selectSession: навык со сроком сегодня не ставится передышкой',
      session[session.length - 1]?.id !== 't-edge-a',
      `последний шаг ${session[session.length - 1]?.id}`
    );
    assertEq('selectSession: restTaskId пуст без кандидата в передышку', restTaskId, null);
  }

  // --- selectSession: передышка идёт по кругу, а не липнет к одному навыку.
  //
  // Две прежние сортировки — по самому дальнему сроку и по освоенности —
  // самоусиливались: побывавший передышкой получал повторение и по обоим
  // ключам уходил вперёд. В замере это дало один и тот же навык восемь
  // занятий подряд. Ключ «кого дольше не было» разворачивает эффект.
  {
    const now = new Date('2026-02-01T00:00:00.000Z');
    const skills = [skill('calm-a', 1), skill('calm-b', 1), skill('fresh', 2)];
    const tasks = [task('t-a', 'calm-a'), task('t-b', 'calm-b'), task('t-fresh', 'fresh')];
    const base = { ...initialSkillState(), reps: 2, lastGrade: 2, intervalDays: 9 };
    const states = {
      'calm-a': { ...base, dueAt: new Date(now.getTime() + DAY(7)).toISOString(), lastReviewedAt: new Date(now.getTime() - DAY(2)).toISOString() },
      'calm-b': { ...base, dueAt: new Date(now.getTime() + DAY(7)).toISOString(), lastReviewedAt: new Date(now.getTime() - DAY(5)).toISOString() },
    };
    const solved = new Set(['t-a', 't-b']);
    const { tasks: first, restTaskId: firstRestId } = selectSession({ skills, tasks, states, solvedTaskIds: solved, size: 2, now });
    assertEq('selectSession: передышкой идёт тот, кого дольше не было', first[first.length - 1]?.skill, 'calm-b');
    assertEq('selectSession: restTaskId называет передышку первого занятия', firstRestId, first[first.length - 1]?.id);
    const after = { ...states, 'calm-b': { ...states['calm-b'], lastReviewedAt: now.toISOString() } };
    const { tasks: second } = selectSession({ skills, tasks, states: after, solvedTaskIds: solved, size: 2, now });
    assertEq('selectSession: на следующем занятии передышка сменилась', second[second.length - 1]?.skill, 'calm-a');
  }

  // --- selectSession: первому занятию передышку взять неоткуда, и это верно.
  {
    const skills = [skill('a', 1), skill('b', 1), skill('c', 1)];
    const tasks = [task('t-a', 'a'), task('t-b', 'b'), task('t-c', 'c')];
    const { tasks: session } = selectSession({ skills, tasks, states: {}, solvedTaskIds: new Set(), size: 5, maxNewSkills: 3 });
    assertEq('selectSession: первое занятие целиком из нового', session.length, 3);
  }

  // --- selectSession: пустая программа не падает.
  {
    const { tasks: session, restTaskId } = selectSession({ skills: [], tasks: [], states: {}, solvedTaskIds: new Set() });
    assertEq('selectSession: пустой граф даёт пустую сессию', session.length, 0);
    assertEq('selectSession: пустой граф не называет передышку', restTaskId, null);
  }

  // --- selectSession: просроченные по порядку важности, а не по порядку пака.
  //
  // Раньше `take(due, …)` брал первые просроченные по порядку пака: навык,
  // проваленный десять минут назад, уступал место навыку, который просрочен
  // на день при интервале в месяц, если тот стоял в паке выше. Порядок теперь:
  // сначала свежие провалы, затем по относительной просрочке
  // (сколько интервалов прошло сверх срока).
  {
    const now = new Date('2026-03-01T12:00:00.000Z');
    const st = (intervalDays, overdueDays, lastGrade) => ({
      ...initialSkillState(),
      reps: 3,
      lastGrade,
      intervalDays,
      lastReviewedAt: new Date(now.getTime() - DAY(intervalDays + overdueDays)).toISOString(),
      dueAt: new Date(now.getTime() - DAY(overdueDays)).toISOString(),
    });
    // Порядок пака: a, b, c, d. Слабее всех по просрочке a, сильнее d.
    const skills = [skill('a', 1), skill('b', 1), skill('c', 1), skill('d', 1)];
    const tasks = [task('t-a', 'a'), task('t-b', 'b'), task('t-c', 'c'), task('t-d', 'd')];
    const states = {
      a: st(30, 1, 4), // 1/30 интервала сверх срока
      b: st(2, 1, 3), // 1/2
      c: { ...st(0, 0, 1), dueAt: new Date(now.getTime() - 5 * 60_000).toISOString() }, // провал 15 минут назад
      d: st(2, 4, 2), // 4/2
    };
    const solved = new Set(['t-a', 't-b', 't-d']);
    // size 4: потолок повторений size - 2 = 2, передышки нет (все просрочены).
    const { tasks: session } = selectSession({ skills, tasks, states, solvedTaskIds: solved, size: 4, maxNewSkills: 0, now });
    const firstTwo = session.slice(0, 2).map((t) => t.skill).sort().join(',');
    assertEq('selectSession: в потолок повторений идут свежий провал и самый просроченный', firstTwo, 'c,d');
    assertEq('selectSession: свежий провал идёт первым шагом', session[0]?.skill, 'c');
  }

  // --- mastery: провал не даёт ни процента освоенности.
  {
    const lapsed = { ...initialSkillState(), reps: 3, lastGrade: 1, intervalDays: 0 };
    assertEq('mastery: последний ответ провал → 0', mastery(lapsed), 0);
    const ok2 = { ...initialSkillState(), reps: 1, lastGrade: 2, intervalDays: 1 };
    assertTrue('mastery: успех после провала снова больше нуля', mastery(ok2) > 0);
  }

  // --- planRetry: проваленный навык возвращается в этом же занятии на другом задании.
  {
    const ok = typeof planRetry === 'function';
    assertTrue('planRetry: функция есть', ok, 'planRetry не экспортирована из scheduler.ts');
    if (ok) {
      const tasks = [task('t-a1', 'a', 1), task('t-a2', 'a', 1), task('t-a3', 'a', 2), task('t-b1', 'b'), task('t-c1', 'c'), task('t-one', 'one')];
      const q = (id, skillId, extra = {}) => ({ id, skill: skillId, ...extra });
      const failedA = tasks[0];
      const base = [null, q('t-a1', 'a'), q('t-b1', 'b'), q('t-c1', 'c', { isRest: true })];

      const r = planRetry({ queued: base, failed: failedA, tasks, solvedTaskIds: new Set(['t-a2']) });
      assertTrue('planRetry: задание другое, не проваленное', r && r.task.id !== 't-a1', `получено ${r?.task.id}`);
      assertEq('planRetry: нерешённое задание навыка раньше решённого', r?.task.id, 't-a3');
      assertEq('planRetry: повтор встаёт перед передышкой, она остаётся последней', r?.at, 3);

      const noRest = [q('t-a1', 'a'), q('t-b1', 'b')];
      assertEq('planRetry: без передышки повтор в хвост', planRetry({ queued: noRest, failed: failedA, tasks, solvedTaskIds: new Set() })?.at, 2);

      // Провал в самой передышке: возвращается после неё, в самый хвост.
      const restFail = [q('t-b1', 'b'), q('t-a1', 'a', { isRest: true })];
      assertEq('planRetry: провал в передышке возвращается после неё', planRetry({ queued: restFail, failed: failedA, tasks, solvedTaskIds: new Set() })?.at, 2);

      // Провал в самом повторе: второй раз не возвращаем, хвост конечен.
      const retryFail = [q('t-a1', 'a'), q('t-b1', 'b'), q('t-a2', 'a', { isRetry: true })];
      assertEq('planRetry: провал в повторе не возвращает навык второй раз', planRetry({ queued: retryFail, failed: tasks[1], tasks, solvedTaskIds: new Set() }), null);

      // Двойной клик и повторный вызов: повтор навыка в очереди уже стоит.
      const once = planRetry({ queued: noRest, failed: failedA, tasks, solvedTaskIds: new Set() });
      const after = [...noRest];
      after.splice(once.at, 0, q(once.task.id, 'a', { isRetry: true }));
      assertEq('planRetry: второй вызов на тот же провал не добавляет второй повтор', planRetry({ queued: after, failed: failedA, tasks, solvedTaskIds: new Set() }), null);

      // У навыка одно задание: то же задание не повторяем (ответ только что показан).
      assertEq('planRetry: у навыка одно задание — повтора нет', planRetry({ queued: [q('t-one', 'one')], failed: tasks[5], tasks, solvedTaskIds: new Set() }), null);

      // Все прочие задания навыка уже стоят в занятии.
      const full = [q('t-a1', 'a'), q('t-a2', 'a'), q('t-a3', 'a')];
      assertEq('planRetry: свободного задания навыка нет — повтора нет', planRetry({ queued: full, failed: failedA, tasks, solvedTaskIds: new Set() }), null);
    }
  }

  await storeChecks(fail, ok, assertEq, assertTrue);
  console.log(`\n${failed ? `FAILED: ${failed}` : 'OK: все проверки планировщика и хранилища прошли'}`);
  if (failed) process.exitCode = 1;
} finally {
  rmSync(outDir, { recursive: true, force: true });
}

/**
 * Хранилище прогресса: `alsoTrains`, местная дата и серия дней.
 *
 * Отдельной сборкой в CommonJS, как в test-merge.mjs: `srs/store.ts`
 * импортирует соседей без расширения, и ESM-загрузчик Node их не найдёт.
 * Часовой пояс ставится на время проверок и возвращается: серия и «сегодня»
 * считаются по местному календарю, а он у машины, где идёт гейт, любой.
 */
async function storeChecks(fail, ok, assertEq, assertTrue) {
  const { writeFileSync } = await import('node:fs');
  const { createRequire } = await import('node:module');
  const dir = mkdtempSync(path.join(tmpdir(), 'quaera-store-'));
  const prevTz = process.env.TZ;
  try {
    execSync(
      `npx tsc "${path.join(root, 'src/srs/store.ts')}" ` +
        `--target ES2020 --module CommonJS --moduleResolution node ` +
        `--rootDir "${path.join(root, 'src')}" --outDir "${dir}" --skipLibCheck`,
      { cwd: root, stdio: 'inherit' }
    );
    writeFileSync(path.join(dir, 'package.json'), '{"type":"commonjs"}');
    const require = createRequire(import.meta.url);
    const { applyAttempt, emptyProgress, today, streak } = require(path.join(dir, 'srs', 'store.js'));
    const { review, initialSkillState } = require(path.join(dir, 'srs', 'scheduler.js'));

    // --- alsoTrains: только начатые навыки и только при успехе.
    {
      const now = new Date('2026-03-01T12:00:00.000Z');
      const started = { ...initialSkillState(), reps: 2, lastGrade: 3, intervalDays: 5 };
      const legacy = { ...initialSkillState(), reps: 1, lastGrade: 1, lapses: 1 }; // старый след alsoTrains
      const base = { ...emptyProgress(), skills: { c: started, old: legacy } };
      const outcome = (correct, grade) => ({
        taskId: 't1',
        skills: ['a'],
        alsoTrains: ['b', 'c', 'old'],
        correct,
        wrongAttempts: 0,
        hintsUsed: 0,
        grade,
      });
      const win = applyAttempt(base, outcome(true, 4), review, now);
      assertEq('alsoTrains: неначатый навык не трогается', win.skills.b, undefined);
      assertEq('alsoTrains: начатый навык растёт при успехе', win.skills.c?.reps, 3);
      assertEq('alsoTrains: основной навык записан', win.skills.a?.reps, 1);
      const loss = applyAttempt(base, outcome(false, 1), review, now);
      assertEq('alsoTrains: провал не пишется в соседний навык', loss.skills.c, started);
      assertEq('alsoTrains: провал не создаёт соседний навык', loss.skills.b, undefined);
      assertEq('alsoTrains: провал основного навыка записан', loss.skills.a?.lapses, 1);
      assertEq('alsoTrains: старые reps от прежних записей не чистятся', loss.skills.old, legacy);
    }

    // --- Местная дата и серия у человека в UTC+9.
    process.env.TZ = 'Asia/Tokyo';
    {
      // 08:30 по Токио 4 декабря — это ещё 3 декабря по UTC.
      assertEq('today: местная дата, а не UTC', today(new Date('2026-12-03T23:30:00.000Z')), '2026-12-04');

      // Занятия в 08:00 по Токио 1–3 декабря записаны старым кодом в UTC: 30.11, 1.12, 2.12.
      const legacyDays = ['2026-11-30', '2026-12-01', '2026-12-02'];
      const morning4 = new Date('2026-12-03T23:10:00.000Z'); // 08:10 Токио 4 декабря, ещё не занимался
      // Старый UTC-день засчитывается вместе с соседним (местный день неизвестен),
      // поэтому серия может вырасти на день, но не оборваться: 3 или 4, не 0 и не 1.
      const before = streak(legacyDays, morning4);
      assertTrue('streak: после обновления серия UTC+9 не обнулилась (утро до занятия)', before === 3 || before === 4, `получено ${before}`);
      const p = applyAttempt(
        { ...emptyProgress(), activeDays: legacyDays },
        { taskId: 't1', skills: ['a'], correct: true, wrongAttempts: 0, hintsUsed: 0, grade: 4 },
        review,
        morning4
      );
      assertEq('activeDays: новое занятие пишется местной датой', p.activeDays[p.activeDays.length - 1], '2026-12-04');
      const joined = streak(p.activeDays, morning4);
      assertTrue('streak: старые UTC-дни и новый местный день — одна серия', joined === before + 1, `было ${before}, стало ${joined}`);

      // Новые записи без поправки: пропущенный местный день серию рвёт.
      assertEq('streak: пропуск в новых днях рвёт серию', streak(['2026-12-20', '2026-12-22'], new Date('2026-12-22T03:00:00.000Z')), 1);
      assertEq('streak: пусто — ноль', streak([], morning4), 0);
    }
  } catch (e) {
    fail('store', String(e?.stack ?? e));
  } finally {
    if (prevTz === undefined) delete process.env.TZ;
    else process.env.TZ = prevTz;
    rmSync(dir, { recursive: true, force: true });
  }
}
