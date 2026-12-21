import { isReviewDrill } from './common/review';
import { db, hasResponse, isTest } from './storage';
import type { AnswerEvent, Attempt } from './storage';
import { canTakeMock, type Catalog, type Node } from './content';

type Tally = { correct: number; total: number };
export const dailyGoal = 20;

const percent = new Intl.NumberFormat('vi-VN', { minimumFractionDigits: 3, maximumFractionDigits: 3 });

export function progressPercent(value: number, goal: number) {
  return `${percent.format(goal ? 100 * value / goal : 0)}%`;
}

export type LessonGroup = {
  id: string; title: string; parentId: string | null;
  total: number; learned: number; left: number; next?: string;
};

export function curriculumProgress(nodes: Node[], completed: ReadonlySet<string>) {
  const groups = new Map<string, LessonGroup>();
  for (const { id, title, parentId, level } of nodes) {
    if (level < 3) groups.set(id, { id, title, parentId, total: 0, learned: 0, left: 0 });
  }
  let total = 0;
  let learned = 0;
  for (const lesson of nodes) {
    if (!lesson.hasLesson) continue;
    const done = completed.has(lesson.id);
    total++;
    if (done) learned++;
    // A part or chapter can have a lesson of its own, in addition to its children.
    const chapter = lesson.level === 3 ? lesson.parentId : lesson.id;
    const group = chapter ? groups.get(chapter) : undefined;
    const part = group?.parentId ? groups.get(group.parentId) : undefined;
    for (const row of [group, part]) {
      if (!row) continue;
      row.total++;
      if (done) row.learned++;
      else {
        row.left++;
        row.next ??= lesson.id;
      }
    }
  }
  const rows = [...groups.values()].filter(row => row.total > 0);
  return { total, learned, groups, chapters: rows.filter(row => row.parentId), parts: rows.filter(row => !row.parentId) };
}

export type TopicRow = {
  id: string; title: string; practice: number; practiceGoal: number;
  tests: number; testGoal: number; left: number;
};

export function* submittedQuestions(attempts: Attempt[], version: string) {
  for (const a of attempts) {
    if (a.status !== 'completed' || a.draft || a.version !== version || a.exam) continue;
    for (const q of a.questions) {
      if (q.status === 'study' && !isReviewDrill(q.id) && a.results[q.id] && hasResponse(a.results[q.id])) yield q;
    }
  }
}

export function topicProgress(catalog: Pick<Catalog, 'topicIds' | 'version' | 'skills' | 'mocks' | 'status'>, attempts: Attempt[]) {
  const order = new Map(catalog.topicIds?.map((id, i) => [id, i]));
  const counts = new Map(catalog.skills.map(s => [s.id, {
    title: s.title,
    practice: new Set<string>(), 'topic-test': new Set<string>(),
    practiceGoal: s.studyPractice ?? 0, testGoal: s.studyCheck ?? 0,
  }]));
  const exams = new Map(catalog.mocks.filter(m => canTakeMock(m, catalog.status))
    .map(m => [m.id, { goal: m.candidateRecords, answered: new Set<string>() }]));
  const finishedExams = new Set<string>();
  for (const a of attempts) {
    if (!a.exam || a.status !== 'completed' || a.draft || a.version !== catalog.version) continue;
    const exam = exams.get(a.exam.id);
    if (!exam) continue;
    if (!a.integrityWarning && a.questions.length === exam.goal &&
        a.questions.every(q => a.results[q.id] && hasResponse(a.results[q.id]))) finishedExams.add(a.exam.id);
    for (const q of a.questions) {
      if (a.results[q.id] && hasResponse(a.results[q.id])) exam.answered.add(q.id);
    }
  }
  for (const q of submittedQuestions(attempts, catalog.version)) counts.get(q.skill)?.[q.pool].add(q.id);
  const rows: TopicRow[] = [];
  let practice = 0, tests = 0, practiceGoal = 0, testGoal = 0, complete = 0;
  let extra = 0, extraGoal = 0;
  for (const [id, t] of counts) {
    const practiced = Math.min(t.practice.size, t.practiceGoal);
    const tested = Math.min(t['topic-test'].size, t.testGoal);
    if (!order.has(id)) {
      extra += practiced + tested;
      extraGoal += t.practiceGoal + t.testGoal;
      continue;
    }
    const left = t.practiceGoal - practiced + t.testGoal - tested;
    rows.push({ id, title: t.title, practice: practiced, practiceGoal: t.practiceGoal, tests: tested, testGoal: t.testGoal, left });
    practice += practiced;
    tests += tested;
    practiceGoal += t.practiceGoal;
    testGoal += t.testGoal;
    if (!left) complete++;
  }
  let mocks = 0, examQuestions = 0, examGoal = 0;
  for (const { goal, answered } of exams.values()) {
    if (answered.size) mocks++;
    examQuestions += Math.min(answered.size, goal);
    examGoal += goal;
  }
  rows.sort((a, b) => order.get(a.id)! - order.get(b.id)!);
  return { rows, practice, tests, practiceGoal, testGoal, complete, topics: rows.length, extra, extraGoal, mocks, examQuestions, examGoal, finishedExams: finishedExams.size };
}

const tally = (): Tally => ({ correct: 0, total: 0 });
export function localDay(at: number, offset = 0) {
  const day = new Date(at);
  return new Date(day.getFullYear(), day.getMonth(), day.getDate() + offset).getTime();
}

