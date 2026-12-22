import 'fake-indexeddb/auto';
import Dexie from 'dexie';
import { examScores, readingStart } from './common/exam-format';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { changeAttempt, clearProgress, createAttempt, db, evaluate, exportBackup, isMastered, mergeBackup,
  seenFamilies, submittedIds, onStudyChange, parseBackup, recordLesson, recordLexeme, remaining, saveVocabularyQuiz, setLessonCompletion, vocabularyProgress } from './storage';
import { loadLearningHistory, topicTotals, submittedQuestions, activityWindow, curriculumProgress, localDay, longestStreak, progressPercent, summarizeLearning, topicProgress } from './learning-stats';
import { makeQuiz } from './vocabulary-quiz';
import { unlockedBy } from './study-awards';
import { studyVersion } from './content';
import type { Answer, Node, Question } from './content';

const question: Question = {
  id: 'example-question', revision: 1, type: 'mcq', skill: 'part-5', family: 'family-1',
  nodeIds: ['h0089'], status: 'draft', pool: 'practice', stem: 'Which choice?',
  options: [{ id: 'A', text: 'First choice' }, { id: 'B', text: 'Second choice' }],
};
const key: Answer = { answerId: 'B', rationale: { A: 'Sau mốc.', B: 'Đúng mốc.' },
  correctReasonVi: 'Đúng mốc.', ruleVi: 'Đọc mốc.', recognitionTipVi: 'Xác định mốc.', evidence: 'Mốc.' };

beforeEach(async () => { vi.restoreAllMocks(); await clearProgress(); });

