import { useEffect, useMemo, useState } from 'react';
import { Link, useRouteParams, useSearchParams } from './common/navigation';
import { Bookmark, Check, ChevronRight, Search } from 'lucide-react';
import { useLiveQuery } from 'dexie-react-hooks';
import { chapterScope, fold, loadLesson } from './content';
import { useReward } from './common/motion';
import { LessonMeter } from './common/progress-meters';
import { curriculumProgress, type LessonGroup } from './learning-stats';
import { ChapterBreakdown } from './topic-breakdown';
import type { Block, Catalog, Node } from './content';
import { db, recordLesson, setLessonCompletion } from './storage';
import type { LessonState } from './storage';
import { card, Confirm, DataTable, Empty, ErrorNotice, inputStyle, PageHeader, primary, secondary, TextLink, useResource } from './common/ui';
import { formNames, tenseFormula } from './tense-patterns';
import { TenseFormulas } from './tense-formulas';
import { LessonBriefCard, type LessonBrief } from './lesson-brief';
import { focusLessonSection, StudyContents, StudyReview } from './lesson-guide';
import { StructureStudy } from './structure-study';

type Props = { catalog: Catalog; nodes: Node[]; brief?: LessonBrief };
const tenseLabels = ['Đơn', 'Tiếp diễn', 'Hoàn thành', 'Hoàn thành tiếp diễn'];
const times = ['Hiện tại', 'Quá khứ', 'Tương lai'];
const timeMarkers = ['mỗi ngày', 'ngay lúc này', 'đến hiện tại', 'suốt khoảng vừa qua',
  'hôm qua', 'lúc 9 giờ hôm qua', 'trước một mốc đã qua', 'suốt khoảng trước mốc đã qua',
  'ngày mai', 'lúc 9 giờ ngày mai', 'chậm nhất ngày mai', 'suốt khoảng đến ngày mai'];
const timelineNotes = [
  'Thói quen, sự thật và quy trình trong thời gian hiện tại.',
  'Việc đang diễn ra hoặc mang tính tạm thời ở mốc hiện tại.',
  'Sự việc trước hiện tại có kết quả hoặc liên hệ ở hiện tại.',
  'Quá trình bắt đầu trước hiện tại và kéo dài hoặc còn dấu vết.',
  'Sự kiện, trạng thái hoặc thói quen trong một khoảng quá khứ.',
  'Hành động đang diễn ra tại một mốc trong quá khứ.',
  'Sự việc xảy ra trước một mốc hoặc sự kiện quá khứ khác.',
  'Quá trình diễn ra cho đến một mốc trong quá khứ.',
  'Dự đoán, quyết định hoặc cam kết về tương lai.',
  'Hành động sẽ đang diễn ra tại một mốc tương lai.',
  'Hành động hoàn tất trước hoặc tới một mốc tương lai.',
  'Thời lượng của một quá trình tính tới một mốc tương lai.',
];

function FormulaSummary({ node }: { node: Node }) {
  const tense = tenseFormula(node.code);
  return tense && <div className="mt-2 space-y-1 text-sm">
    {tense.forms.map(([pattern], i) => <p key={pattern}><strong>{formNames[i]}</strong> · {pattern}</p>)}
    {tense.be && <p>Với be · {tense.be.map(([pattern]) => pattern).join(' · ')}</p>}
  </div>;
}

