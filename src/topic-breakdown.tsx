import { useState } from 'react';
import { revealOnScroll } from './common/motion';
import { Link } from './common/navigation';
import { ArrowUpRight, Search } from 'lucide-react';
import { fold, loadVocabIndex, vocabularyTitle, type Node } from './content';
import { progressPercent, type curriculumProgress, type LessonGroup, type TopicRow } from './learning-stats';
import { card, ErrorNotice, inputStyle, secondary, useResource } from './common/ui';
import { LessonMeter, ProgressBar, VocabularyMeter } from './common/progress-meters';

function topicLink(id: string, test: boolean, resume: boolean) {
  const mode = test ? 'test' : 'practice';
  let path = test ? '/tests?' : '/practice?';
  if (id.startsWith('structure-')) path = `/structure?mode=structure-${mode}&`;
  if (/^part-[1-7]$/.test(id)) {
    const area = /^part-[1-4]$/.test(id) ? 'listening' : 'reading';
    path = `/skills/${area}?mode=part-${mode}&`;
  }
  return `${path}skill=${id}${resume ? '&pending=yes' : ''}`;
}

function TopicPool({ row, test = false }: { row: TopicRow; test?: boolean }) {
  const goal = test ? row.testGoal : row.practiceGoal;
  const done = test ? row.tests : row.practice;
  const label = test ? 'Kiểm tra' : 'Luyện';
  const left = goal - done;
  return <div className="min-w-0 py-1 text-sm">
    <Link to={topicLink(row.id, test, done > 0 && left > 0)}
      aria-label={`${label} · ${row.title} · ${done}/${goal} câu, còn ${left} câu`}
      className="group flex flex-wrap items-center justify-between gap-x-1 rounded-md">
      <span className={`inline-flex items-center gap-1 font-semibold group-hover:underline ${test ? 'text-good' : 'text-brand'}`}>
        {label}<ArrowUpRight size={14} aria-hidden="true" />
      </span>
      <span className="font-semibold tabular-nums">{done}/{goal}</span>
    </Link>
    <ProgressBar label={`${label} · ${row.title}`} value={done} total={goal} color={test ? 'bg-good' : 'bg-brand'} compact />
    <span className="text-xs text-muted">{left ? `Còn ${left} câu` : 'Đã làm đủ'}</span>
  </div>;
}

const previewSize = 5;

type VocabularyRow = { id: string; title: string; total: number; known: number; left: number };

export function VocabularyBreakdown({ chapters, mastered }: { chapters: Node[]; mastered: Set<string> }) {
  const index = useResource('study-vocabulary-index', loadVocabIndex);
  if (index.error) return <ErrorNotice error={index.error} retry={index.retry} />;
  if (!index.value) return <p role="status">Đang tải tiến độ từ vựng…</p>;
  const decks = index.value;
  if (chapters.some(node => !decks[node.id]?.length)) {
    return <ErrorNotice error={new Error('Thiếu danh sách thẻ của chủ đề từ vựng.')} />;
  }
  const rows = chapters.map((node, i) => {
    const ids = decks[node.id];
    const known = ids.filter(id => mastered.has(id)).length;
    return { id: node.id, title: vocabularyTitle(node, i), total: ids.length, known, left: ids.length - known };
  });
  return <Breakdown rows={rows} vocabulary />;
}

export function TopicBreakdown({ rows }: { rows: TopicRow[] }) {
  return <Breakdown rows={rows} />;
}

export function ChapterBreakdown({ curriculum }: { curriculum: ReturnType<typeof curriculumProgress> }) {
  if (!curriculum.chapters.length) return null;
  return <Breakdown rows={curriculum.chapters} parts={curriculum.parts} />;
}

type Row = TopicRow | VocabularyRow | LessonGroup;
const done = (row: Row) => 'learned' in row ? row.learned : 'known' in row ? row.known : row.practice + row.tests;
const pending = (row: Row) => row.left > 0 && done(row) > 0;

