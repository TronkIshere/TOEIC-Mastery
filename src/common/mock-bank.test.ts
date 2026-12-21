import { readFileSync } from 'node:fs';
import { expect, it, vi } from 'vitest';
import { answerSchema, loadExamAnswers, questionSchema, studyVersion, validateAnswer } from '../content';
import { reviewCode } from './review';

function read(name: string) {
  return JSON.parse(readFileSync(`public/study/${name}.json`, 'utf8'));
}

const normalize = (value: string) => value.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();

it('checks mock prompts in context and pairs spoken choices with the correct scripts', () => {
  const prompts = new Set<string>();
  const photos = new Set<string>();
  const replies = new Set<string>();
  const forms = read('manifest').mocks;
  expect(forms).toHaveLength(20);
  for (const {id} of forms) {
    const {questions, stimuli} = read(`mocks/${id}/exam`);
    const keys = read(`mocks/${id}/answers`);
    const previous = read(`answers/archive-${id}`);
    expect(questions).toHaveLength(200);
    for (const item of questions) {
      const q = questionSchema.parse(item);
      const key = validateAnswer(q, answerSchema.parse(keys[q.id]));
      const options = q.options.map(o => normalize(o.text));
      const media = q.stimulusId && stimuli[q.stimulusId];
      const script = key.transcript?.map(s => normalize(s.text)) ?? [];
      if (new Set(options).size !== options.length || options.includes('')) throw new Error(q.id);
      if (q.part === 1 || q.part === 2) {
        const offset = q.part === 1 ? 0 : 1;
        if (script.length !== 4 || options.some((text,i) => !script[i + offset].includes(text))) throw new Error(q.id);
        if (q.part === 1) photos.add(media.visual);
        else {
          if (script[0] !== normalize(q.stem)) throw new Error(q.id);
          for (const text of options) replies.add(text);
        }
      }
      if (q.part === 5 && q.stem.split(/_{2,}/).length !== 2) throw new Error(q.id);
      if (q.part === 6 && media.documents[0].text.match(/\[[1-4]\]/g)?.join('') !== '[1][2][3][4]') throw new Error(q.id);
      if (q.part === 7) {
        const documents: {id: string; text: string; title: string}[] = media.documents;
        if (!key.documentEvidence) throw new Error(q.id);
        for (const [doc, spans] of Object.entries(key.documentEvidence)) {
          const source = documents.find(d => d.id === doc);
          if (!source || spans.some(s => !(source.title + ' ' + source.text).includes(s))) throw new Error(q.id);
        }
      }
      const context = q.part === 1 ? media.visual : q.part === 3 || q.part === 4
        ? script : media?.documents?.map((d: {text: string}) => normalize(d.text));
      const signature = JSON.stringify([q.part, normalize(q.stem), context]);
      if (prompts.has(signature)) throw new Error(q.id);
      prompts.add(signature);
      if (previous[q.id]) {
        const old = answerSchema.parse(previous[q.id]);
        if (q.revision !== key.revision || reviewCode(q.id, old.errorCode) !== old.errorCode) throw new Error(q.id);
      }
    }
  }
  expect([prompts.size, photos.size, replies.size]).toEqual([4000, 120, 1500]);
}, 15000);

it('grades saved mock sessions against their original keys even after answer choices move', async () => {
  const id = 'mock-03';
  const previous = read(`answers/archive-${id}`);
  const keys = read(`mocks/${id}/answers`);
  const { questions } = read(`mocks/${id}/exam`);
  const q = questionSchema.parse(questions.find((item: {id: string}) =>
    previous[item.id] && previous[item.id].answerId !== keys[item.id].answerId));
  const fetcher = vi.fn(async (url: string) => Response.json(url.endsWith('answers.json') ? keys : previous));
  vi.stubGlobal('fetch', fetcher);
  try {
    const current = await loadExamAnswers(studyVersion, id, [q]);
    expect(fetcher).toHaveBeenCalledTimes(1);
    const saved = await loadExamAnswers(studyVersion, id, [{ ...q, revision: q.revision - 1 }]);
    expect(saved[q.id].answerId).toBe(previous[q.id].answerId);
    expect(current[q.id].answerId).toBe(keys[q.id].answerId);
    expect(fetcher).toHaveBeenLastCalledWith(expect.stringContaining('study/answers/archive-mock-03.json'));
  } finally {
    vi.unstubAllGlobals();
  }
});