function TenseTimeline({ tenses, selected }: { tenses: Node[]; selected?: string }) {
  const index = tenses.findIndex(node => node.id === selected);
  const time = Math.floor(index / 4);
  const [compare, setCompare] = useState('');
  useEffect(() => {
    const root = document.documentElement;
    return () => root.style.setProperty('--last-tense', `${(time < 0 ? 1.5 : time + .5) * 100 / 3}%`);
  }, [time]);
  return <section className={`${card} mb-6 p-4 sm:p-6`}>
    <h2 className="mb-3 text-lg font-bold">Dòng thời gian của 12 thì</h2>
    <div className="grid gap-3 sm:grid-cols-3">{times.map((time, group) =>
      <div key={time} className="rounded-lg bg-canvas p-2"><h3 className="px-2 py-1 font-semibold">{time}</h3>
        {tenses.slice(group * 4, group * 4 + 4).map((node, aspect) =>
          <Link key={node.id} to={`/learn/${node.id}`} aria-current={selected === node.id ? 'page' : undefined}
            className={`block min-h-11 rounded px-2 py-2.5 text-sm ${selected === node.id ? 'bg-tint font-semibold text-brand' : 'hover:bg-panel'}`}>
            {node.code} {tenseLabels[aspect]}
          </Link>)}
      </div>)}
    </div>
    {index < 0 && <details className="mt-4">
      <summary className="cursor-pointer py-2 font-semibold text-brand">Tra nhanh công thức 12 thì</summary>
      <div className="grid gap-3 sm:grid-cols-2">
        {tenses.map(item => <div key={item.id} className="rounded-lg bg-canvas p-3">
          <Link className="font-semibold text-brand hover:underline" to={`/learn/${item.id}`}>{item.title}</Link>
          <FormulaSummary node={item} />
        </div>)}
      </div>
    </details>}
    {index >= 0 && <div className="mt-4">
      <div aria-hidden="true" className="relative my-3 grid grid-cols-3 items-center before:absolute before:inset-x-[15%] before:h-0.5 before:bg-line">
        {times.map(label => <span key={label} className="relative mx-auto size-3 rounded-full bg-muted" />)}
        <span className="timeline-marker absolute size-3 -translate-x-1/2 rounded-full bg-brand ring-4 ring-brand/20"
          style={{ left: `${(time + .5) * 100 / 3}%` }} />
      </div>
      <p className="text-sm"><strong>Mốc minh họa</strong> {timeMarkers[index]}. {timelineNotes[index]}</p>
      <label className="mt-3 block text-sm font-medium">So sánh với
        <select className={`${inputStyle} mt-1`} value={compare} onChange={e => setCompare(e.target.value)}>
          <option value="">Chọn một thì khác</option>
          {tenses.filter(n => n.id !== selected).map(n => <option value={n.id} key={n.id}>{n.title}</option>)}
        </select>
      </label>
      {compare && compare !== selected && <dl className="mt-3 grid gap-3 sm:grid-cols-2">
        {[tenses[index], tenses.find(n => n.id === compare)].map(item => item && <div key={item.id} className="rounded-lg bg-canvas p-3">
          <dt className="font-semibold"><Link className="text-brand hover:underline" to={`/learn/${item.id}`}>{item.title}</Link></dt>
          <dd className="mt-1 text-sm">{timelineNotes[tenses.indexOf(item)]} Mốc minh họa {timeMarkers[tenses.indexOf(item)]}.</dd>
          <dd><FormulaSummary node={item} /></dd>
        </div>)}
      </dl>}
    </div>}
  </section>;
}

function TheoryBlock({ block, title, wordFamily }: { block: Block; title: string; wordFamily: boolean }) {
  if (block.kind === 'paragraph') return <p className="max-w-prose whitespace-pre-line leading-relaxed">{block.text}</p>;
  const [head, ...rows] = block.rows;
  return head && <DataTable caption={`Bảng tham khảo trong ${title}`} headers={head} rows={rows}
    showCaption={wordFamily} rowDetails={wordFamily ? row => <dl className="grid gap-2 sm:grid-cols-2">
      {head.map((label, i) => <div key={i}><dt className="font-semibold">{label}</dt><dd>{row[i]}</dd></div>)}
    </dl> : undefined} />;
}

function WordFamilyIndex({ nodes, version }: { nodes: Node[]; version: string }) {
  const [query, setQuery] = useState('');
  const groups = nodes.filter(item => /^32A\.[1-7]$/.test(item.code ?? '') && item.hasLesson);
  const tables = useResource(version, () => Promise.all(groups.map(async node => ({
    node, source: (await loadLesson(version, node)).source,
  }))));
  const needle = fold(query);
  const results = !needle ? [] : tables.value?.flatMap(({ node, source }) => source.flatMap(block => {
    if (block.kind !== 'table') return [];
    const [head, ...rows] = block.rows;
    const matches = rows.filter(row => fold(row.join(' ')).includes(needle));
    return matches.length ? [{ node, block: { ...block, rows: [head, ...matches] } }] : [];
  }));
  return <section className={`${card} mt-4 min-w-0 space-y-3 p-5`} aria-label="Tra họ từ">
    <label className="block max-w-sm space-y-1 font-semibold">
      <span>Tìm trong tất cả họ từ</span>
      <input className={inputStyle} type="search" value={query} onChange={event => setQuery(event.target.value)} />
    </label>
    {tables.error ? <ErrorNotice error={tables.error} retry={tables.retry} /> : needle && <>
      <p role="status">{results ? `${results.reduce((total, result) => total + result.block.rows.length - 1, 0)} họ từ phù hợp` : 'Đang tải các bảng họ từ…'}</p>
      {results?.map(({ node, block }) => <div className="space-y-2" key={block.id}>
        <Link className="text-brand underline" to={`/learn/${node.id}`}>Nguồn Word · {node.title}</Link>
        <TheoryBlock block={block} title={node.title} wordFamily />
      </div>)}
    </>}
  </section>;
}

