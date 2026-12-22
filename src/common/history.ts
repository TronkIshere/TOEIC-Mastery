import type { AnswerEvent, Attempt, Grade } from '../storage';
import { isReviewDrill } from './review';

type Response = Pick<Grade, 'selected' | 'correct' | 'spanResponses'> & { firstAt?: number };
export type HistoryEntry = Pick<Attempt, 'id' | 'mode' | 'version' | 'draft' | 'status' | 'createdAt'
  | 'updatedAt' | 'submittedAt' | 'integrityWarning' | 'exam'> & {
  questions: Pick<Attempt['questions'][number], 'id' | 'family' | 'status' | 'skill' | 'pool'>[];
  results: Record<string, Response>;
};

export const hasResponse = (grade: Response) =>
  grade.selected !== null || Object.keys(grade.spanResponses ?? {}).length > 0;

export function historyEntry(a: Attempt, firstTimes: Map<string, number>): HistoryEntry {
  const { id, mode, version, draft, status, createdAt, updatedAt, submittedAt, integrityWarning, exam } = a;
  return {
    id, mode, version, draft, status, createdAt, updatedAt, submittedAt, integrityWarning, exam,
    questions: a.questions.map(({ id, family, status, skill, pool }) => ({ id, family, status, skill, pool })),
    results: Object.fromEntries(Object.entries(a.results).map(([key, { selected, correct, spanResponses }]) =>
      [key, { selected, correct, spanResponses, firstAt: firstTimes.get(key) }])),
  };
}

export function firstGrades(events: AnswerEvent[]) {
  const times = new Map<string, number>();
  for (const e of events) {
    if (e.first && (e.event === 'check' || e.event === 'submit')) {
      times.set(e.questionId, Math.min(times.get(e.questionId) ?? e.at, e.at));
    }
  }
  return times;
}

export function* submittedQuestions(attempts: HistoryEntry[], version: string) {
  for (const a of attempts) {
    if (a.status !== 'completed' || a.draft || a.version !== version || a.exam) continue;
    for (const q of a.questions) {
      if (q.status === 'study' && !isReviewDrill(q.id) && a.results[q.id] && hasResponse(a.results[q.id])) yield q;
    }
  }
}

export type CoverageRow = {
  version: string;
  kind: 'skill' | 'exam';
  id: string;
  practice: Set<string>;
  'topic-test': Set<string>;
  finishedSize?: number;
};

export function coverageChanges(attempts: HistoryEntry[], version: string) {
  const rows = new Map<string, CoverageRow>();
  function get(kind: CoverageRow['kind'], id: string) {
    const key = kind + '/' + id;
    let row = rows.get(key);
    if (!row) {
      row = { version, kind, id, practice: new Set(), 'topic-test': new Set() };
      rows.set(key, row);
    }
    return row;
  }
  for (const q of submittedQuestions(attempts, version)) get('skill', q.skill)[q.pool].add(q.id);
  for (const a of attempts) {
    if (!a.exam || a.status !== 'completed' || a.draft || a.version !== version) continue;
    const row = get('exam', a.exam.id);
    let answered = 0;
    for (const q of a.questions) {
      if (a.results[q.id] && hasResponse(a.results[q.id])) {
        row['topic-test'].add(q.id);
        answered++;
      }
    }
    if (!a.integrityWarning && answered === a.questions.length) row.finishedSize = answered;
  }
  return [...rows.values()];
}
