import { examSize, listeningSize, partSizes, readingMs } from './common/exam-format';
import { z } from 'zod';

export const authoring = process.env.NEXT_PUBLIC_AUTHORING === 'true';

const safeKey = z.string().regex(/^[a-z0-9][a-z0-9-]*$/);
const studyGroup = z.enum(['part-1', 'part-2', 'part-3', 'part-4', 'part-5']);
export const studyVersion = 'study-v1';
const pool = z.enum(['practice', 'topic-test']);
const skillSchema = z.object({
  id: safeKey, title: z.string(), kind: z.string(), nodeIds: z.array(safeKey),
  approved: z.number().int().nonnegative(), target: z.number().int().positive(),
  draftPractice: z.number().int().nonnegative(), draftTest: z.number().int().nonnegative(),
  studyPractice: z.number().int().nonnegative().optional(), studyCheck: z.number().int().nonnegative().optional(),
  families: z.number().int().nonnegative(),
});
const catalog = z.object({
  version: safeKey, status: z.enum(['draft', 'published', 'study']), skills: z.array(skillSchema),
  topicIds: z.array(safeKey).optional(),
  mocks: z.array(z.object({
    id: safeKey, number: z.number().int().positive(), ready: z.boolean(), candidateRecords: z.number(),
    previewReady: z.boolean().optional(),
    studyPlayable: z.boolean().optional(),
  })),
  vocabNodes: z.array(safeKey), vocabCount: z.number().int().nonnegative().optional(),
});
const node = z.object({
  id: safeKey, level: z.union([z.literal(1), z.literal(2), z.literal(3)]),
  title: z.string(), code: z.string().nullable(), parentId: safeKey.nullable(),
  ordinal: z.number(), assessmentPolicy: z.enum(['learn-only', 'container', 'assessment']),
  hasLesson: z.boolean().default(true),
  studyGroup: studyGroup.optional(),
});
const visualTable = z.object({
  title: z.string().min(1), headers: z.array(z.string().min(1)).min(2), rows: z.array(z.array(z.string())).min(1),
}).refine(table => table.rows.every(row => row.length === table.headers.length));
const guide = z.object({
  id: safeKey, kind: z.literal('guide'), sourceNodeId: safeKey, sourceBlockId: safeKey, ruleId: safeKey,
  status: z.enum(['draft', 'published', 'study']), related: z.array(safeKey),
  goal: z.string().trim().min(1),
  examples: z.array(z.object({ en: z.string().trim().min(1), vi: z.string().trim().min(1) })).min(2),
  trap: z.object({ text: z.string().trim().min(1), why: z.string().trim().min(1) }),
  audio: z.object({
    path: z.string().regex(/^(media|study\/audio)\/[a-z0-9][a-z0-9/_-]*\.mp3$/),
    transcript: z.array(z.object({ speaker: z.string().min(1), en: z.string().min(1), vi: z.string().min(1) })).min(2),
    table: visualTable.optional(),
  }).optional(),
});
const theoryBlock = z.discriminatedUnion('kind', [
  z.object({ id: safeKey, kind: z.literal('paragraph'), text: z.string() }),
  z.object({ id: safeKey, kind: z.literal('table'), rows: z.array(z.array(z.string())) }),
]);
const sense = z.object({
  id: safeKey, term: z.string(), meaningVi: z.string(), example: z.string(),
  sourceNodeId: safeKey, chapterCodes: z.array(z.string()),
  partOfSpeech: z.string().optional(), ipa: z.string().optional(), spokenText: z.string().optional(),
  audio: z.string().regex(/^study\/audio\/vocab\/[a-f0-9]{20}\.mp3$/).optional(),
  exampleSource: z.literal('supplement').optional(),
  wordFamily: z.record(z.string(), z.string()).optional(),
  familyHead: z.string().optional(),
  collocations: z.array(z.string()).optional(),
});
const option = z.object({ id: z.string().min(1), text: z.string().min(1) });
export const questionSchema = z.object({
  id: safeKey, revision: z.number().int().positive(), skill: safeKey, family: z.string().min(1),
  nodeIds: z.array(safeKey), pool, status: z.enum(['draft', 'published', 'study']),
  type: z.enum(['mcq', 'toeic-mcq', 'pattern', 'span-role', 'lexical-recall',
    'form-recall', 'semantic-classification', 'sound-study-text']),
  stem: z.string().min(1), options: z.array(option).min(2).max(4),
  part: z.number().int().min(1).max(7).optional(), stimulusId: safeKey.optional(),
  task: z.enum(['roles', 'order', 'repair']).optional(),
  sentence: z.string().optional(), targetSpan: z.string().optional(),
  roleTask: z.object({ spans: z.array(option).min(2), roles: z.array(option).min(2) }).optional(),
}).refine(q => new Set(q.options.map(o => o.id)).size === q.options.length
  && (!q.roleTask || (q.type === 'span-role'
    && new Set(q.roleTask.spans.map(o => o.id)).size === q.roleTask.spans.length
    && new Set(q.roleTask.roles.map(o => o.id)).size === q.roleTask.roles.length)));
