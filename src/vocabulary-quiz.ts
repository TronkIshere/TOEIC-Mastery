import type { Sense } from './content';

export function vocabularyTerm(s: Sense) {
  return s.partOfSpeech ? s.term.replace(/\s*\((?:n|v|adv|adj)(?:\/(?:n|v|adj|adv|V3))?\)$/, '') : s.term;
}

function shuffled<T>(items: T[]) {
  const result = [...items];
  for (let i = result.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [result[i], result[j]] = [result[j], result[i]];
  }
  return result;
}

export type QuizItem = { word: Sense; choices: string[] };

export function makeQuiz(known: Sense[], bank: Sense[], limit: number): QuizItem[] {
  const pool = shuffled(known);
  const fallback = shuffled(bank);
  return pool.slice(0, limit).map(word => {
    const term = vocabularyTerm(word).toLowerCase();
    const options = new Map([[word.meaningVi.trim().toLowerCase(), word.meaningVi]]);
    // Prefer learned distractors. A learner can still test a single marked word.
    for (const source of [pool, fallback]) {
      const start = Math.floor(Math.random() * source.length);
      for (let i = 0; i < source.length && options.size < 4; i++) {
        const other = source[(start + i) % source.length];
        if (vocabularyTerm(other).toLowerCase() !== term) {
          const key = other.meaningVi.trim().toLowerCase();
          if (!options.has(key)) options.set(key, other.meaningVi);
        }
      }
      if (options.size === 4) break;
    }
    return { word, choices: shuffled([...options.values()]) };
  });
}
