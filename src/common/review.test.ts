import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { answerSchema, questionSchema, stimulusSchema, validateAnswer } from '../content';
import type { Answer, Question, Stimulus } from '../content';
import { answerPackId, reviewCandidates, reviewCode } from './review';

const read = (path: string) => JSON.parse(readFileSync(`public/study/${path}.json`, 'utf8'));

function bank(part: number) {
  const questions: Question[] = [];
  const answers: Record<string, Answer> = {};
  const stimuli: Record<string, Stimulus> = {};
  for (const prefix of part === 1 ? [''] : ['', 'review-']) {
    const skill = `${prefix}part-${part}`;
    const pack = read(`questions/${skill}`);
    const key = read(`answers/${skill}`);
    Object.assign(stimuli, pack.stimuli);
    for (const item of pack.questions) {
      const q = questionSchema.parse(item);
      const a = validateAnswer(q, answerSchema.parse(key[q.id]));
      if (q.stimulusId) stimulusSchema.parse(stimuli[q.stimulusId]);
      if (answerPackId(q) !== skill || !a.errorCode?.startsWith(`P${part}_`)
        || (!prefix && reviewCode(q.id) !== a.errorCode)) throw new Error(q.id);
      questions.push(q);
      answers[q.id] = a;
    }
  }
  return { questions, answers, stimuli };
}

describe('Sổ lỗi', () => {
  it('resolves historical IDs and finds at least two matching practice families for every mock item', () => {
    const banks = Array.from({ length: 7 }, (_, i) => bank(i + 1));
    const failures: string[] = [];
    let checked = 0;
    for (const { id } of read('manifest').mocks) {
      const key = read(`mocks/${id}/answers`);
      for (const item of read(`mocks/${id}/exam`).questions) {
        const source = questionSchema.parse(item);
        const code = reviewCode(source.id, 'LEGACY');
        const { questions, answers, stimuli } = banks[source.part! - 1];
        const candidates = reviewCandidates(source, code, questions, answers);
        if (code !== key[source.id].errorCode || new Set(candidates.map(q => q.family)).size < 2
          || candidates.some(q => q.pool !== 'practice' || q.skill !== source.skill || answers[q.id].errorCode !== code
            || (q.part! < 5 && !stimuli[q.stimulusId!]?.audio)
            || (code?.endsWith('_GRAPHIC') && !stimuli[q.stimulusId!]?.visualTable)
            || (q.part === 2 && (q.options.length !== 3 || q.type !== 'toeic-mcq')))) failures.push(source.id);
        checked++;
      }
    }
    expect([...new Set(failures.map(id => reviewCode(id)))]).toEqual([]);
    expect(checked).toBe(4000);
  }, 15000);

  it('publishes distinct English tense items while keeping open sessions on their original key', () => {
    const legacy = read('answers/legacy-tense');
    const prompts = new Set<string>();
    const counts = { practice: 0, 'topic-test': 0 };
    const skills = read('manifest').skills.filter((s: {id: string}) => s.id.startsWith('tense-'));
    expect(skills).toHaveLength(12);
    for (const { id } of skills) {
      const { questions } = read(`questions/${id}`);
      const keys = read(`answers/${id}`);
      expect(questions.filter((q: Question) => q.pool === 'practice')).toHaveLength(200);
      expect(questions.filter((q: Question) => q.pool === 'topic-test')).toHaveLength(100);
      for (const item of questions) {
        const q = questionSchema.parse(item);
        if (q.options.some(o => /[ạ-ỹ]/.test(o.text))) throw new Error(q.id);
        if (!(q.id in legacy)) continue;
        const answer = validateAnswer(q, answerSchema.parse(keys[q.id]));
        if (q.options.length !== 4 || new Set(q.options.map(o => o.text)).size !== 4
          || q.stem.split('___').length !== 2 || /[ạ-ỹ]/.test(q.stem) || prompts.has(q.stem)
          || !answer.sentenceTranslationVi || !q.stem.includes(answer.evidence)
          || !answer.errorCode?.endsWith('_CONTEXT') || q.revision !== 2 || answerPackId(q) !== id
          || answer.errorCode !== legacy[q.id].errorCode) throw new Error(q.id);
        prompts.add(q.stem);
        counts[q.pool]++;
      }
    }
    expect(counts).toEqual({ practice: 737, 'topic-test': 370 });
    expect(prompts.size).toBe(Object.keys(legacy).length);
    const old = read('questions/tense-present-continuous').questions.find((q: Question) => q.id in legacy);
    expect(answerPackId({ ...old, revision: 1, options: [{ id: 'A', text: 'Thói quen hằng ngày' }] })).toBe('legacy-tense');
    expect(reviewCode(old.id, 'TENSE_NOW_MEANING')).toBe('TENSE_NOW_CONTEXT');
  });

  it('never falls back to another error, a held-out pool, a shared stimulus or an undefined task', () => {
    const { questions, answers } = bank(5);
    const source = questionSchema.parse(read('mocks/mock-01/exam').questions[102]);
    const code = reviewCode(source.id);
    expect(code).toBe('P5_POS_ADJECTIVE');
    expect(reviewCode('mock-01-q101', 'P5_CONNECTOR')).toBe('P5_VOICE_PASSIVE');
    const [q] = reviewCandidates(source, code, questions, answers);
    expect(q).toBeDefined();
    const blocked: Question[] = [questions[0], { ...q, pool: 'topic-test' }, { ...q, status: 'draft' },
      { ...q, family: source.family }, { ...q, stimulusId: 'same' }, { ...q, task: 'order' }];
    expect(reviewCandidates({ ...source, stimulusId: 'same' }, code, blocked, answers)).toEqual([]);
    expect(reviewCandidates(source, undefined, questions, answers)).toEqual([]);
    expect(reviewCandidates(source, 'P5_UNKNOWN', questions, answers)).toEqual([]);
  });
});
