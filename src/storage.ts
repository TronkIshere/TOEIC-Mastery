import { coverageChanges, firstGrades, hasResponse, historyEntry, type HistoryEntry, type CoverageRow } from './common/history';
import { examSize, readingMs, readingStart } from './common/exam-format';
import { reviewCode, sameReviewType } from './common/review';
import Dexie, { type EntityTable } from 'dexie';
import { z } from 'zod';
import { answerSchema, questionSchema, stimulusSchema, studyVersion, validateAnswer } from './content';
import type { Answer, Question, Stimulus } from './content';

export const modes = ['practice', 'structure-practice', 'structure-test', 'topic-test', 'mixed-test', 'part-practice', 'part-test', 'review', 'full-mock'] as const;
const modeSchema = z.enum(modes);
export type Mode = z.infer<typeof modeSchema>;
export const isTest = (mode: Mode) => mode.endsWith('test') || mode === 'full-mock';
const timestamp = z.number().int().nonnegative();
const choices = z.record(z.string(), z.string());
const grade = z.object({
  selected: z.string().nullable(), correct: z.boolean(), answer: answerSchema,
  score: z.number().min(0).max(1).optional(), spanResults: z.record(z.string(), z.boolean()).optional(),
  judgedRubric: choices.optional(), spanResponses: choices.optional(),
});
const attemptSchema = z.object({
  id: z.uuid(), version: z.string(), draft: z.boolean(), mode: modeSchema,
  status: z.enum(['active', 'completed', 'abandoned', 'interrupted']), createdAt: timestamp,
  updatedAt: timestamp, submittedAt: timestamp.optional(), deadline: timestamp.optional(),
  integrityWarning: z.boolean(), index: z.number().int().nonnegative(),
  sequence: z.number().int().nonnegative(),
  questions: z.array(questionSchema).min(1).max(examSize),
  stimuli: z.record(z.string(), stimulusSchema), selections: choices,
  spanSelections: z.record(z.string(), choices).default({}),
  flags: z.array(z.string()), results: z.record(z.string(), grade),
  playedStimuli: z.array(z.string()).default([]),
  reviewId: z.string().optional(),
  exam: z.object({ id: z.string(), section: z.enum(['listening', 'reading']), sectionStartedAt: timestamp }).optional(),
}).superRefine((a, ctx) => {
  const questions = new Map(a.questions.map(q => [q.id, q]));
  const examStatus = a.draft ? 'draft' : a.version === studyVersion ? 'study' : 'published';
  if (questions.size !== a.questions.length || a.index >= a.questions.length || (a.mode === 'full-mock') !== Boolean(a.exam)
      || (a.exam && (a.questions.length !== examSize || a.questions.some(q => q.status !== examStatus)))
      || (a.exam?.section === 'reading' && (a.index < readingStart(a.questions) || !a.deadline))
      || a.updatedAt < a.createdAt || (a.deadline !== undefined && a.deadline < a.createdAt)
      || (a.status === 'completed' && (a.submittedAt === undefined
          || a.submittedAt < a.createdAt || Object.keys(a.results).length !== a.questions.length))) {
    ctx.addIssue({ code: 'custom', message: 'Tiến trình phiên không hợp lệ.' });
  }
  for (const [id, choice] of Object.entries(a.selections)) {
    if (!questions.get(id)?.options.some(o => o.id === choice)) {
      ctx.addIssue({ code: 'custom', message: 'Lựa chọn không khớp câu hỏi.' });
    }
  }
  for (const [id, result] of Object.entries(a.results)) {
    const q = questions.get(id);
    if (!q || !q.options.some(option => option.id === result.answer.answerId)
        || (result.selected !== null && !q.options.some(option => option.id === result.selected))
        || (q.roleTask ? result.correct !== (result.score === 1)
          : result.correct !== (result.selected === result.answer.answerId))) {
      ctx.addIssue({ code: 'custom', message: 'Lời giải không khớp câu hỏi.' });
    }
  }
});
const eventSchema = z.object({
  id: z.string(), attemptId: z.uuid(), questionId: z.string(), event: z.enum(['select', 'check', 'retry', 'submit']),
  at: timestamp, selected: z.string().nullable(), correct: z.boolean().optional(), first: z.boolean(),
});
const reviewSchema = z.object({
  id: z.string(), attemptId: z.uuid(), questionId: z.string(), skill: z.string(),
  errorCode: z.string().optional(), draft: z.boolean(), updatedAt: timestamp, dueAt: timestamp,
  wrongCount: z.number().int().positive(), notes: z.string().max(4000),
  step: z.number().int().min(0).max(4).optional(),
});
const lessonSchema = z.object({
  id: z.string(), visitedAt: timestamp, completed: z.boolean(), bookmarked: z.boolean(),
});
const lexemeSchema = z.object({
  id: z.string(), dueAt: timestamp, step: z.number().int().min(0).max(4), updatedAt: timestamp,
  mastered: z.boolean().optional(),
  lastQuiz: z.object({ at: timestamp, correct: z.boolean() }).optional(),
});
const settingsSchema = z.object({
  id: z.literal('settings'), updatedAt: timestamp, theme: z.enum(['light', 'dark']),
  font: z.enum(['normal', 'large']), reading: z.enum(['sans', 'serif']), motion: z.boolean().optional(),
  chartSpeed: z.enum(['slow', 'normal', 'fast']).optional(),
});
const backupData = z.object({
  format: z.literal('english900-progress'), schemaVersion: z.literal(1), exportedAt: timestamp,
  attempts: z.array(attemptSchema), events: z.array(eventSchema), reviews: z.array(reviewSchema),
  lessons: z.array(lessonSchema), lexemes: z.array(lexemeSchema), settings: z.array(settingsSchema).max(1),
});
const backupSchema = backupData.extend({ checksum: z.string().regex(/^[a-f0-9]{64}$/) });