function LessonText({ blocks, title, wordFamily, query, setQuery }: {
  blocks: Block[]; title: string; wordFamily: boolean; query: string; setQuery: (value: string) => void;
}) {
  const needle = fold(query);
  const visible = needle ? blocks.flatMap((block): Block[] => {
    if (block.kind === 'paragraph') return fold(block.text).includes(needle) ? [block] : [];
    const [header, ...rows] = block.rows;
    if (!header) return [];
    if (fold(header.join(' ')).includes(needle)) return [block];
    const matches = rows.filter(row => fold(row.join(' ')).includes(needle));
    return matches.length ? [{ ...block, rows: [header, ...matches] }] : [];
  }) : blocks;
  const labels = new Map<Block, string>();
  const tableCount = blocks.filter(block => block.kind === 'table').length;
  for (const block of visible) {
    const prefix = block.kind === 'paragraph'
      ? block.text.match(/^(Công thức(?: với động từ thường)?|Khẳng định|Cách dùng|Ví dụ|Đối chiếu|Dấu hiệu và bẫy|Ngoại lệ):/)?.[1]
      : tableCount === 1 ? 'Bảng tham khảo' : undefined;
    const label = prefix === 'Khẳng định' || prefix?.startsWith('Công thức') ? 'Công thức' : prefix;
    if (label && ![...labels.values()].includes(label)) labels.set(block, label);
  }
  return <>
    {(wordFamily || blocks.length >= 4 || blocks.some(block => block.kind === 'table' && block.rows.length > 6)) &&
      <label className="block max-w-sm space-y-1 text-sm font-semibold">
      <span>{wordFamily ? 'Tìm trong bài theo họ từ' : 'Tìm trong bài'}</span>
      <input className={inputStyle} type="search" value={query} onChange={e => setQuery(e.target.value)} />
    </label>}
    {needle && <p role="status" className="text-sm text-muted">{visible.length ? `${visible.length} đoạn hoặc bảng phù hợp` : 'Không tìm thấy trong bài.'}</p>}
    {!needle && labels.size >= 2 && <nav className="flex flex-wrap gap-2" aria-label="Mục nhanh trong bài">
      {[...labels].map(([block, label]) => <button key={block.id} className={secondary}
        type="button" onClick={() => focusLessonSection(block.id)}>{label}</button>)}
    </nav>}
    {visible.map(block =>
      <div id={block.id} key={block.id} tabIndex={-1} className="scroll-mt-24">
        <TheoryBlock block={block} title={title} wordFamily={wordFamily} />
      </div>)}
  </>;
}

type LearningState = { progress: Map<string, LessonState>; groups: Map<string, LessonGroup> };