function Breakdown({ rows, vocabulary = false, parts }: { rows: Row[]; vocabulary?: boolean; parts?: LessonGroup[] }) {
  const heading = parts ? 'chapter-breakdown' : vocabulary ? 'vocabulary-breakdown' : 'topic-breakdown';
  const noun = parts ? 'chương' : vocabulary ? 'chủ đề' : 'chuyên đề';
  const title = parts ? 'Tiến độ từng chương' : vocabulary ? 'Tiến độ từng chủ đề từ vựng' : 'Tiến độ từng chuyên đề';
  const [part, setPart] = useState('');
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState('');
  const [expanded, setExpanded] = useState(false);
  const needle = fold(query);
  const visible = rows.filter(row => {
    if (part && 'parentId' in row && row.parentId !== part) return false;
    if (needle && !fold(row.title).includes(needle)) return false;
    switch (filter) {
      case 'active': return pending(row);
      case 'new': return !done(row);
      case 'complete': return !row.left;
      case 'practice': return 'practice' in row && row.practice < row.practiceGoal;
      case 'test': return 'tests' in row && row.tests < row.testGoal;
      default: return true;
    }
  }).sort((a, b) => Number(pending(b)) - Number(pending(a)) || Number(!a.left) - Number(!b.left)
    || (pending(a) ? a.left - b.left : 0));
  const shown = expanded ? visible : visible.slice(0, previewSize);
  const search = vocabulary ? 'Tìm chủ đề từ vựng' : `Tìm ${noun}`;
  return <section aria-labelledby={heading} className={`${card} mt-5 p-4 sm:p-5`}>
    <div className="flex flex-wrap items-center justify-between gap-3">
      <div>
        <h2 id={heading} className="text-lg font-bold">{title}</h2>
        <p className="mt-1 text-sm text-muted">{rows.filter(pending).length} {parts || vocabulary ? 'đang học' : 'đang làm'} · {rows.filter(r => !r.left).length}/{rows.length} hoàn thành</p>
      </div>
      <div className="flex w-full min-w-0 flex-col gap-2 md:flex-row md:flex-wrap xl:w-auto">
        <label className="relative min-w-0 flex-1 md:min-w-40">
          <Search size={16} aria-hidden="true" className="pointer-events-none absolute top-3.5 left-3 text-muted" />
          <input type="search" aria-label={search} placeholder={search} className={`${inputStyle} pl-9`}
            value={query} onChange={e => { setQuery(e.target.value); setExpanded(false); }} />
        </label>
        {parts && <select aria-label="Lọc theo phần giáo trình" className={`${inputStyle} md:w-44`} value={part}
          onChange={e => { setPart(e.target.value); setExpanded(false); }}>
          <option value="">Tất cả các phần</option>
          {parts.map(p => <option key={p.id} value={p.id}>{p.title}</option>)}
        </select>}
        <select aria-label={vocabulary ? 'Lọc tiến độ từ vựng' : `Lọc tiến độ ${noun}`} className={`${inputStyle} md:w-auto`} value={filter}
          onChange={e => { setFilter(e.target.value); setExpanded(false); }}>
          <option value="">Tất cả {noun}</option>
          <option value="active">{vocabulary || parts ? 'Đang học' : 'Đang làm'}</option>
          {!vocabulary && !parts && <option value="practice">Còn câu luyện</option>}
          {!vocabulary && !parts && <option value="test">Còn câu kiểm tra</option>}
          <option value="new">{vocabulary ? 'Chưa thuộc từ nào' : 'Chưa bắt đầu'}</option>
          <option value="complete">{vocabulary ? 'Đã thuộc hết' : 'Đã hoàn thành'}</option>
        </select>
      </div>
    </div>
    <ul className="mt-4 divide-y divide-line border-y border-line">
      {shown.map(row => 'learned' in row ? <li ref={revealOnScroll} key={row.id} className="scroll-in grid items-center gap-x-6 gap-y-2 py-3 xl:grid-cols-[2fr_2fr_auto]">
        <h3><Link to={`/learn/${row.id}`} className="font-semibold hover:underline">
          {row.title} <ArrowUpRight size={14} className="inline text-brand" aria-hidden="true" />
        </Link></h3>
        <LessonMeter row={row} label={row.title} />
        <Link to={`/learn/${row.next ?? row.id}`} className={`${secondary} w-fit xl:min-w-26`}>
          {row.left ? row.learned ? 'Học tiếp' : 'Bắt đầu' : 'Ôn lại'}
        </Link>
      </li> : 'known' in row ? <li ref={revealOnScroll} key={row.id} className="scroll-in grid items-center gap-2 py-4 lg:grid-cols-[2fr_3fr] lg:gap-8">
        <h3><Link to={`/vocabulary?node=${row.id}`} className="font-semibold hover:underline">
          {row.title} <ArrowUpRight size={14} className="inline text-brand" aria-hidden="true" />
        </Link></h3>
        <VocabularyMeter label={row.title} known={row.known} total={row.total} nodeId={row.id} />
      </li> : <li ref={revealOnScroll} key={row.id} className="scroll-in grid grid-cols-2 items-center gap-x-5 gap-y-2 py-3 lg:grid-cols-[1.4fr_1fr_1fr] lg:gap-x-8">
        <div className="col-span-2 lg:col-span-1">
          <h3 className="font-semibold">{row.title}</h3>
          <p className="mt-1 text-sm text-muted">
            <span className="font-semibold tabular-nums">{progressPercent(row.practice + row.tests, row.practiceGoal + row.testGoal)}</span>
            {' · '}{row.left ? `Còn tổng cộng ${row.left} câu` : 'Đã hoàn thành'}
          </p>
        </div>
        <TopicPool row={row} />
        <TopicPool row={row} test />
      </li>)}
    </ul>
    <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
      <p aria-live="polite" className="text-sm text-muted">
        {visible.length ? `Hiển thị ${shown.length}/${visible.length} ${noun}` : `Không có ${noun} phù hợp.`}
      </p>
      {visible.length > previewSize && <button type="button" aria-expanded={expanded} className={secondary}
        onClick={() => {
          if (expanded) document.getElementById(heading)?.scrollIntoView({ block: 'center' });
          setExpanded(!expanded);
        }}>{expanded ? 'Thu gọn' : `Xem tất cả ${visible.length} ${noun}`}</button>}
    </div>
  </section>;
}