export type Attempt = z.infer<typeof attemptSchema>;
export type Grade = z.infer<typeof grade>;
export type AnswerEvent = z.infer<typeof eventSchema>;
export type Review = z.infer<typeof reviewSchema>;
export type LessonState = z.infer<typeof lessonSchema>;
type LexemeState = z.infer<typeof lexemeSchema>;
export type Settings = z.infer<typeof settingsSchema>;
export type Backup = z.infer<typeof backupSchema>;
export { hasResponse };
export const isAnswered = (attempt: Attempt, questionId: string) =>
  questionId in attempt.selections || Object.keys(attempt.spanSelections[questionId] ?? {}).length > 0;

export const db = new Dexie('toeic-mastery-english900-study-local') as Dexie & {
  attempts: EntityTable<Attempt, 'id'>;
  history: EntityTable<HistoryEntry, 'id'>;
  coverage: Dexie.Table<CoverageRow, [string, string, string]>;
  exposures: EntityTable<{ id: string }, 'id'>;
  events: EntityTable<AnswerEvent, 'id'>;
  reviews: EntityTable<Review, 'id'>;
  lessons: EntityTable<LessonState, 'id'>;
  lexemes: EntityTable<LexemeState, 'id'>;
  settings: EntityTable<Settings, 'id'>;
};
db.version(1).stores({
  attempts: 'id,status,updatedAt,submittedAt',
  events: 'id,attemptId,questionId',
  reviews: 'id,dueAt,skill',
  lessons: 'id,visitedAt',
  lexemes: 'id,dueAt',
  settings: 'id',
});

// Derived data stays out of backups. Migrate a bounded batch of full sessions at a time.
db.version(2).stores({
  history: 'id,updatedAt,submittedAt',
  coverage: '[version+kind+id],version',
  exposures: 'id',
}).upgrade(async tx => {
  const ids = await tx.table<Attempt, string>('attempts').toCollection().primaryKeys();
  for (let i = 0; i < ids.length; i += 20) {
    const batch = await tx.table<Attempt, string>('attempts').bulkGet(ids.slice(i, i + 20));
    for (const a of batch) if (a) await indexAttempt(a);
  }
});

const prefix = (draft: boolean) => draft ? 'draft/' : 'public/';

export async function seenFamilies(draft: boolean) {
  const start = prefix(draft);
  const keys = await db.exposures.where(':id').startsWith(start).primaryKeys();
  return new Set(keys.map(key => key.slice(start.length)));
}

export async function submittedIds(version: string, skills: string[]) {
  const rows = await db.coverage.bulkGet(skills.map(id => [version, 'skill', id]));
  return new Set(rows.flatMap(row => row ? [...row.practice, ...row['topic-test']] : []));
}

async function updateCoverage(a: Attempt) {
  const changes = coverageChanges([a], a.version);
  if (!changes.length) return;
  const previous = await db.coverage.bulkGet(changes.map(row => [row.version, row.kind, row.id]));
  changes.forEach((row, i) => {
    const old = previous[i];
    if (!old) return;
    for (const pool of ['practice', 'topic-test'] as const) {
      for (const id of old[pool]) row[pool].add(id);
    }
    row.finishedSize ??= old.finishedSize;
  });
  await db.coverage.bulkPut(changes);
}

