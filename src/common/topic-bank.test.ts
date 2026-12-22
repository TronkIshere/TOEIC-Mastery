import { existsSync, readFileSync } from 'node:fs';
import { expect, it } from 'vitest';
import { answerSchema, questionSchema, stimulusSchema, validateAnswer } from '../content';

const read = (path: string) => JSON.parse(readFileSync(`public/study/${path}.json`, 'utf8'));

it('checks both study pools, their prompts, media and grading keys across all topics', () => {
  const topics: string[] = read('manifest').topicIds;
  expect(new Set(topics).size).toBe(93);
  const seen = new Set<string>();
  const audioPools = new Map<string, string>();
  for (const skill of [...topics, 'structure-lab', 'structure-patterns', 'part-1-scenes']) {
    const { questions, stimuli } = read(`questions/${skill}`);
    const answers = read(`answers/${skill}`);
    const archived = existsSync(`public/study/answers/archive-${skill}.json`)
      ? read(`answers/archive-${skill}`) : {};
    const counts = { practice: 0, 'topic-test': 0 };
    const short = skill === 'structure-patterns';
    expect(Object.keys(answers)).toHaveLength(short ? 10 : 300);
    for (const item of questions) {
      const q = questionSchema.parse(item);
      const key = validateAnswer(q, answerSchema.parse(answers[q.id]));
      const media = q.stimulusId ? stimulusSchema.parse(stimuli[q.stimulusId]) : undefined;
      const choices = q.options.map(o => o.text.trim().toLowerCase());
      const prompt = JSON.stringify([q.stem.trim().toLowerCase(), media?.documents ?? media?.audio]);
      if (q.skill !== skill || q.status !== 'study' || seen.has(prompt)
          || (!q.stem.includes('___') && !media?.documents?.length && !media?.audio)
          || choices.length !== (skill === 'part-2' ? 3 : 4) || new Set(choices).size !== choices.length
          || /[ạ-ỹđơưă]/i.test([q.stem, ...choices, JSON.stringify(media?.documents)].join(' '))
          || !key.errorCode || !key.correctReasonVi || !key.sentenceTranslationVi
          || !key.recognitionTipVi || !key.contrastVi) throw new Error(q.id);
      if (archived[q.id]) {
        answerSchema.parse(archived[q.id]);
        if (q.revision !== key.revision) throw new Error(q.id);
      }
      if (skill === 'part-1-scenes') {
        if (!media?.audio || !media.visual?.startsWith('study/photos/part-1-scenes/')) throw new Error(q.id);
        expect(key.transcript).toEqual(q.options.map(o => ({ speaker: o.id, text: o.text })));
      }
      if ((skill === 'part-1' || skill === 'part-1-scenes') && (!media?.visual || !existsSync(`public/${media.visual}`))) throw new Error(q.id);
      if (/^part-[1-4]$|^skill-40k$/.test(skill) && !media?.audio) throw new Error(q.id);
      if (media?.audio) {
        const pool = audioPools.get(media.audio);
        if ((pool && pool !== q.pool) || !existsSync(`public/${media.audio}`)) throw new Error(q.id);
        audioPools.set(media.audio, q.pool);
      }
      counts[q.pool]++;
      seen.add(prompt);
    }
    expect(counts).toEqual(short ? { practice: 7, 'topic-test': 3 } : { practice: 200, 'topic-test': 100 });
  }
  expect(seen.size).toBe(28510);
}, 30000);
