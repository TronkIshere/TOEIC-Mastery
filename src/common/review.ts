import type { Answer, Question } from '../content';
import codes from './review-codes.json';
import previousCodes from './previous-mock-codes.json';

const index: Record<string, string[]> = codes;
const previous: Record<string, string> = previousCodes;

// Resolve snapshots and backups created before the Part banks shared codes.
export function reviewCode(id: string, saved?: string) {
  const match = /^(?:(mock-\d{2})-q(\d{3})|study-(part-[1-7])-(\d{2,3}))$/.exec(id);
  if (id.startsWith('study-tense-') && !id.startsWith('study-tense-present-simple-')) {
    return saved?.replace(/_MEANING$/, '_CONTEXT');
  }
  if (!match || (saved && previous[id] === saved)) return saved;
  return index[match[1] ?? match[3]]?.[Number(match[2] ?? match[4]) - 1] ?? saved;
}

export function answerPackId(q: Question) {
  if (q.revision === 1 && q.id.startsWith('study-tense-') && q.options.some(o => /[ạ-ỹ]/.test(o.text))) {
    return 'legacy-tense';
  }
  return isReviewDrill(q.id) ? `review-${q.skill}` : q.skill;
}

export function isReviewDrill(id: string) {
  return /^review-p[2-7]-\d{3}$/.test(id);
}

export function sameReviewType(source: Question, candidate: Question) {
  if (source.skill !== candidate.skill || source.part !== candidate.part || source.status !== candidate.status
    || source.task !== candidate.task) return false;
  if (!/^part-[1-7]$/.test(source.skill)) return source.type === candidate.type;
  // Part 2 also has four-option comprehension exercises, distinct from spoken A/B/C replies.
  return source.options.length === candidate.options.length && (source.part !== 2 || source.type === candidate.type);
}

export function reviewCandidates(source: Question, code: string | undefined,
  questions: Question[], answers: Record<string, Answer>) {
  return questions.filter(q => q.pool === 'practice' && q.id !== source.id && q.family !== source.family
    && (!q.stimulusId || q.stimulusId !== source.stimulusId)
    && sameReviewType(source, q) && answers[q.id]
    && (code ? answers[q.id].errorCode === code : Boolean(source.task) && !answers[q.id].errorCode));
}