async function indexAttempt(a: Attempt) {
  const families = new Set(a.questions.map(q => prefix(a.draft) + q.family));
  await db.exposures.bulkPut([...families].map(id => ({ id })));
  const events = Object.keys(a.results).length ? await db.events.where('attemptId').equals(a.id).toArray() : [];
  await db.history.put(historyEntry(a, firstGrades(events)));
  if (a.status === 'completed') await updateCoverage(a);
}

export type StudyChange =
  | { kind: 'lessons'; ids: string[] }
  | { kind: 'word'; id: string }
  | { kind: 'grade'; before: Attempt; after: Attempt };

const progressListeners = new Set<(change: StudyChange) => void>();

export function onStudyChange(listener: (change: StudyChange) => void) {
  progressListeners.add(listener);
  return () => { progressListeners.delete(listener); };
}

function notifyProgress(change: StudyChange) {
  for (const listener of progressListeners) listener(change);
}

type Change =
  | { type: 'select'; questionId: string; optionId: string }
  | { type: 'select-span'; questionId: string; spanId: string; role: string }
  | { type: 'flag'; questionId: string }
  | { type: 'move'; index: number }
  | { type: 'check'; questionId: string; answer: Answer }
  | { type: 'start-clip'; stimulusId: string }
  | { type: 'submit'; answers: Record<string, Answer> }
  | { type: 'begin-reading' }
  | { type: 'interrupt' }
  | { type: 'abandon' };

const day = 86_400_000;
const intervals = [1, 3, 7, 14, 30];

async function scheduleReview(row: Review, correct: boolean, now: number) {
  const step = correct ? Math.min((row.step ?? 0) + 1, intervals.length - 1) : 0;
  await db.reviews.update(row.id, { step, updatedAt: now, dueAt: now + intervals[step] * day });
}

export async function createAttempt(input: {
  version: string; draft: boolean; mode: Mode; questions: Question[];
  stimuli: Record<string, Stimulus>; minutes: number; examId?: string; reviewId?: string;
}) {
  const createdAt = Date.now();
  const attempt = attemptSchema.parse({
    ...input, id: crypto.randomUUID(), status: 'active', createdAt, updatedAt: createdAt,
    deadline: input.minutes > 0 ? createdAt + input.minutes * 60_000 : undefined,
    index: 0, sequence: 0, selections: {}, flags: [], results: {}, integrityWarning: false,
    exam: input.examId ? { id: input.examId, section: 'listening', sectionStartedAt: createdAt } : undefined,
  });
  await db.transaction('rw', db.attempts, db.exposures, db.history, async () => {
    if (isTest(attempt.mode) && !attempt.exam && (attempt.draft || attempt.version !== studyVersion)) {
      const seen = await db.exposures.bulkGet(attempt.questions.map(q => prefix(attempt.draft) + q.family));
      if (seen.some(Boolean)) {
        throw new Error('Một nhóm câu đã xuất hiện trong phiên khác. Hãy chọn lại bộ câu hỏi.');
      }
    }
    await db.attempts.add(attempt);
    await indexAttempt(attempt);
  });
  return attempt;
}

export function remaining(deadline: number, wallNow: number, monotonicProjection: number) {
  return Math.max(0, deadline - Math.max(wallNow, monotonicProjection));
}

export function evaluate(q: Question, answer: Answer, selected: string | null, spans: Record<string, string> = {}): Grade {
  if (!q.roleTask) return { selected, correct: selected === answer.answerId, answer };
  const checked = validateAnswer(q, answer);
  const best = checked.spanRubrics!.map(rubric => ({
    rubric,
    spanResults: Object.fromEntries(q.roleTask!.spans.map(span => [span.id, spans[span.id] === rubric[span.id]])),
    count: q.roleTask!.spans.filter(span => spans[span.id] === rubric[span.id]).length,
  })).reduce((best, current) => current.count > best.count ? current : best);
  const score = best.count / q.roleTask.spans.length;
  return { selected, correct: score === 1, answer, score, spanResults: best.spanResults, judgedRubric: best.rubric,
    spanResponses: spans };
}