function CurriculumTree({ nodes, current, query, progress, groups }: LearningState & { nodes: Node[]; current?: Node; query: string }) {
  const childrenByParent = useMemo(() => {
    const index = new Map<string | null, Node[]>();
    for (const node of nodes) {
      const children = index.get(node.parentId);
      if (children) children.push(node);
      else index.set(node.parentId, [node]);
    }
    return index;
  }, [nodes]);
  const search = fold(query);
  const matches = search ? nodes.filter(n => fold(n.title).includes(search)) : [];
  const selectedChapter = current?.level === 3 ? current.parentId : current?.id;
  const selectedPart = nodes.find(n => n.id === selectedChapter)?.parentId ?? current?.id;
  const summary = (n: Node) => {
    const row = groups.get(n.id);
    if (!row?.total) return null;
    return <span className={`mt-1 block text-xs ${row.left ? 'text-muted' : 'font-semibold text-good'}`}>
      {row.left ? `Đã học ${row.learned}/${row.total} · Còn ${row.left} bài` : `✓ Đã học đủ ${row.total} bài`}
    </span>;
  };
  const nodeLink = (n: Node) => <Link to={`/learn/${n.id}`} aria-current={current?.id === n.id ? 'page' : undefined}
    className={`block min-h-10 rounded px-2 py-2 text-sm hover:bg-tint ${current?.id === n.id ? 'font-semibold text-brand' : ''}`}>
    {n.title}{n.level < 3 ? summary(n) : progress.get(n.id)?.completed && <span className="ml-1 inline-flex items-center text-xs font-semibold text-good"><Check size={14} />Đã học</span>}
  </Link>;
  return <nav className={`${card} max-h-72 overflow-y-auto p-3 xl:max-h-none`} aria-label="Cây giáo trình">
    {search ? matches.length ? <ul className="max-h-112 overflow-auto">{matches.map(n => <li key={n.id}>{nodeLink(n)}</li>)}</ul>
      : <p className="p-2 text-sm text-muted">Không tìm thấy mục phù hợp.</p>
      : childrenByParent.get(null)?.map((part, i) => <details className="unfold" key={part.id} open={selectedPart === part.id || (!current && i === 1)}>
        <summary className="rounded px-2 py-2.5 text-sm font-bold hover:bg-canvas">{part.title}{summary(part)}</summary>
        <ul className="ml-3 border-l border-line pl-2">{childrenByParent.get(part.id)?.map(chapter => {
          const children = childrenByParent.get(chapter.id) ?? [];
          return <li key={chapter.id}>{children.length ? <details className="unfold" open={selectedChapter === chapter.id}>
            <summary className="rounded px-2 py-2.5 text-sm hover:bg-canvas">{chapter.title}{summary(chapter)}</summary>
            <ul className="ml-2 border-l border-line pl-2"><li><Link className="block min-h-10 px-2 py-2 text-sm text-brand" to={`/learn/${chapter.id}`}>Mở chương</Link></li>
              {children.map(n => <li key={n.id}>{nodeLink(n)}</li>)}
            </ul>
          </details> : nodeLink(chapter)}</li>;
        })}</ul>
      </details>)}
  </nav>;
}

