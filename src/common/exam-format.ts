export const partSizes = [6, 25, 39, 30, 30, 16, 54] as const;
export const readingMinutes = 75;
export const readingMs = readingMinutes * 60_000;
export const firstReadingPart = 5;
export const examSize = partSizes.reduce((sum, count) => sum + count, 0);
export const listeningSize = partSizes.slice(0, firstReadingPart - 1).reduce((sum, count) => sum + count, 0);

type Item = { part?: number };

export function readingStart(questions: readonly Item[]) {
  const index = questions.findIndex(q => q.part !== undefined && q.part >= firstReadingPart);
  return index < 0 ? questions.length : index;
}

export function examScores<T extends Item>(questions: readonly T[], correct: (q: T) => boolean) {
  const parts = new Map<number, { correct: number; total: number }>();
  const sections = { Listening: { correct: 0, total: 0 }, Reading: { correct: 0, total: 0 } };
  for (const question of questions) {
    const part = question.part;
    if (!part) continue;
    const score = parts.get(part) ?? { correct: 0, total: 0 };
    const section = part < firstReadingPart ? sections.Listening : sections.Reading;
    const point = Number(correct(question));
    section.total++;
    section.correct += point;
    score.total++;
    score.correct += point;
    parts.set(part, score);
  }
  return { parts, sections };
}