export async function changeAttempt(id: string, sequence: number, change: Change, clockNow = Date.now()) {
  let before: Attempt | undefined;
  const saved = await db.transaction('rw', [db.attempts, db.events, db.reviews, db.history, db.coverage], async () => {
    const attempt = await db.attempts.get(id);
    if (!attempt) throw new Error('Không tìm thấy phiên.');
    if (attempt.status === 'completed' && change.type === 'submit') return attempt;
    if (attempt.status !== 'active') throw new Error('Phiên đã kết thúc.');
    if (sequence !== attempt.sequence) throw new Error('Phiên vừa thay đổi ở thẻ khác. Hãy thử lại sau khi đồng bộ.');
    if (!attempt.draft && attempt.version === studyVersion &&
        (change.type === 'submit' || (change.type === 'check' && !attempt.results[change.questionId]))) {
      before = { ...attempt, results: { ...attempt.results } };
    }
    const now = Math.max(attempt.updatedAt, clockNow, Date.now());
    if (change.type !== 'submit' && change.type !== 'abandon' && attempt.deadline !== undefined && now >= attempt.deadline) {
      throw new Error('Đã hết thời gian làm bài.');
    }
    if (Math.abs(clockNow - Date.now()) > 5000 || Date.now() < attempt.updatedAt - 5000) {
      attempt.integrityWarning = true;
    }
    const boundary = attempt.exam ? readingStart(attempt.questions) : 0;
    const inSection = (index: number) => !attempt.exam || (attempt.exam.section === 'listening' ? index < boundary : index >= boundary);
    if (change.type === 'begin-reading') {
      if (attempt.exam?.section !== 'listening') throw new Error('Phần Listening đã kết thúc.');
      attempt.exam = { ...attempt.exam, section: 'reading', sectionStartedAt: now };
      attempt.deadline = now + readingMs;
      attempt.index = boundary;
    }
    if (change.type === 'interrupt') {
      if (attempt.exam?.section !== 'listening') throw new Error('Phiên không ở phần Listening.');
      attempt.status = 'interrupted';
      attempt.integrityWarning = true;
    }
    if (change.type === 'start-clip') {
      if (attempt.mode !== 'part-test' || !attempt.stimuli[change.stimulusId]?.audio
          || attempt.playedStimuli.includes(change.stimulusId)) {
        throw new Error('Bản ghi này không thể phát thêm trong phiên.');
      }
      attempt.playedStimuli.push(change.stimulusId);
    }
    async function gradeQuestion(q: Question, answer: Answer, event: 'check' | 'submit') {
      const a = attempt!;
      const selected = a.selections[q.id] ?? null;
      const result = evaluate(q, answer, selected, a.spanSelections[q.id]);
      const correct = result.correct;
      const first = !(q.id in a.results);
      if (first) a.results[q.id] = result;
      await db.events.add({ id: crypto.randomUUID(), attemptId: id, questionId: q.id,
        event: first ? event : 'retry', at: now, selected, correct, first });
      const key = `${a.draft ? 'draft' : 'published'}:${q.id}`;
      if (first && hasResponse(result)) {
        const source = a.mode === 'review' && a.reviewId ? a.reviewId : key;
        const row = await db.reviews.get(source);
        if (row && row.draft === a.draft && row.skill === q.skill && (correct || source !== key)) {
          if (source !== key) {
            const origin = await db.attempts.get(row.attemptId);
            const original = origin?.questions.find(item => item.id === row.questionId);
            const sourceCode = reviewCode(row.questionId, origin?.results[row.questionId]?.answer.errorCode ?? row.errorCode);
            if (original && origin?.version === a.version && sameReviewType(original, q)
                && sourceCode === reviewCode(q.id, answer.errorCode)) {
              await scheduleReview(row, correct, now);
            }
          } else {
            await scheduleReview(row, correct, now);
          }
        }
      }
      if (first && hasResponse(result) && !correct) {
        const old = await db.reviews.get(key);
        await db.reviews.put({ id: key, attemptId: id, questionId: q.id, skill: q.skill,
          errorCode: answer.errorCode, draft: a.draft, updatedAt: now, step: 0,
          dueAt: now + day, wrongCount: (old?.wrongCount ?? 0) + 1, notes: old?.notes ?? '' });
      }
    }
    if (change.type === 'move') {
      if (!Number.isInteger(change.index) || !attempt.questions[change.index] || !inSection(change.index)) throw new Error('Câu nằm ngoài phạm vi điều hướng.');
      attempt.index = change.index;
    }
    if (change.type === 'select' || change.type === 'select-span' || change.type === 'flag' || change.type === 'check') {
      const q = attempt.questions.find(item => item.id === change.questionId);
      if (!q || !inSection(attempt.questions.indexOf(q))) throw new Error('Câu hỏi không có trong phần đang làm.');
      if (change.type === 'select') {
        if (q.roleTask || !q.options.some(o => o.id === change.optionId)) throw new Error('Lựa chọn không hợp lệ.');
        attempt.selections[q.id] = change.optionId;
        await db.events.add({ id: crypto.randomUUID(), attemptId: id, questionId: q.id,
          event: 'select', at: now, selected: change.optionId, first: false });
      } else if (change.type === 'select-span') {
        if (!q.roleTask?.spans.some(s => s.id === change.spanId) || !q.roleTask.roles.some(r => r.id === change.role)) {
          throw new Error('Cụm từ hoặc nhãn không hợp lệ.');
        }
        const mapping = { ...attempt.spanSelections[q.id] };
        if (q.task === 'order') {
          const occupied = Object.keys(mapping).find(id => mapping[id] === change.role && id !== change.spanId);
          if (occupied && mapping[change.spanId]) mapping[occupied] = mapping[change.spanId];
          else if (occupied) delete mapping[occupied];
        }
        attempt.spanSelections[q.id] = { ...mapping, [change.spanId]: change.role };
        await db.events.add({ id: crypto.randomUUID(), attemptId: id, questionId: q.id,
          event: 'select', at: now, selected: `${change.spanId}:${change.role}`, first: false });
      } else if (change.type === 'flag') {
        attempt.flags = attempt.flags.includes(q.id) ? attempt.flags.filter(flag => flag !== q.id) : [...attempt.flags, q.id];
      } else {
        if (isTest(attempt.mode) || !isAnswered(attempt, q.id)) throw new Error('Không thể kiểm tra lựa chọn này.');
        await gradeQuestion(q, validateAnswer(q, change.answer), 'check');
      }
    }
    if (change.type === 'submit') {
      if (attempt.exam?.section === 'listening') throw new Error('Cần hoàn thành phần Listening trước khi nộp.');
      for (const q of attempt.questions) {
        if (!attempt.results[q.id]) await gradeQuestion(q, validateAnswer(q, change.answers[q.id]), 'submit');
      }
      attempt.status = 'completed';
      attempt.submittedAt = now;
    }
    if (change.type === 'abandon') attempt.status = 'abandoned';
    attempt.updatedAt = now;
    attempt.sequence++;
    await db.attempts.put(attempt);
    if (change.type === 'check' || change.type === 'submit' || attempt.status !== 'active' || attempt.integrityWarning) {
      const prior = await db.history.get(id);
      const times = new Map(Object.keys(attempt.results).map(qid => [qid, prior?.results[qid]?.firstAt ?? now]));
      await db.history.put(historyEntry(attempt, times));
      if (change.type === 'submit') await updateCoverage(attempt);
    }
    return attempt;
  });
  if (before) notifyProgress({ kind: 'grade', before, after: saved });
  return saved;
}

