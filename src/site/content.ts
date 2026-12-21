import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { formNames, tenseFormula } from '../tense-patterns';
import type { LessonBrief } from '../lesson-brief';
import type { Catalog, Node, Block, LessonGuide } from '../content';

const source = process.env.NEXT_PUBLIC_AUTHORING === 'true' ? '.authoring/content'
  : process.env.NEXT_PUBLIC_REQUIRE_RELEASE === 'true' ? 'public/content' : 'public/study';
function read<T>(path: string, root = source): T {
  return JSON.parse(readFileSync(join(process.cwd(), root, path), 'utf8'));
}

const catalog = read<Catalog>('manifest.json');
const study = source === 'public/study';
const release = study ? '' : `releases/${catalog.version}/`;
const nodes = read<Node[]>(release + 'curriculum.json');
const groups = new Map<string, Record<string, (Block | LessonGuide)[]>>();
const headings = {
  'part-1': 'Cách lập kế hoạch', 'part-2': 'Công thức', 'part-3': 'Mẫu diễn đạt',
  'part-4': 'Cách làm bài', 'part-5': 'Cách tra cứu',
};
type Notes = Record<string, Pick<LessonBrief, 'pattern' | 'usage' | 'cue'>>;
const notes: Notes = {};
if (study) {
  for (const group of Object.keys(headings)) {
    Object.assign(notes, read<Notes>(`${group}.json`, 'src/site/lesson-notes'));
  }
}

const slug = (node: Node) => node.code || node.id;
const lessonLink = (node: Node) => ({ label: node.title, to: `/learn/${slug(node)}/` });

export const lessonPaths = nodes.flatMap(node => [...new Set([node.id, slug(node)])]);
export const chapterLinks = nodes.filter(node => node.level < 3).map(lessonLink);
export const examLinks = catalog.mocks.map(mock => ({
  label: `Đề thi thử TOEIC ${String(mock.number).padStart(2, '0')}`,
  to: `/mocks/${mock.id}/setup/`, id: mock.id,
}));

function lessonBlocks(node: Node) {
  if (!node.hasLesson) return [];
  if (!study) return read<Block[]>(`${release}lessons/${node.id}.json`);
  const group = node.studyGroup!;
  if (!groups.has(group)) groups.set(group, read(`lessons/${group}.json`));
  return groups.get(group)![node.id];
}

export function lessonPage(id: string) {
  const node = nodes.find(entry => entry.id === id || entry.code === id)!;
  const sourceBlocks = lessonBlocks(node);
  const blocks = sourceBlocks.filter((b): b is Block => b.kind !== 'guide');
  const text = blocks.map(b => b.kind === 'paragraph' ? b.text : b.rows.flat().join(' · ')).join(' ');
  const tense = tenseFormula(node.code);
  if (tense) {
    const rows = tense.forms.map(([pattern, en, vi], i) => [formNames[i], pattern, en, vi]);
    const be = tense.be?.map(([pattern, en, vi], i) => [`${formNames[i]} với be`, pattern, en, vi]) ?? [];
    blocks.unshift({ id: 'lesson-formulas', kind: 'table',
      rows: [['Dạng câu', 'Công thức câu', 'Ví dụ', 'Nghĩa tiếng Việt'], ...rows, ...be] });
  }
  let brief: LessonBrief | undefined;
  if (study && node.hasLesson) {
    const note = notes[node.id];
    const guide = sourceBlocks.find(b => b.kind === 'guide');
    if (!node.studyGroup || !guide || !note?.usage || !note.cue || (!tense && !note.pattern)) {
      throw new Error(`Missing lesson content for ${node.id} (${node.title})`);
    }
    brief = { nodeId: node.id, heading: headings[node.studyGroup], ...note, examples: guide.examples };
  }
  const excerpt = text.length > 156 ? text.slice(0, 156).replace(/\s+\S*$/, '') + '…' : text;
  return {
    title: node.title, canonical: lessonLink(node).to, blocks,
    ...(brief && { brief }),
    description: brief?.usage || excerpt || `Các bài học trong ${node.title}. Xem nội dung giáo trình và chọn bài để học TOEIC.`,
    links: nodes.filter(item => item.parentId === node.id).map(lessonLink),
  };
}