const document = z.object({ id: z.string(), title: z.string(), text: z.string() });
const localMedia = z.string().regex(/^media\/[a-z0-9][a-z0-9/_-]*\.(mp3|webp|jpg|png)$/);
const mockMedia = z.union([localMedia, z.string().regex(/^study\/mocks\/mock-\d{2}\/media\/[a-z0-9-]+\.(mp3|webp|png)$/)]);
export const stimulusSchema = z.object({
  objects: z.array(safeKey).length(6).optional(),
  id: safeKey, kind: z.string(), documents: z.array(document).optional(),
  visual: z.union([mockMedia, z.string().regex(/^study\/photos\/part-1-scenes\/\d{3}\.jpg$/)]).optional(),
  visualDescription: z.string().optional(), visualTable: visualTable.optional(),
  audio: z.union([localMedia, z.string().regex(/^study\/audio\/(?:h[0-9]+|[a-z0-9-]+\/[0-9]+)\.mp3$/)]).optional(),
});
const pack = z.object({ questions: z.array(questionSchema), stimuli: z.record(z.string(), stimulusSchema) });
export const answerSchema = z.object({
  revision: z.number().int().positive().optional(),
  answerId: z.string(), rationale: z.record(z.string(), z.string()),
  correctReasonVi: z.string(), ruleVi: z.string(), recognitionTipVi: z.string(), evidence: z.string(),
  documentEvidence: z.record(z.string(), z.array(z.string().min(1)).min(1)).optional(),
  sentenceTranslationVi: z.string().optional(), errorCode: z.string().optional(),
  explanationSource: z.literal('assisted').optional(),
  contrastVi: z.string().optional(), transcript: z.array(z.object({ speaker: z.string(), text: z.string() })).optional(),
  spanRubrics: z.array(z.record(z.string(), z.string())).min(1).optional(),
});
const answerPack = z.record(safeKey, answerSchema);
const media = z.object({
  path: mockMedia, sha256: z.string().regex(/^[a-f0-9]{64}$/), bytes: z.number().int().positive(),
  mime: z.enum(['audio/mpeg', 'image/webp', 'image/jpeg', 'image/png']),
});
const cue = z.object({
  questionId: safeKey, startMs: z.number().int().nonnegative(), endMs: z.number().int().positive(),
});
const examSchema = pack.extend({
  id: safeKey, listeningMs: z.number().int().min(2_550_000).max(2_850_000),
  readingMs: z.literal(readingMs), assets: z.array(media).min(8),
  audioPath: mockMedia, samplePath: mockMedia, cues: z.array(cue).min(1),
}).superRefine((exam, ctx) => {
  const assets = new Map(exam.assets.map(a => [a.path, a]));
  const ids = new Set(exam.questions.map(q => q.id));
  let cursor = 0;
  const order = partSizes.flatMap((count, index) => Array<number>(count).fill(index + 1));
  const cueQuestions = new Set(exam.cues.map(c => c.questionId));
  if (ids.size !== examSize || exam.questions.length !== examSize || exam.questions.some((q, index) =>
    q.part !== order[index] || q.type !== 'toeic-mcq'
    || q.options.length !== (q.part === 2 ? 3 : 4)
    || (q.part !== 5 && (!q.stimulusId || !exam.stimuli[q.stimulusId]))
    || (q.part === 1 && (!exam.stimuli[q.stimulusId!]?.visual || !cueQuestions.has(q.id)))
    || (q.stimulusId && exam.stimuli[q.stimulusId]?.visual && !assets.has(exam.stimuli[q.stimulusId].visual!)))) {
    ctx.addIssue({ code: 'custom', message: `Đề thi không khớp cấu trúc ${examSize} câu.` });
  }
  const listeningIds = new Set(exam.questions.slice(0, listeningSize).map(q => q.id));
  if (exam.cues.some(c => {
    const invalid = c.startMs < cursor || c.endMs <= c.startMs
      || !listeningIds.has(c.questionId);
    cursor = c.endMs;
    return invalid;
  }) || cursor > exam.listeningMs || exam.audioPath === exam.samplePath
    || assets.get(exam.audioPath)?.mime !== 'audio/mpeg' || assets.get(exam.samplePath)?.mime !== 'audio/mpeg'
    || assets.size !== exam.assets.length || exam.assets.reduce((sum, a) => sum + a.bytes, 0) > 40_000_000) {
    ctx.addIssue({ code: 'custom', message: 'Lịch phát hoặc tệp nghe không hợp lệ.' });
  }
});