export function longestStreak(daily: ReadonlyMap<number, Tally>) {
  let prior = 0, run = 0, best = 0;
  for (const day of [...daily.keys()].sort((a, b) => a - b)) {
    run = prior && localDay(prior, 1) === day ? run + 1 : 1;
    best = Math.max(best, run);
    prior = day;
  }
  return best;
}

export function activityWindow(daily: Map<number, Tally>, now: number, length: number) {
  const days = Array.from({ length }, (_, i) => {
    const day = localDay(now, i - length + 1);
    return { day, ...(daily.get(day) ?? tally()) };
  });
  // Keep yesterday's streak visible while today's session is still ahead.
  let streak = 0;
  const start = daily.has(localDay(now)) ? 0 : -1;
  while (daily.has(localDay(now, start - streak))) streak++;
  return { days, streak };
}

function add(total: Tally, correct: boolean) {
  total.total++;
  if (correct) total.correct++;
}

export function summarizeLearning(attempts: Attempt[], events: AnswerEvent[], channel: 'published' | 'study' = 'published') {
  const first = tally();
  const daily = new Map<number, Tally>();
  const skills = new Map<string, {
    first: Tally; unseen: Tally; families: Set<string>; repeatedErrors: number;
  }>();
  const skillStats = (id: string) => {
    let stats = skills.get(id);
    if (!stats) {
      stats = { first: tally(), unseen: tally(), families: new Set(), repeatedErrors: 0 };
      skills.set(id, stats);
    }
    return stats;
  };
  const eligible = attempts.filter(attempt => !attempt.draft).toSorted((a, b) => a.createdAt - b.createdAt);
  const exposure = new Map<string, { attemptId: string; at: number }>();
  const firstEvents = new Map<string, number>();
  for (const event of events) {
    if (event.first && (event.event === 'check' || event.event === 'submit')) {
      const key = `${event.attemptId}/${event.questionId}`;
      firstEvents.set(key, Math.min(firstEvents.get(key) ?? event.at, event.at));
    }
  }
  const outcomes = new Map<string, { skill: string; family: string; correct: boolean; at: number }[]>();
  for (const attempt of eligible) {
    const holdout = isTest(attempt.mode) && attempt.status === 'completed' && !attempt.integrityWarning;
    for (const question of attempt.questions) {
      if (question.status !== channel) continue;
      const prior = exposure.get(question.family);
      if (!prior) exposure.set(question.family, { attemptId: attempt.id, at: attempt.createdAt });
      else if (prior.at === attempt.createdAt && prior.attemptId !== attempt.id) {
        exposure.set(question.family, { attemptId: '', at: prior.at });
      }
    }
    if (attempt.exam || (isTest(attempt.mode) && !holdout)) continue;
    for (const question of attempt.questions) {
      const result = attempt.results[question.id];
      if (question.status !== channel || !result) continue;
      const key = `${attempt.id}/${question.id}`;
      if (hasResponse(result)) {
        const outcome = { skill: question.skill, family: question.family, correct: result.correct,
          at: firstEvents.get(key) ?? attempt.submittedAt ?? attempt.updatedAt };
        const day = localDay(outcome.at);
        const activity = daily.get(day) ?? tally();
        add(activity, result.correct);
        daily.set(day, activity);
        const entries = outcomes.get(question.id);
        if (entries) entries.push(outcome);
        else outcomes.set(question.id, [outcome]);
      }
    }
  }
  for (const attempt of eligible) {
    if (attempt.exam || !isTest(attempt.mode) || attempt.status !== 'completed' || attempt.integrityWarning) continue;
    for (const question of attempt.questions) {
      if (question.status === channel && question.pool === 'topic-test' && attempt.results[question.id]
          && exposure.get(question.family)?.attemptId === attempt.id) {
        add(skillStats(question.skill).unseen, attempt.results[question.id].correct);
      }
    }
  }
  const initialResults = [];
  for (const entries of outcomes.values()) {
    entries.sort((a, b) => a.at - b.at);
    const initial = entries[0];
    initialResults.push(initial);
    const stats = skillStats(initial.skill);
    add(first, initial.correct);
    add(stats.first, initial.correct);
    stats.families.add(initial.family);
    if (entries.length > 1 && !entries.at(-1)?.correct && !entries.at(-2)?.correct) stats.repeatedErrors++;
  }

  let run = 0, bestRun = 0;
  for (const result of initialResults.sort((a, b) => a.at - b.at)) {
    run = result.correct ? run + 1 : 0;
    bestRun = Math.max(bestRun, run);
  }
  return { first, daily, bestRun, skills: [...skills.entries()].map(([id, stats]) => {
    const { first, unseen, families, repeatedErrors } = stats;
    const enough = first.total >= 20 && families.size >= 3 && unseen.total >= 10;
    return { id, first, unseen, families: families.size, status: !enough ? 'Chưa đủ mẫu'
      : first.correct / first.total >= 0.85 && unseen.correct / unseen.total >= 0.8 && !repeatedErrors
        ? 'Khá vững' : 'Cần ôn thêm' };
  }) };
}

export async function learningRecords() {
  return db.transaction('r', db.attempts, db.events, async () => {
    const attempts = await db.attempts.orderBy('updatedAt').reverse().toArray();
    const events = await db.events.filter(event => event.first).toArray();
    return { attempts, events };
  });
}

export async function loadLearningHistory(channel: 'published' | 'study' = 'published') {
  const { attempts, events } = await learningRecords();
  return { attempts, ...summarizeLearning(attempts, events, channel) };
}