function Lesson({ catalog, nodes, node, brief, progress, groups: lessonGroups }: Props & LearningState & { node: Node }) {
  const blocks = useResource(`${catalog.version}:${node.id}`, () =>
    node.hasLesson ? loadLesson(catalog.version, node) : Promise.resolve(undefined));
  const [query, setQuery] = useState('');
  const guide = blocks.value?.guide;
  const tense = tenseFormula(node.code);
  const state = progress.get(node.id);
  const [error, setError] = useState<unknown>();
  useEffect(() => { if (node.hasLesson) recordLesson(node.id).catch(setError); }, [node.id, node.hasLesson]);
  const parent = nodes.find(n => n.id === node.parentId);
  const children = nodes.filter(n => n.parentId === node.id);
  const siblingLessons = nodes.filter(n => n.parentId === node.parentId && n.hasLesson);
  const position = siblingLessons.findIndex(n => n.id === node.id);
  const previous = position > 0 ? siblingLessons[position - 1] : undefined;
  const next = position >= 0 ? siblingLessons[position + 1] : undefined;
  const group = lessonGroups.get(node.level === 3 ? node.parentId ?? '' : node.id);
  const tenses = nodes.filter(n => /^3\.(?:[1-9]|1[0-2])$/.test(n.code ?? ''));
  const scope = chapterScope(nodes, node.id);
  const [saving, setSaving] = useState(false);
  const [confirmBatch, setConfirmBatch] = useState(false);
  const targets = node.hasLesson ? [node.id] : nodes.filter(n => n.hasLesson && scope.has(n.id)).map(n => n.id);
  const done = targets.filter(id => progress.get(id)?.completed).length;
  const completed = done === targets.length;
  const { announce, notice } = useReward();
  async function toggleCompletion() {
    setError(undefined);
    setConfirmBatch(false);
    setSaving(true);
    try {
      await setLessonCompletion(targets, !completed);
      if (!completed && group && group.left === targets.length - done) {
        announce(node.level === 1 ? 'Bạn đã hoàn thành phần này!' : 'Bạn đã hoàn thành chương này!', true);
      } else if (!completed) announce('Đã lưu tiến độ bài học');
    }
    catch (cause) { setError(cause); }
    finally { setSaving(false); }
  }
  const completion = targets.length > 0 && <button type="button" disabled={saving} aria-pressed={completed}
    className={completed ? 'inline-flex min-h-11 items-center gap-2 rounded-lg bg-good px-4 py-2 font-semibold text-panel' : primary}
    onClick={() => node.hasLesson ? void toggleCompletion() : setConfirmBatch(true)}>
    <Check className={completed ? 'tick' : ''} size={16} aria-hidden="true" />
    {node.hasLesson ? completed ? 'Đã học xong' : 'Đánh dấu đã học'
      : completed ? `Bỏ đánh dấu ${done} bài` : `Hoàn thành cả mục (${done}/${targets.length})`}
  </button>;
  const groups = catalog.skills.filter(skill => skill.nodeIds.some(id => scope.has(id)));
  const structure = groups.some(skill => skill.id.startsWith('structure-'));
  const listening = groups.some(skill => /^part-[1-4]$/.test(skill.id));
  const reading = groups.some(skill => /^part-[5-7]$/.test(skill.id));
  const applied = groups.some(skill => !skill.id.startsWith('structure-') && !/^part-[1-7]$/.test(skill.id));
  const exerciseScope = `node=${node.id}${catalog.status === 'study' ? '&size=all' : ''}`;
  const structureUrl = `/structure?${exerciseScope}`;
  const patterns = ['SV', 'SVO', 'SVC', 'SVOO', 'SVOC', 'SVA'];
  const pattern = /^4\.[1-6]$/.test(node.code ?? '') ? patterns[Number(node.code?.slice(-1)) - 1] : undefined;
  return <article className="min-w-0">
    {notice}
    <div className="mb-3 flex flex-wrap items-center gap-2 text-sm text-muted">
      <Link className="text-brand hover:underline" to="/learn">Giáo trình</Link>
      {parent && <><ChevronRight size={14} aria-hidden="true" /><Link className="text-brand hover:underline" to={`/learn/${parent.id}`}>{parent.title}</Link></>}
    </div>
    <PageHeader title={node.title}>
      <div className="flex flex-wrap gap-2">{completion}
        {node.hasLesson && <button type="button" className={`flag ${secondary}`} aria-pressed={state?.bookmarked ?? false} onClick={() => recordLesson(node.id, { bookmarked: !state?.bookmarked }).catch(setError)}>
          <Bookmark size={16} fill={state?.bookmarked ? 'currentColor' : 'none'} aria-hidden="true" /> {state?.bookmarked ? 'Đã lưu dấu trang' : 'Lưu dấu trang'}
        </button>}
      </div>
    </PageHeader>
    {group && group.total > 0 && <section className={`${card} mb-4 grid items-center gap-3 p-4 sm:grid-cols-[auto_1fr]`}>
      <h2 className="font-semibold">{node.level === 1 ? 'Tiến độ phần này' : 'Tiến độ chương này'}</h2>
      <LessonMeter row={group} />
    </section>}
    {confirmBatch && <Confirm title={completed ? 'Bỏ đánh dấu cả mục?' : 'Hoàn thành cả mục?'} confirm="Xác nhận"
      onClose={() => setConfirmBatch(false)} onConfirm={() => void toggleCompletion()}>
      {completed ? `Bỏ trạng thái đã học của ${done} bài trong mục này.` : `Đánh dấu đã học cho ${targets.length - done} bài còn lại trong mục này.`}
    </Confirm>}
    {error ? <ErrorNotice error={error} /> : null}
    {(node.code === '3' || tenses.some(n => n.id === node.id)) && <TenseTimeline tenses={tenses} selected={node.id} />}
    {node.hasLesson && <div className={guide ? 'grid min-w-0 items-start gap-4 2xl:grid-cols-[minmax(0,1fr)_13rem]' : undefined}>
      {guide && <div className="2xl:col-start-2 2xl:row-start-1 2xl:self-stretch">
        <StudyContents brief={brief} guide={guide} node={node} nodes={nodes} onSource={() => {
          setQuery('');
          requestAnimationFrame(() => focusLessonSection(guide.sourceBlockId));
        }} />
      </div>}
      <div className="min-w-0 2xl:col-start-1 2xl:row-start-1">
        {guide && <section id="lesson-goal" tabIndex={-1} className={`${card} mb-4 scroll-mt-24 p-5 sm:p-6`}>
          <h2 className="mb-2 text-lg font-semibold">Mục tiêu bài học</h2>
          <p className="max-w-prose">{guide.goal}</p>
        </section>}
        {tense && <TenseFormulas tense={tense} />}
        {brief && <LessonBriefCard brief={brief} />}
        {(!guide || blocks.value?.source.length) && <section id="lesson-theory" tabIndex={-1}
          className={`${card} scroll-mt-24 space-y-4 p-5 sm:p-6`} aria-label="Nội dung lý thuyết">
      {blocks.error ? <ErrorNotice error={blocks.error} retry={blocks.retry} /> : !blocks.value
        ? <p role="status">Đang tải bài học…</p>
        : blocks.value.source.length ? <LessonText blocks={blocks.value.source} title={node.title}
            wordFamily={node.code?.startsWith('32A.') ?? false} query={query} setQuery={setQuery} />
          : <p className="text-muted">Chọn một mục bên dưới để đọc nội dung.</p>}
        </section>}
        {guide && <StudyReview guide={guide} showExamples={!brief} />}
      </div>
    </div>}
    {node.code === '32A' && <WordFamilyIndex nodes={nodes} version={catalog.version} />}
    {(pattern || /^(4A(?:\.[1-6])?|14F\.1)$/.test(node.code ?? '') || node.code === '4') &&
      <details className="mt-4">
        <summary className={`${secondary} cursor-pointer`}>Phân tích cụm trong câu</summary>
        <div className="mt-3"><StructureStudy initialPattern={pattern} /></div>
      </details>}
    {node.code === '9A' && <div className="mt-4">
      <DataTable showCaption caption="Đối chiếu dạng động từ theo mục Word" headers={['Dạng', 'Mẫu kết hợp', 'Mục']}
        rows={[
          ['V-ing', 'consider + V-ing hoặc giới từ + V-ing', '9A.1–9A.2'],
          ['to V', 'agree + to V hoặc remind + O + to V', '9A.3–9A.4'],
          ['V nguyên mẫu không to', 'modal + V hoặc let + O + V', '9A.5'],
        ]} />
    </div>}
    <div className="mt-4 flex flex-wrap gap-2">
      {node.hasLesson && <button type="button" disabled={saving} className={secondary} aria-pressed={completed} onClick={() => void toggleCompletion()}>
        <Check className={completed ? 'tick' : ''} size={16} aria-hidden="true" />{completed ? 'Bỏ trạng thái đã học' : 'Hoàn thành bài học'}
      </button>}
      {applied && <><Link className={primary} to={`/practice?${exerciseScope}`}>{children.length ? 'Luyện theo chương' : 'Luyện áp dụng'}</Link>
        <Link className={secondary} to={`/tests?${exerciseScope}`}>Kiểm tra vận dụng</Link></>}
      {(structure || /^4(?:[A-Z]?(?:\.|$))/.test(node.code ?? '') || node.code === '14F.1') &&
        <Link className={secondary} to={`${structureUrl}&mode=structure-study`}>Học cấu trúc</Link>}
      {structure && <>
        <Link className={secondary} to={`${structureUrl}&mode=structure-practice`}>Luyện cấu trúc</Link>
        <Link className={secondary} to={`${structureUrl}&mode=structure-test`}>Kiểm tra cấu trúc</Link></>}
      {listening && <Link className={secondary} to={`/skills/listening?${exerciseScope}`}>Luyện nghe</Link>}
      {reading && <Link className={secondary} to={`/skills/reading?${exerciseScope}`}>Luyện đọc</Link>}
      {catalog.vocabNodes.includes(node.id) && <Link className={secondary} to={`/vocabulary?node=${node.id}`}>Ôn từ vựng</Link>}
    </div>
    {!!children.length && <section className="mt-6 space-y-3">
      <ul className="grid gap-2 sm:grid-cols-2">{children.map(n =>
        <li key={n.id}><Link className={`${card} flex items-center justify-between gap-2 p-3 text-brand hover:underline`} to={`/learn/${n.id}`}>
          {n.title}{node.level === 1 ? <span className="shrink-0 text-xs text-muted">
            {lessonGroups.get(n.id)?.learned}/{lessonGroups.get(n.id)?.total} bài
          </span> : progress.get(n.id)?.completed && <span className="shrink-0 text-xs text-good">Đã học</span>}
        </Link></li>)}</ul>
    </section>}
    {(previous || next) && <nav className="mt-6 flex flex-wrap gap-3" aria-label="Chuyển mục học">
      {previous && <Link className={secondary} to={`/learn/${previous.id}`}>Mục trước · {previous.title}</Link>}
      {next && <Link className={secondary} to={`/learn/${next.id}`}>Mục tiếp · {next.title}</Link>}
    </nav>}
  </article>;
}