export type Catalog = z.infer<typeof catalog>;
export type Sense = z.infer<typeof sense>;
export type Skill = z.infer<typeof skillSchema>;
export type Node = z.infer<typeof node>;
export type Block = z.infer<typeof theoryBlock>;
export type LessonGuide = z.infer<typeof guide>;
export type Question = z.infer<typeof questionSchema>;
export type Stimulus = z.infer<typeof stimulusSchema>;
export type Answer = z.infer<typeof answerSchema>;
export type ExamPack = z.infer<typeof examSchema>;

export function chapterScope(nodes: Node[], rootId: string) {
  const ids = new Set<string>();
  for (const node of nodes) {
    if (node.id === rootId || (node.parentId && ids.has(node.parentId))) ids.add(node.id);
  }
  return ids;
}

export function canTakeMock(mock: Catalog['mocks'][number], status: Catalog['status']) {
  return status === 'draft' ? mock.previewReady : status === 'study' ? mock.studyPlayable : mock.ready;
}

export function catalogTotals(catalog: Catalog) {
  const questions = catalog.skills.reduce((sum, skill) => {
    if (catalog.status === 'study') return sum + (skill.studyPractice ?? 0) + (skill.studyCheck ?? 0);
    if (catalog.status === 'draft') return sum + skill.draftPractice + skill.draftTest;
    return sum + skill.approved;
  }, 0);
  return { questions, mocks: catalog.mocks.filter(mock => canTakeMock(mock, catalog.status)).length };
}

const emptyCatalog: Catalog = {
  version: 'unreleased', status: 'published', skills: [], mocks: [], vocabNodes: [],
};

const cache = new Map<string, Promise<unknown>>();

export function assetUrl(path: string) {
  return `${process.env.NEXT_PUBLIC_BASE_PATH ?? ''}/${path}`;
}

async function load<S extends z.ZodType>(relative: string, schema: S, root = 'content'): Promise<z.output<S>> {
  const path = `${root}/${relative}`;
  if (!cache.has(path)) {
    cache.set(path, fetch(assetUrl(path)).then(async response => {
      if (!response.ok) throw new Error(`Không tải được nội dung (${response.status}).`);
      return schema.parse(await response.json());
    }).catch(error => {
      cache.delete(path);
      throw error;
    }));
  }
  return cache.get(path) as Promise<z.output<S>>;
}

function loadStudyCatalog() {
  return load('manifest.json', catalog.refine(data => data.status === 'study' && data.version === studyVersion
    && data.skills.every(skill => skill.approved === 0) && data.mocks.every(mock => !mock.ready)), 'study')
    .catch(() => emptyCatalog);
}

export async function loadCatalog(): Promise<Catalog> {
  if (!authoring && process.env.NEXT_PUBLIC_REQUIRE_RELEASE === 'false') return loadStudyCatalog();
  try {
    const result = await load('manifest.json', catalog);
    if (result.status !== (authoring ? 'draft' : 'published') || result.version === studyVersion) {
      throw new Error('Kênh nội dung không phù hợp.');
    }
    return result;
  } catch (error) {
    if (authoring || process.env.NEXT_PUBLIC_REQUIRE_RELEASE === 'true') throw error;
    return loadStudyCatalog();
  }
}

export const loadNodes = (version: string) => version === studyVersion
  ? load('curriculum.json', z.array(node), 'study')
  : load(`releases/${safeKey.parse(version)}/curriculum.json`, z.array(node));