export async function setLessonCompletion(ids: string[], completed: boolean) {
  const visitedAt = Date.now();
  const added = await db.transaction('rw', db.lessons, async () => {
    const existing = await db.lessons.bulkGet(ids);
    await db.lessons.bulkPut(ids.map((id, i) => ({
      id, bookmarked: false, ...existing[i], completed, visitedAt,
    })));
    return completed ? ids.filter((_, i) => !existing[i]?.completed) : [];
  });
  if (added.length) notifyProgress({ kind: 'lessons', ids: added });
}

export async function recordLesson(id: string, change: Partial<Pick<LessonState, 'completed' | 'bookmarked'>> = {}) {
  await db.transaction('rw', db.lessons, async () => {
    const existing = await db.lessons.get(id);
    await db.lessons.put({ id, completed: false, bookmarked: false, ...existing, ...change, visitedAt: Date.now() });
  });
}

// In older backups, step zero could mean either a first success or a lapse.
export const isMastered = (state?: LexemeState) => state?.mastered ?? (state?.step ?? 0) > 0;

export async function recordLexeme(id: string, remembered: boolean) {
  const added = await db.transaction('rw', db.lexemes, async () => {
    const existing = await db.lexemes.get(id);
    const step = remembered ? Math.min((existing?.step ?? -1) + 1, intervals.length - 1) : 0;
    const now = Date.now();
    await db.lexemes.put({ ...existing, id, mastered: remembered, step, updatedAt: now, dueAt: now + day * intervals[step] });
    return remembered && !isMastered(existing);
  });
  if (added) notifyProgress({ kind: 'word', id });
}

