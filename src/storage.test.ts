import 'fake-indexeddb/auto';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { changeAttempt, clearProgress, createAttempt, db, evaluate, exportBackup, mergeBackup, parseBackup, remaining } from './storage';
import type { Answer, Question } from './content';

const question: Question = {
  id: 'example-question', revision: 1, type: 'mcq', skill: 'part-5', family: 'family-1',
  nodeIds: ['h0089'], status: 'draft', pool: 'practice', stem: 'Which choice?',
  options: [{ id: 'A', text: 'First choice' }, { id: 'B', text: 'Second choice' }],
};
const key: Answer = { answerId: 'B', rationale: { A: 'Sau mốc.', B: 'Đúng mốc.' },
  correctReasonVi: 'Đúng mốc.', ruleVi: 'Đọc mốc.', recognitionTipVi: 'Xác định mốc.', evidence: 'Mốc.' };

beforeEach(async () => { vi.restoreAllMocks(); await clearProgress(); });

describe('IndexedDB session transactions', () => {
  it('saves the first grade, records retries separately, and submits idempotently', async () => {
    let attempt = await createAttempt({ version: 'authoring-test', draft: true, mode: 'practice', questions: [question], stimuli: {}, minutes: 0 });
    attempt = await changeAttempt(attempt.id, attempt.sequence, { type: 'select', questionId: question.id, optionId: 'A' });
    attempt = await changeAttempt(attempt.id, attempt.sequence, { type: 'check', questionId: question.id, answer: key });
    attempt = await changeAttempt(attempt.id, attempt.sequence, { type: 'select', questionId: question.id, optionId: 'B' });
    attempt = await changeAttempt(attempt.id, attempt.sequence, { type: 'check', questionId: question.id, answer: key });
    const saved = await changeAttempt(attempt.id, attempt.sequence, { type: 'submit', answers: {} });
    expect(saved.results[question.id]).toMatchObject({ selected: 'A', correct: false });
    expect(await db.reviews.count()).toBe(1);
    expect((await db.events.toArray()).filter(e => e.event === 'retry')).toHaveLength(1);
    expect(await changeAttempt(attempt.id, 0, { type: 'submit', answers: {} })).toEqual(saved);
  });

  it('rejects stale writers and late answers, and rolls back an invalid submission', async () => {
    const attempt = await createAttempt({ version: 'authoring-test', draft: true, mode: 'topic-test', questions: [question], stimuli: {}, minutes: 5 });
    const saved = await changeAttempt(attempt.id, 0, { type: 'select', questionId: question.id, optionId: 'A' });
    await expect(changeAttempt(attempt.id, 0, { type: 'select', questionId: question.id, optionId: 'B' })).rejects.toThrow(/thẻ khác/);
    await expect(changeAttempt(attempt.id, saved.sequence, { type: 'select', questionId: question.id, optionId: 'B' },
      attempt.deadline!)).rejects.toThrow(/hết thời gian/);
    await expect(changeAttempt(attempt.id, saved.sequence, { type: 'submit', answers: {} })).rejects.toThrow(/lời giải/);
    expect(await db.attempts.get(attempt.id)).toEqual(saved);
    expect(await db.events.count()).toBe(1);
  });

  it('round-trips validated backup data and rejects tampering', async () => {
    const attempt = await createAttempt({ version: 'authoring-test', draft: true, mode: 'practice', questions: [question], stimuli: {}, minutes: 0 });
    const backup = await exportBackup();
    await expect(parseBackup(JSON.stringify({ ...backup, schemaVersion: 999 }))).rejects.toThrow();
    await expect(parseBackup(JSON.stringify({ ...backup, exportedAt: backup.exportedAt + 1 }))).rejects.toThrow(/không khớp/);
    await clearProgress();
    const parsed = await parseBackup(JSON.stringify(backup));
    expect(await mergeBackup(parsed)).toEqual({ added: 1, conflicts: 0 });
    expect(await mergeBackup(parsed)).toEqual({ added: 0, conflicts: 0 });
    expect(await db.attempts.get(attempt.id)).toEqual(attempt);
  });

  it('uses monotonic elapsed time when the system clock moves backwards', () => {
    expect(remaining(500, 20, 200)).toBe(300);
    expect(remaining(500, 800, 200)).toBe(0);
  });

  it('awards partial credit against one complete accepted analysis', async () => {
    const structure: Question = { ...question, type: 'span-role', roleTask: {
      spans: [{ id: 'subject', text: 'The items' }, { id: 'verb', text: 'have arrived' }],
      roles: [{ id: 's', text: 'Chủ ngữ' }, { id: 'v', text: 'Động từ' }],
    } };
    const answer = { ...key, spanRubrics: [{ subject: 's', verb: 'v' }] };
    const attempt = await createAttempt({ version: 'fixture', draft: true, mode: 'structure-practice', questions: [structure], stimuli: {}, minutes: 0 });
    const chosen = await changeAttempt(attempt.id, 0, { type: 'select-span', questionId: structure.id, spanId: 'subject', role: 's' });
    const checked = await changeAttempt(attempt.id, chosen.sequence, { type: 'check', questionId: structure.id, answer });
    expect(checked.results[structure.id]).toMatchObject({ score: 0.5, correct: false, spanResults: { subject: true, verb: false } });
    expect(evaluate(structure, answer, null, { subject: 's', verb: 'v' })).toMatchObject({ score: 1, correct: true });
  });

  it('moves to Reading once and locks Listening answers', async () => {
    const questions = Array.from({ length: 200 }, (_, i): Question =>
      ({ ...question, id: `q-${i}`, status: 'published', part: i < 100 ? 2 : 5 }));
    const attempt = await createAttempt({ version: 'fixture', draft: false, mode: 'full-mock', examId: 'mock-fixture', questions, stimuli: {}, minutes: 0 });
    await expect(changeAttempt(attempt.id, 0, { type: 'move', index: 100 })).rejects.toThrow();
    const reading = await changeAttempt(attempt.id, 0, { type: 'begin-reading' });
    expect(reading.index).toBe(100);
    expect(reading.deadline! - reading.exam!.sectionStartedAt).toBe(4_500_000);
    await expect(changeAttempt(attempt.id, 1, { type: 'begin-reading' })).rejects.toThrow();
    await expect(changeAttempt(attempt.id, 1, { type: 'select', questionId: 'q-0', optionId: 'B' })).rejects.toThrow();
    expect(await db.attempts.get(attempt.id)).toEqual(reading);
  });
});