describe('IndexedDB session transactions', () => {
  it('notifies on the fifth correct check without replaying on retry or submit', async () => {
    const catalog = { version: studyVersion, status: 'study' as const, topicIds: ['part-5'], vocabNodes: [],
      mocks: [], skills: [{ id: 'part-5', title: 'Part 5', kind: 'grammar', nodeIds: [], approved: 0,
        target: 300, families: 5, draftPractice: 0, draftTest: 0, studyPractice: 200, studyCheck: 100 }] };
    const questions = Array.from({ length: 5 }, (_, i): Question => ({
      ...question, id: `item-${i}`, family: `family-${i}`, status: 'study',
    }));
    let attempt = await createAttempt({ version: studyVersion, draft: false, mode: 'practice', questions, stimuli: {}, minutes: 0 });
    const changes: Parameters<typeof unlockedBy>[0][] = [];
    const unsubscribe = onStudyChange(change => changes.push(change));
    try {
      for (const q of questions) {
        attempt = await changeAttempt(attempt.id, attempt.sequence, { type: 'select', questionId: q.id, optionId: 'B' });
        attempt = await changeAttempt(attempt.id, attempt.sequence, { type: 'check', questionId: q.id, answer: key });
        const titles = (await unlockedBy(changes.at(-1)!, catalog, [])).map(b => b.title);
        expect(titles).toEqual(q === questions[4] ? ['Vào guồng'] : []);
      }
      attempt = await changeAttempt(attempt.id, attempt.sequence, { type: 'check', questionId: questions[4].id, answer: key });
      expect(changes).toHaveLength(5);
      await changeAttempt(attempt.id, attempt.sequence, { type: 'submit', answers: {} });
      expect(await unlockedBy(changes[5], catalog, [])).toEqual([]);
    } finally {
      unsubscribe();
    }
  });

  it('counts chapter introductions and part lessons once, excluding navigational headings', () => {
    const node = (id: string, parentId: string | null, level: Node['level'], hasLesson = true): Node => ({
      id, parentId, level, hasLesson, title: id, code: null, ordinal: 0, assessmentPolicy: 'learn-only',
    });
    const nodes = [node('part', null, 1), node('chapter', 'part', 2), node('lesson', 'chapter', 3),
      node('container', 'part', 2, false), node('child', 'container', 3), node('standalone', 'part', 2)];
    const result = curriculumProgress(nodes, new Set(['part', 'chapter', 'container', 'standalone', 'old']));
    expect(result).toMatchObject({ learned: 3, total: 5 });
    expect(result.chapters).toHaveLength(3);
    expect(result.groups.get('chapter')).toMatchObject({ learned: 1, total: 2, left: 1, next: 'lesson' });
    expect(result.groups.get('container')).toMatchObject({ learned: 0, total: 1, left: 1, next: 'child' });
    expect(result.groups.get('standalone')).toMatchObject({ learned: 1, total: 1, left: 0 });
    expect(result.parts[0]).toMatchObject({ learned: 3, total: 5, left: 2 });
  });

  it('counts submitted answers once per topic pool and excludes unfinished, blank and exam items', async () => {
    const catalog = { version: studyVersion, status: 'study' as const, topicIds: ['part-5'],
      mocks: [{ id: 'mock-01', studyPlayable: true, number: 1, ready: false, candidateRecords: 200 }], skills: [{
      id: 'part-5', title: 'Part 5', kind: 'grammar', nodeIds: [], approved: 0, target: 3, families: 3,
      draftPractice: 0, draftTest: 0, studyPractice: 2, studyCheck: 1,
    }] };
    const questions = ['first', 'second', 'check'].map((id, i): Question => ({
      ...question, id, status: 'study', pool: i === 2 ? 'topic-test' : 'practice',
    }));
    const active = await createAttempt({ version: studyVersion, draft: false, mode: 'practice', questions, stimuli: {}, minutes: 0 });
    const completed = { ...active, status: 'completed' as const,
      results: { first: evaluate(questions[0], key, 'A'), second: evaluate(questions[1], key, null), check: evaluate(questions[2], key, 'B') } };
    const all = { ...completed, results: { ...completed.results, second: evaluate(questions[1], key, 'B') } };
    const exam = { ...all, exam: { id: 'mock-01', section: 'reading' as const, sectionStartedAt: 1 } };
    expect(topicProgress(catalog, [completed, completed, exam, exam, { ...all, draft: true }, { ...all, version: 'old' },
      { ...all, status: 'active' }])).toMatchObject({ practice: 1, tests: 1, complete: 0, mocks: 1, examQuestions: 3, examGoal: 200 });
    const short = { ...catalog, mocks: [{ ...catalog.mocks[0], candidateRecords: 3 }] };
    expect(topicProgress(short, [exam, exam]).finishedExams).toBe(1);
    expect(topicProgress(short, [{ ...exam, results: completed.results }, { ...exam, integrityWarning: true }]).finishedExams).toBe(0);
    expect(topicProgress(catalog, [completed, all])).toMatchObject({ practice: 2, tests: 1, complete: 1 });
    expect(topicProgress(catalog, [completed, completed, exam]).rows).toEqual([
      { id: 'part-5', title: 'Part 5', practice: 1, practiceGoal: 2, tests: 1, testGoal: 1, left: 1 },
    ]);
    expect(topicProgress(catalog, [completed, all]).rows[0].left).toBe(0);
    expect(topicProgress({ ...catalog, topicIds: [] }, [completed, completed, exam])).toMatchObject({
      practice: 0, tests: 0, extra: 2, extraGoal: 3, examQuestions: 3, topics: 0, rows: [],
    });
  });

  it('keeps the longest calendar streak across breaks and unordered days', () => {
    const days = [4, 1, 2, 0, 5].map(offset => localDay(new Date(2026, 2, 7).getTime(), offset));
    expect(longestStreak(new Map(days.map(day => [day, { total: 1, correct: 0 }])))).toBe(3);
    expect(longestStreak(new Map())).toBe(0);
  });

  it('shows the first and last increments of large progress totals in Vietnamese', () => {
    expect(progressPercent(0, 27900)).toBe('0,000%');
    expect(progressPercent(1, 27900)).toBe('0,004%');
    expect(progressPercent(1, 35751)).toBe('0,003%');
    expect(progressPercent(35750, 35751)).toBe('99,997%');
    expect(progressPercent(35751, 35751)).toBe('100,000%');
  });

  it('shuffles only marked cards and keeps the correct choice unique, even with just one marked word', () => {
    const words = ['a', 'b', 'c', 'd', 'e'].map(id => ({
      id, term: id, meaningVi: 'meaning-' + id, sourceNodeId: 'node', chapterCodes: [], example: '',
    }));
    for (const marked of [words.slice(0, 1), words.slice(0, 3)]) {
      const quiz = makeQuiz(marked, words, 10);
      expect(quiz.map(item => item.word.id).sort()).toEqual(marked.map(w => w.id));
      for (const { word, choices } of quiz) {
        expect(new Set(choices).size).toBe(4);
        expect(choices).toContain(word.meaningVi);
      }
    }
  });

  it('keeps mastery and latest quiz score across a backup, unmark and later review', async () => {
    const legacy = { id: 'old', dueAt: 1, step: 0, updatedAt: 1 };
    expect(isMastered(legacy)).toBe(false);
    expect(isMastered({ ...legacy, step: 1 })).toBe(true);
    await recordLexeme('one', true);
    await recordLexeme('two', true);
    await saveVocabularyQuiz([{ id: 'one', correct: true }, { id: 'two', correct: false }]);
    await recordLexeme('two', false);
    const backup = await exportBackup();
    await clearProgress();
    await mergeBackup(await parseBackup(JSON.stringify(backup)));
    expect(vocabularyProgress(await db.lexemes.toArray())).toEqual({ mastered: 1, correct: 1, total: 2 });
    await saveVocabularyQuiz([{ id: 'one', correct: true }]);
    expect(vocabularyProgress(await db.lexemes.toArray())).toEqual({ mastered: 1, correct: 1, total: 1 });
  });

  it('keeps bookmarks and lesson completion independent across visits and chapter updates', async () => {
    await recordLesson('lesson-one', { bookmarked: true });
    await setLessonCompletion(['lesson-one', 'lesson-two'], true);
    await recordLesson('lesson-one');
    expect(await db.lessons.get('lesson-one')).toMatchObject({ completed: true, bookmarked: true });
    await setLessonCompletion(['lesson-one'], false);
    expect(await db.lessons.get('lesson-one')).toMatchObject({ completed: false, bookmarked: true });
    expect(await db.lessons.get('lesson-two')).toMatchObject({ completed: true, bookmarked: false });
  });

  it('schedules a fresh review from its first grade only', async () => {
    const start = { version: 'authoring-test', draft: true, questions: [question], stimuli: {}, minutes: 0 };
    let a = await createAttempt({ ...start, mode: 'practice' });
    a = await changeAttempt(a.id, 0, { type: 'select', questionId: question.id, optionId: 'A' });
    await changeAttempt(a.id, a.sequence, { type: 'check', questionId: question.id, answer: key });
    const source = (await db.reviews.toArray())[0];
    const next = { ...question, id: 'another', family: 'another' };
    let b = await createAttempt({ ...start, mode: 'review', reviewId: source.id, questions: [next] });
    b = await changeAttempt(b.id, 0, { type: 'select', questionId: next.id, optionId: 'B' });
    b = await changeAttempt(b.id, b.sequence, { type: 'check', questionId: next.id, answer: key });
    await changeAttempt(b.id, b.sequence, { type: 'check', questionId: next.id, answer: key });
    expect(await db.reviews.get(source.id)).toMatchObject({ step: 1, dueAt: b.updatedAt + 3 * 86400000 });
  });
  it('keeps the original schedule for a legacy mismatched review and excludes review-only coverage', async () => {
    const input = { version: studyVersion, draft: false, stimuli: {}, minutes: 0 };
    const q: Question = { ...question, id: 'mock-01-q103', status: 'study', part: 5 };
    let a = await createAttempt({ ...input, mode: 'practice', questions: [q] });
    a = await changeAttempt(a.id, 0, { type: 'select', questionId: q.id, optionId: 'A' });
    await changeAttempt(a.id, a.sequence, { type: 'check', questionId: q.id, answer: { ...key, errorCode: 'OLD' } });
    const [row] = await db.reviews.toArray();
    const other = { ...q, id: 'review-p5-001', family: 'other' };
    let b = await createAttempt({ ...input, mode: 'review', reviewId: row.id, questions: [other] });
    b = await changeAttempt(b.id, 0, { type: 'select', questionId: other.id, optionId: 'B' });
    b = await changeAttempt(b.id, b.sequence, { type: 'submit', answers: {
      [other.id]: { ...key, errorCode: 'P5_WORD_CHOICE' },
    } });
    expect(await db.reviews.get(row.id)).toEqual(row);
    expect([...submittedQuestions([b], studyVersion)]).toEqual([]);
  });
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

  it('reserves a holdout family in one transaction even before an answer exists', async () => {
    const start = (id: string, draft = false) => createAttempt({ version: 'fixture', draft, mode: 'topic-test',
      questions: [{ ...question, id, pool: 'topic-test', status: draft ? 'draft' : 'published' }], stimuli: {}, minutes: 0 });
    await start('draft-only', true);
    const competing = await Promise.allSettled([start('test-one'), start('test-two')]);
    expect(competing.filter(result => result.status === 'fulfilled')).toHaveLength(1);
    expect(competing.find(result => result.status === 'rejected')).toMatchObject({ reason: expect.objectContaining({
      message: expect.stringContaining('đã xuất hiện'),
    }) });
    expect(await db.attempts.count()).toBe(2);
  });

  it('opens a full public self-check again after submission', async () => {
    const questions: Question[] = Array.from({ length: 100 }, (_, index) => ({
      ...question, id: `public-check-${index}`, family: `public-family-${index}`, pool: 'topic-test', status: 'study',
    }));
    const start = () => createAttempt({ version: studyVersion, draft: false, mode: 'topic-test', questions, stimuli: {}, minutes: 0 });
    const first = await start();
    const answers = Object.fromEntries(questions.map(q => [q.id, key]));
    await changeAttempt(first.id, first.sequence, { type: 'submit', answers });

    const second = await start();
    expect(second.id).not.toBe(first.id);
    expect(second.questions).toEqual(questions);
    expect(second.selections).toEqual({});
    expect((await db.attempts.get(first.id))?.status).toBe('completed');
  });

  it('uses distinct first grades and independent completed holdout questions for mastery', async () => {
    const makeQuestion = (n: number, skill = 'part-5'): Question => ({
      ...question, id: `question-${n}`, family: `family-${n}`, skill, status: 'published', pool: n >= 10 ? 'topic-test' : 'practice',
    });
    const practice = await createAttempt({ version: 'fixture', draft: false, mode: 'practice',
      questions: Array.from({ length: 10 }, (_, n) => makeQuestion(n)), stimuli: {}, minutes: 0 });
    const holdout = await createAttempt({ version: 'fixture', draft: false, mode: 'topic-test',
      questions: Array.from({ length: 11 }, (_, n) => makeQuestion(n + 10)), stimuli: {}, minutes: 0 });
    const correct = (q: Question) => evaluate(q, key, 'B');
    const first = { ...practice, createdAt: 10, updatedAt: 20,
      results: Object.fromEntries(practice.questions.map(q => [q.id, correct(q)])) };
    const independent = { ...holdout, createdAt: 30, updatedAt: 40, submittedAt: 40, status: 'completed' as const,
      results: Object.fromEntries(holdout.questions.map((q, n) => [q.id, n < 10 ? correct(q) : evaluate(q, key, null)])) };
    const draft = { ...independent, id: crypto.randomUUID(), draft: true, createdAt: 1 };
    const stats = summarizeLearning([first, independent, draft], []);
    expect(stats.bestRun).toBe(20);
    const missed = { ...first, results: { ...first.results, 'question-4': evaluate(first.questions[4], key, 'A') } };
    expect(summarizeLearning([missed, independent], []).bestRun).toBe(15);
    expect(stats.first).toEqual({ correct: 20, total: 20 });
    expect([...stats.daily.values()]).toEqual([{ correct: 20, total: 20 }]);
    const tomorrow = localDay(40, 1);
    expect(activityWindow(stats.daily, tomorrow, 2)).toEqual({
      days: [{ day: localDay(40), correct: 20, total: 20 }, { day: tomorrow, correct: 0, total: 0 }],
      streak: 1,
    });
    expect(activityWindow(stats.daily, localDay(40, 2), 7).streak).toBe(0);
    expect(stats.skills[0]).toMatchObject({ id: 'part-5', families: 20, status: 'Khá vững', unseen: { correct: 10, total: 11 } });
    const exposed = { ...first, id: crypto.randomUUID(), questions: holdout.questions.slice(0, 2), results: {} };
    expect(summarizeLearning([first, exposed, independent], []).skills[0])
      .toMatchObject({ status: 'Chưa đủ mẫu', unseen: { correct: 8, total: 9 } });
    const interrupted = { ...independent, integrityWarning: true };
    expect(summarizeLearning([first, interrupted], []).skills[0])
      .toMatchObject({ status: 'Chưa đủ mẫu', unseen: { correct: 0, total: 0 } });
    const repeatedError = (at: number) => ({ ...first, id: crypto.randomUUID(), createdAt: at, updatedAt: at,
      questions: [first.questions[0]], results: { [first.questions[0].id]: evaluate(first.questions[0], key, 'A') } });
    expect(summarizeLearning([first, independent, repeatedError(50), repeatedError(60)], []).skills[0])
      .toMatchObject({ status: 'Cần ôn thêm', first: { correct: 20, total: 20 } });
  });

  it('restores chart speed and accepts settings saved before it was added', async () => {
    const settings = { id: 'settings', theme: 'light', font: 'normal', reading: 'sans', updatedAt: Date.now() } as const;
    await db.settings.put(settings);
    const legacy = await parseBackup(JSON.stringify(await exportBackup()));
    expect(legacy.settings[0]).toEqual(settings);
    await db.settings.put({ ...settings, chartSpeed: 'slow' });
    const backup = await exportBackup();
    await clearProgress();
    await mergeBackup(await parseBackup(JSON.stringify(backup)));
    expect((await db.settings.get('settings'))?.chartSpeed).toBe('slow');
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

  it.each(['published', 'draft', 'study'] as const)('moves %s exams to Reading once and locks Listening answers', async status => {
    const questions = Array.from({ length: 200 }, (_, i): Question =>
      ({ ...question, id: `q-${i}`, status, part: i < 100 ? 2 : 5 }));
    const attempt = await createAttempt({ version: status === 'study' ? 'study-v1' : 'fixture', draft: status === 'draft',
      mode: 'full-mock', examId: 'mock-fixture', questions, stimuli: {}, minutes: 0 });
    await expect(changeAttempt(attempt.id, 0, { type: 'move', index: 100 })).rejects.toThrow();
    const reading = await changeAttempt(attempt.id, 0, { type: 'begin-reading' });
    expect(reading.index).toBe(100);
    expect(reading.deadline! - reading.exam!.sectionStartedAt).toBe(4_500_000);
    await expect(changeAttempt(attempt.id, 1, { type: 'begin-reading' })).rejects.toThrow();
    await expect(changeAttempt(attempt.id, 1, { type: 'select', questionId: 'q-0', optionId: 'B' })).rejects.toThrow();
    expect(await db.attempts.get(attempt.id)).toEqual(reading);
  });
});

describe('compact study history', () => {
  const input = { version: studyVersion, draft: false, mode: 'practice' as const,
    questions: [question, { ...question, id: 'skipped' }].map(q => ({ ...q, status: 'study' as const })),
    stimuli: {}, minutes: 0 };

  async function finish() {
    const a = await createAttempt(input);
    await changeAttempt(a.id, 0, { type: 'select', questionId: question.id, optionId: 'B' });
    await changeAttempt(a.id, 1, { type: 'check', questionId: question.id, answer: key });
    return changeAttempt(a.id, 2, { type: 'submit', answers: { skipped: key } });
  }

  it('updates only answered items, deduplicates retries and restores derived state from backup', async () => {
    await finish();
    await finish();
    const backup = await exportBackup();
    const catalog = { version: studyVersion, status: 'study' as const, topicIds: [question.skill], mocks: [],
      skills: [{ id: question.skill, title: 'Test', kind: 'grammar', nodeIds: [], approved: 0, target: 300,
        draftPractice: 0, draftTest: 0, studyPractice: 200, studyCheck: 100, families: 2 }] };
    const expected = summarizeLearning(backup.attempts, backup.events, 'study');
    const check = async () => {
      expect(await seenFamilies(false)).toEqual(new Set([question.family]));
      expect(await seenFamilies(true)).toEqual(new Set());
      expect(await submittedIds(studyVersion, [question.skill])).toEqual(new Set([question.id]));
      const history = await loadLearningHistory('study');
      expect(history.first).toEqual(expected.first);
      expect(history.daily).toEqual(expected.daily);
      expect(history.attempts[0].results[question.id]).not.toHaveProperty('answer');
      const totals = topicTotals(catalog, await db.coverage.toArray());
      expect(totals).toEqual(topicProgress(catalog, backup.attempts));
      expect(totals.practice).toBe(1);
    };
    await check();
    await clearProgress();
    expect(await db.history.count()).toBe(0);
    expect(await db.coverage.count()).toBe(0);
    expect(await db.exposures.count()).toBe(0);
    await mergeBackup(backup);
    await check();
  });

  it('upgrades an existing v1 database without rewriting saved attempts', async () => {
    const saved = await finish();
    const events = await db.events.toArray();
    await db.delete();
    const legacy = new Dexie(db.name);
    legacy.version(1).stores({
      attempts: 'id,status,updatedAt,submittedAt', events: 'id,attemptId,questionId', reviews: 'id,dueAt,skill',
      lessons: 'id,visitedAt', lexemes: 'id,dueAt', settings: 'id',
    });
    await legacy.table('attempts').add(saved);
    await legacy.table('events').bulkAdd(events);
    legacy.close();
    await db.open();
    expect(await db.attempts.get(saved.id)).toEqual(saved);
    expect(await submittedIds(studyVersion, [question.skill])).toEqual(new Set([question.id]));
    expect((await db.history.get(saved.id))?.results[question.id].firstAt)
      .toBe(events.find(e => e.event === 'check')?.at);
  });
});

it('counts only parts present and finds the boundary for uneven sections', () => {
  const items = [{ part: 2 }, { part: 5 }, { part: 7 }];
  expect(readingStart(items)).toBe(1);
  const score = examScores(items, q => q.part !== 5);
  expect(score.sections).toEqual({ Listening: { correct: 1, total: 1 }, Reading: { correct: 1, total: 2 } });
  expect([...score.parts.keys()]).toEqual([2, 5, 7]);
  expect(readingStart(items.slice(1))).toBe(0);
  expect(readingStart(items.slice(0, 1))).toBe(1);
});