export async function saveVocabularyQuiz(results: { id: string; correct: boolean }[]) {
  await db.transaction('rw', db.lexemes, async () => {
    const rows = await db.lexemes.bulkGet(results.map(r => r.id));
    const at = Date.now();
    if (rows.some(row => !row)) throw new Error('Dữ liệu từ đã thay đổi. Hãy mở lại bài kiểm tra.');
    await db.lexemes.bulkPut(rows.map((row, i) => ({
      ...row!, lastQuiz: { at, correct: results[i].correct },
    })));
  });
}

export function vocabularyProgress(states: LexemeState[]) {
  let mastered = 0, correct = 0, total = 0, latest = 0;
  for (const state of states) {
    if (isMastered(state)) mastered++;
    const quiz = state.lastQuiz;
    if (!quiz || quiz.at < latest) continue;
    if (quiz.at > latest) {
      latest = quiz.at;
      total = correct = 0;
    }
    total++;
    if (quiz.correct) correct++;
  }
  return { mastered, total, correct };
}

const tables = [db.history, db.exposures, db.coverage, db.attempts, db.events, db.reviews, db.lessons, db.lexemes, db.settings];

async function checksum(data: z.infer<typeof backupData>) {
  const bytes = new TextEncoder().encode(JSON.stringify(data));
  const hash = await crypto.subtle.digest('SHA-256', bytes);
  return Array.from(new Uint8Array(hash), value => value.toString(16).padStart(2, '0')).join('');
}

export async function exportBackup(): Promise<Backup> {
  const data = await db.transaction('r', tables, async () => backupData.parse({
    format: 'english900-progress', schemaVersion: 1, exportedAt: Date.now(),
    attempts: await db.attempts.toArray(), events: await db.events.toArray(), reviews: await db.reviews.toArray(),
    lessons: await db.lessons.toArray(), lexemes: await db.lexemes.toArray(), settings: await db.settings.toArray(),
  }));
  return { ...data, checksum: await checksum(data) };
}

export async function parseBackup(raw: string) {
  const parsed = backupSchema.parse(JSON.parse(raw));
  const { checksum: expected, ...data } = parsed;
  if (await checksum(data) !== expected) throw new Error('Mã kiểm tra của bản sao lưu không khớp.');
  for (const records of [data.attempts, data.events, data.reviews, data.lessons, data.lexemes, data.settings]) {
    if (new Set(records.map(r => r.id)).size !== records.length) throw new Error('Bản sao lưu chứa ID trùng.');
  }
  const attempts = new Map(data.attempts.map(a => [a.id, new Set(a.questions.map(q => q.id))]));
  if ([...data.events, ...data.reviews].some(r => !attempts.get(r.attemptId)?.has(r.questionId))) {
    throw new Error('Bản sao lưu chứa sự kiện không có phiên tương ứng.');
  }
  return parsed;
}

export async function mergeBackup(backup: Backup) {
  return db.transaction('rw', tables, async () => {
    const identity = new Set<string>();
    let added = 0;
    let conflicts = 0;
    for (const a of backup.attempts) {
      const existing = await db.attempts.get(a.id);
      if (!existing) {
        await db.attempts.add(a);
        identity.add(a.id);
        added++;
      } else if (JSON.stringify(attemptSchema.parse(existing)) === JSON.stringify(a)) {
        identity.add(a.id);
      } else {
        conflicts++;
      }
    }
    for (const e of backup.events) {
      if (identity.has(e.attemptId) && !await db.events.get(e.id)) { await db.events.add(e); added++; }
    }
    for (const a of backup.attempts) if (identity.has(a.id)) await indexAttempt(a);
    for (const r of backup.reviews) {
      if (identity.has(r.attemptId) && !await db.reviews.get(r.id)) { await db.reviews.add(r); added++; }
    }
    for (const lesson of backup.lessons) {
      if (!await db.lessons.get(lesson.id)) { await db.lessons.add(lesson); added++; }
    }
    for (const item of backup.lexemes) {
      if (!await db.lexemes.get(item.id)) { await db.lexemes.add(item); added++; }
    }
    const preference = backup.settings[0];
    if (preference && !await db.settings.get(preference.id)) { await db.settings.add(preference); added++; }
    return { added, conflicts };
  });
}

export const clearProgress = () => db.transaction('rw', tables, async () => {
  for (const table of tables) await table.clear();
});
