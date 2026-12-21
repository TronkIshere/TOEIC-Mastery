import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { formNames, tenseFormula } from '../tense-patterns';
import type { Catalog, Node, Block } from '../content';

const source = process.env.NEXT_PUBLIC_AUTHORING === 'true' ? '.authoring/content'
  : process.env.NEXT_PUBLIC_REQUIRE_RELEASE === 'true' ? 'public/content' : 'public/study';
function read<T>(path: string): T {
  return JSON.parse(readFileSync(join(process.cwd(), source, path), 'utf8'));
}

const catalog = read<Catalog>('manifest.json');
const study = source === 'public/study';
const release = study ? '' : `releases/${catalog.version}/`;
const nodes = read<Node[]>(release + 'curriculum.json');
const groups = new Map<string, Record<string, Block[]>>();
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
  const blocks = lessonBlocks(node).filter(b => b.kind === 'table' || b.kind === 'paragraph');
  const text = blocks.map(b => b.kind === 'paragraph' ? b.text : b.rows.flat().join(' · ')).join(' ');
  const tense = tenseFormula(node.code);
  if (tense) {
    const rows = tense.forms.map(([pattern, en, vi], i) => [formNames[i], pattern, en, vi]);
    const be = tense.be?.map(([pattern, en, vi], i) => [`${formNames[i]} với be`, pattern, en, vi]) ?? [];
    blocks.unshift({ id: 'lesson-formulas', kind: 'table',
      rows: [['Dạng câu', 'Công thức câu', 'Ví dụ', 'Nghĩa tiếng Việt'], ...rows, ...be] });
  }
  const excerpt = text.length > 156 ? text.slice(0, 156).replace(/\s+\S*$/, '') + '…' : text;
  return {
    title: node.title, canonical: lessonLink(node).to, blocks,
    description: excerpt || `Các bài học trong ${node.title}. Xem nội dung giáo trình và chọn bài để học TOEIC.`,
    links: nodes.filter(item => item.parentId === node.id).map(lessonLink),
  };
}