export function Learn(props: Props) {
  const { nodeId } = useRouteParams();
  const [params, setParams] = useSearchParams();
  const node = props.nodes.find(n => n.id === nodeId || n.code === nodeId);
  const saved = useLiveQuery(() => db.lessons.orderBy('visitedAt').reverse().toArray());
  if (!saved) return <p role="status">Đang mở tiến độ học…</p>;
  const progress = new Map(saved.map(item => [item.id, item]));
  const curriculum = curriculumProgress(props.nodes, new Set(saved.filter(item => item.completed).map(item => item.id)));
  const lessonLinks = new Map(props.nodes.filter(n => n.hasLesson).map(n => [n.id, n]));
  const recent = saved.find(item => !item.completed && lessonLinks.has(item.id));
  const bookmarked = saved.filter(item => item.bookmarked && lessonLinks.has(item.id));
  const firstLesson = props.nodes.find(n => n.level > 1 && n.hasLesson);
  const q = params.get('q') ?? '';
  if (!props.nodes.length) return <><PageHeader title="Học theo chương" /><Empty title="Giáo trình đang được rà soát">
    <TextLink to="/sources">Xem tài liệu ngữ pháp</TextLink>
  </Empty></>;
  return <div className="grid min-w-0 items-start gap-5 xl:grid-cols-[16rem_minmax(0,1fr)]">
    <div className="min-w-0">
      <label className="relative mb-3 block"><span className="sr-only">Tìm trong giáo trình</span>
        <Search className="absolute top-3.5 left-3 text-muted" size={16} aria-hidden="true" />
        <input className={`${inputStyle} pl-9 text-sm`} type="search" value={q} onChange={e => setParams(e.target.value ? { q: e.target.value } : {}, { replace: true })} placeholder="Mã hoặc tên chương" />
      </label>
      <CurriculumTree key={node?.id ?? 'root'} nodes={props.nodes} current={node} query={q} progress={progress} groups={curriculum.groups} />
    </div>
    {node ? <Lesson key={node.id} {...props} node={node} progress={progress} groups={curriculum.groups}
      brief={props.catalog.status === 'study' && props.brief?.nodeId === node.id ? props.brief : undefined} /> : nodeId
      ? <Empty title="Không tìm thấy mục này"><Link className={secondary} to="/learn">Về giáo trình</Link></Empty>
      : <section className="min-w-0"><PageHeader title="Học theo chương" description={props.catalog.status === 'study'
        ? 'Mục tiêu, lý thuyết và ví dụ song ngữ theo từng chương.' : 'Giáo trình theo mã mục và thứ tự từ tài liệu Word.'} />
        {recent ? <Link className={`${primary} mb-4`} to={`/learn/${recent.id}`}>Đọc tiếp · {lessonLinks.get(recent.id)?.title}</Link>
          : firstLesson && <Link className={`${primary} mb-4`} to={`/learn/${firstLesson.id}`}>Mở mục đầu tiên</Link>}
        {bookmarked.length > 0 && <details className={`${card} mb-4 p-4`}>
          <summary className="cursor-pointer font-semibold">Các mục đã đánh dấu ({bookmarked.length})</summary>
          <ul className="mt-2 space-y-2">{bookmarked.map(item =>
            <li key={item.id}><Link className="text-brand underline" to={`/learn/${item.id}`}>{lessonLinks.get(item.id)?.title}</Link></li>)}</ul>
        </details>}
        <h2 className="mb-3 text-lg font-bold">Các phần giáo trình</h2>
        <ul className="grid gap-3">{curriculum.parts.map(part =>
          <li key={part.id}><Link className={`${card} block space-y-2 p-5 hover:border-brand`} to={`/learn/${part.id}`}>
            <span className="block font-semibold">{part.title}</span>
            <LessonMeter row={part} />
          </Link></li>)}</ul>
        <ChapterBreakdown curriculum={curriculum} />
      </section>}
  </div>;
}
