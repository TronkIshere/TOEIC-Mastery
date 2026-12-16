import { db, hasResponse, isTest } from './storage';
import type { AnswerEvent, Attempt } from './storage';

type Tally = { correct: number; total: number };

const tally = (): Tally => ({ correct: 0, total: 0 });
function add(total: Tally, correct: boolean) {
  total.total++;
  if (correct) total.correct++;
}

export function summarizeLearning(attempts: Attempt[], events: AnswerEvent[], channel: 'published' | 'study' = 'published') {
  const first = tally();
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
  for (const entries of outcomes.values()) {
    entries.sort((a, b) => a.at - b.at);
    const initial = entries[0];
    const stats = skillStats(initial.skill);
    add(first, initial.correct);
    add(stats.first, initial.correct);
    stats.families.add(initial.family);
    if (entries.length > 1 && !entries.at(-1)?.correct && !entries.at(-2)?.correct) stats.repeatedErrors++;
  }

  return { first, skills: [...skills.entries()].map(([id, stats]) => {
    const { first, unseen, families, repeatedErrors } = stats;
    const enough = first.total >= 20 && families.size >= 3 && unseen.total >= 10;
    return { id, first, unseen, families: families.size, status: !enough ? 'Chưa đủ mẫu'
      : first.correct / first.total >= 0.85 && unseen.correct / unseen.total >= 0.8 && !repeatedErrors
        ? 'Khá vững' : 'Cần ôn thêm' };
  }) };
}

export async function loadLearningHistory(channel: 'published' | 'study' = 'published') {
  return db.transaction('r', db.attempts, db.events, async () => {
    const attempts = await db.attempts.orderBy('updatedAt').reverse().toArray();
    const events = await db.events.filter(event => event.first).toArray();
    return { attempts, ...summarizeLearning(attempts, events, channel) };
  });
}