const lessonBlocks = z.array(z.union([theoryBlock, guide]));
const studyLessons = z.record(safeKey, lessonBlocks);
export async function loadLesson(version: string, { id, studyGroup: group }: Node) {
  const isStudy = version === studyVersion;
  const blocks = isStudy
    ? (await load(`lessons/${studyGroup.parse(group)}.json`, studyLessons, 'study'))[id]
    : await load(`releases/${safeKey.parse(version)}/lessons/${safeKey.parse(id)}.json`, lessonBlocks);
  if (!blocks?.length) throw new Error('Không tìm thấy nội dung của bài học.');
  const source = blocks.filter((block): block is Block => block.kind !== 'guide');
  const guides = blocks.filter((block): block is LessonGuide => block.kind === 'guide');
  const status = isStudy ? 'study' : authoring ? 'draft' : 'published';
  if (guides.length > 1 || guides.some(item => item.sourceNodeId !== id ||
      item.ruleId !== `rule-${item.sourceBlockId}` ||
      item.status !== status || (!source.some(block => block.id === item.sourceBlockId) &&
        !(isStudy && item.sourceBlockId === 'lesson-examples')) ||
      (item.audio && item.audio.path.startsWith('study/audio/') !== isStudy))) {
    throw new Error('Bản hướng dẫn không khớp với nguồn của bài học.');
  }
  return { source, guide: guides[0] };
}
function studyOrRelease<S extends z.ZodType>(version: string, path: string, schema: S) {
  return version === studyVersion ? load(path, schema, 'study') : load(`releases/${safeKey.parse(version)}/${path}`, schema);
}
export const loadVocab = (version: string, id: string) => studyOrRelease(version, `vocab/${safeKey.parse(id)}.json`, z.array(sense));
export const loadVocabIndex = () => load('vocab-index.json', z.record(safeKey, z.array(safeKey)), 'study');

export function vocabularyTitle(node: Node, index: number) {
  const prefix = `${node.code}. `;
  const title = node.code && node.title.startsWith(prefix) ? node.title.slice(prefix.length) : node.title;
  return `${index + 1}. ${title}`;
}
export const loadQuestions = (version: string, skill: string) => studyOrRelease(version, `questions/${safeKey.parse(skill)}.json`, pack);
export const loadAnswers = (version: string, skill: string) => studyOrRelease(version, `answers/${safeKey.parse(skill)}.json`, answerPack);
// Saved sessions retain the actual questions and options they started with.
export async function loadSessionAnswers(version: string, skill: string, questions: Question[]) {
  return sessionKeys(version, skill, questions.filter(q => q.skill === skill), await loadAnswers(version, skill));
}

async function sessionKeys(version: string, id: string, questions: Question[], current: Record<string, Answer>) {
  if (version !== studyVersion) return current;
  const changed = questions.filter(q => (current[q.id]?.revision ?? 0) > q.revision);
  if (!changed.length) return current;
  const previous = await loadAnswers(version, `archive-${id}`);
  const keys = { ...current };
  for (const q of changed) keys[q.id] = validateAnswer(q, previous[q.id]);
  return keys;
}

export function loadExam(version: string, id: string) {
  const study = version === studyVersion;
  const status = study ? 'study' : authoring ? 'draft' : 'published';
  const prefix = study ? `study/mocks/${safeKey.parse(id)}/media/` : 'media/';
  return studyOrRelease(version, `mocks/${safeKey.parse(id)}/exam.json`, examSchema.refine(exam =>
    exam.questions.every(q => q.status === status) && exam.assets.every(asset => asset.path.startsWith(prefix))));
}
export async function loadExamAnswers(version: string, id: string, questions: Question[]) {
  const current = await studyOrRelease(version, `mocks/${safeKey.parse(id)}/answers.json`, answerPack);
  return sessionKeys(version, id, questions, current);
}

export function fold(text: string) {
  return text.toLowerCase().normalize('NFD').replace(/\p{Diacritic}/gu, '').replace(/đ/g, 'd').trim();
}

export function validateAnswer(question: Question, answer: Answer | undefined) {
  if (!answer || !question.options.some(option => option.id === answer.answerId)
      || question.options.some(option => !answer.rationale[option.id]?.trim())) {
    throw new Error(`Không có lời giải hợp lệ cho ${question.id}.`);
  }
  if (question.roleTask) {
    const { roles, spans } = question.roleTask;
    if (!answer.spanRubrics?.every(rubric => Object.keys(rubric).length === spans.length
      && spans.every(span => roles.some(role => role.id === rubric[span.id])))) {
      throw new Error(`Không có bảng chấm cấu trúc hợp lệ cho ${question.id}.`);
    }
  }
  return answer;
}
