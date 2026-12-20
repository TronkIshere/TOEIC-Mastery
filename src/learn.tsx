import { useEffect, useState } from 'react';
import { Link, useParams, useSearchParams } from 'react-router-dom';
import { Bookmark, Check, ChevronRight, Search, Square, Volume2 } from 'lucide-react';
import { useVocabularyTts, type VoiceMode } from './vocabulary-tts';
import { useLiveQuery } from 'dexie-react-hooks';
import { chapterScope, fold, loadLesson, loadVocab, vocabularyTitle } from './content';
import { VocabularyMeter } from './vocabulary-meter';
import type { Block, Catalog, Node } from './content';
import { db, isMastered, recordLesson, recordLexeme, setLessonCompletion } from './storage';
import { vocabularyTerm } from './vocabulary-quiz';
import type { LessonState } from './storage';
import { card, Confirm, DataTable, Empty, ErrorNotice, inputStyle, PageHeader, primary, secondary, TextLink, useResource } from './ui';
import { focusLessonSection, StudyContents, StudyExamples } from './lesson-guide';
import { StructureStudy } from './structure-study';

type Props = { catalog: Catalog; nodes: Node[] };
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

function TenseTimeline({ tenses, selected }: { tenses: Node[]; selected?: string }) {
  const index = tenses.findIndex(node => node.id === selected);
  const [compare, setCompare] = useState('');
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
    {index >= 0 && <div className="mt-4">
      <div aria-hidden="true" className="relative my-3 grid grid-cols-3 items-center before:absolute before:inset-x-[15%] before:h-0.5 before:bg-line">
        {times.map((time, i) => <span key={time} className={`relative mx-auto size-3 rounded-full ${i === Math.floor(index / 4) ? 'animate-pulse bg-brand motion-reduce:animate-none' : 'bg-muted'}`} />)}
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
  const needle = fold(query.trim());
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
  const needle = fold(query.trim());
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

function CurriculumTree({ nodes, current, query, progress }: { nodes: Node[]; current?: Node; query: string; progress: Map<string, LessonState> }) {
  const search = fold(query);
  const matches = search ? nodes.filter(n => fold(n.title).includes(search)) : [];
  const selectedChapter = current?.level === 3 ? current.parentId : current?.id;
  const selectedPart = nodes.find(n => n.id === selectedChapter)?.parentId ?? current?.id;
  const nodeLink = (n: Node) => <Link to={`/learn/${n.id}`} aria-current={current?.id === n.id ? 'page' : undefined}
    className={`block min-h-10 rounded px-2 py-2 text-sm hover:bg-tint ${current?.id === n.id ? 'font-semibold text-brand' : ''}`}>
    {n.title}{progress.get(n.id)?.completed && <span className="ml-1 inline-flex items-center text-xs font-semibold text-good"><Check size={14} />Đã học</span>}
  </Link>;
  return <nav className={`${card} p-3`} aria-label="Cây giáo trình">
    {search ? matches.length ? <ul className="max-h-112 overflow-auto">{matches.map(n => <li key={n.id}>{nodeLink(n)}</li>)}</ul>
      : <p className="p-2 text-sm text-muted">Không tìm thấy mục phù hợp.</p>
      : nodes.filter(n => n.level === 1).map((part, i) => <details key={part.id} open={selectedPart === part.id || (!current && i === 1)}>
        <summary className="rounded px-2 py-2.5 text-sm font-bold hover:bg-canvas">{part.title}</summary>
        <ul className="ml-3 border-l border-line pl-2">{nodes.filter(n => n.parentId === part.id).map(chapter => {
          const children = nodes.filter(n => n.parentId === chapter.id);
          return <li key={chapter.id}>{children.length ? <details open={selectedChapter === chapter.id}>
            <summary className="rounded px-2 py-2.5 text-sm hover:bg-canvas">{chapter.title}{progress.get(chapter.id)?.completed && <span className="ml-1 text-xs font-semibold text-good">✓ Đã học</span>}</summary>
            <ul className="ml-2 border-l border-line pl-2"><li><Link className="block min-h-10 px-2 py-2 text-sm text-brand" to={`/learn/${chapter.id}`}>Mở chương</Link></li>
              {children.map(n => <li key={n.id}>{nodeLink(n)}</li>)}
            </ul>
          </details> : nodeLink(chapter)}</li>;
        })}</ul>
      </details>)}
  </nav>;
}

function Lesson({ catalog, nodes, node, progress }: Props & { node: Node; progress: Map<string, LessonState> }) {
  const blocks = useResource(`${catalog.version}:${node.id}`, () =>
    node.hasLesson ? loadLesson(catalog.version, node) : Promise.resolve(undefined));
  const [query, setQuery] = useState('');
  const guide = blocks.value?.guide;
  const state = progress.get(node.id);
  const [error, setError] = useState<unknown>();
  useEffect(() => { if (node.hasLesson) recordLesson(node.id).catch(setError); }, [node.id, node.hasLesson]);
  const parent = nodes.find(n => n.id === node.parentId);
  const children = nodes.filter(n => n.parentId === node.id);
  const siblingLessons = nodes.filter(n => n.parentId === node.parentId && n.hasLesson);
  const position = siblingLessons.findIndex(n => n.id === node.id);
  const previous = position > 0 ? siblingLessons[position - 1] : undefined;
  const next = position >= 0 ? siblingLessons[position + 1] : undefined;
  const childLessons = children.filter(n => n.hasLesson);
  const completedChildren = childLessons.filter(n => progress.get(n.id)?.completed).length;
  const tenses = nodes.filter(n => /^3\.(?:[1-9]|1[0-2])$/.test(n.code ?? ''));
  const scope = chapterScope(nodes, node.id);
  const [saving, setSaving] = useState(false);
  const [confirmBatch, setConfirmBatch] = useState(false);
  const targets = node.hasLesson ? [node.id] : nodes.filter(n => n.hasLesson && scope.has(n.id)).map(n => n.id);
  const done = targets.filter(id => progress.get(id)?.completed).length;
  const completed = done === targets.length;
  async function toggleCompletion() {
    setError(undefined);
    setConfirmBatch(false);
    setSaving(true);
    try { await setLessonCompletion(targets, !completed); }
    catch (cause) { setError(cause); }
    finally { setSaving(false); }
  }
  const completion = targets.length > 0 && <button type="button" disabled={saving} aria-pressed={completed}
    className={completed ? 'inline-flex min-h-11 items-center gap-2 rounded-lg bg-good px-4 py-2 font-semibold text-panel' : primary}
    onClick={() => node.hasLesson ? void toggleCompletion() : setConfirmBatch(true)}>
    <Check size={16} aria-hidden="true" />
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
    <div className="mb-3 flex flex-wrap items-center gap-2 text-sm text-muted">
      <Link className="text-brand hover:underline" to="/learn">Giáo trình</Link>
      {parent && <><ChevronRight size={14} aria-hidden="true" /><Link className="text-brand hover:underline" to={`/learn/${parent.id}`}>{parent.title}</Link></>}
    </div>
    <PageHeader title={node.title}>
      <div className="flex flex-wrap gap-2">{completion}
        {node.hasLesson && <button type="button" className={secondary} aria-pressed={state?.bookmarked ?? false} onClick={() => recordLesson(node.id, { bookmarked: !state?.bookmarked }).catch(setError)}>
          <Bookmark size={16} fill={state?.bookmarked ? 'currentColor' : 'none'} aria-hidden="true" /> {state?.bookmarked ? 'Đã lưu dấu trang' : 'Lưu dấu trang'}
        </button>}
      </div>
    </PageHeader>
    {confirmBatch && <Confirm title={completed ? 'Bỏ đánh dấu cả mục?' : 'Hoàn thành cả mục?'} confirm="Xác nhận"
      onClose={() => setConfirmBatch(false)} onConfirm={() => void toggleCompletion()}>
      {completed ? `Bỏ trạng thái đã học của ${done} bài trong mục này.` : `Đánh dấu đã học cho ${targets.length - done} bài còn lại trong mục này.`}
    </Confirm>}
    {error ? <ErrorNotice error={error} /> : null}
    {(node.code === '3' || tenses.some(n => n.id === node.id)) && <TenseTimeline tenses={tenses} selected={node.id} />}
    {node.hasLesson && <div className={guide ? 'grid min-w-0 items-start gap-4 2xl:grid-cols-[minmax(0,1fr)_13rem]' : undefined}>
      {guide && <div className="2xl:col-start-2 2xl:row-start-1 2xl:self-stretch">
        <StudyContents guide={guide} node={node} nodes={nodes} onSource={() => {
          setQuery('');
          requestAnimationFrame(() => focusLessonSection(guide.sourceBlockId));
        }} />
      </div>}
      <div className="min-w-0 2xl:col-start-1 2xl:row-start-1">
        {guide && <section id="lesson-goal" tabIndex={-1} className={`${card} mb-4 scroll-mt-24 p-5 sm:p-6`}>
          <h2 className="mb-2 text-lg font-semibold">Mục tiêu bài học</h2>
          <p className="max-w-prose">{guide.goal}</p>
        </section>}
        {(!guide || blocks.value?.source.length) && <section id="lesson-theory" tabIndex={-1}
          className={`${card} scroll-mt-24 space-y-4 p-5 sm:p-6`} aria-label="Nội dung lý thuyết">
      {blocks.error ? <ErrorNotice error={blocks.error} retry={blocks.retry} /> : !blocks.value
        ? <p role="status">Đang tải bài học…</p>
        : blocks.value.source.length ? <LessonText blocks={blocks.value.source} title={node.title}
            wordFamily={node.code?.startsWith('32A.') ?? false} query={query} setQuery={setQuery} />
          : <p className="text-muted">Chọn một mục bên dưới để đọc nội dung.</p>}
        </section>}
        {guide && <StudyExamples guide={guide} />}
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
        <Check size={16} aria-hidden="true" />{completed ? 'Bỏ trạng thái đã học' : 'Hoàn thành bài học'}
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
      {childLessons.length > 0 && <p className="text-sm text-muted">Đã học {completedChildren}/{childLessons.length} mục lý thuyết trong phần này.</p>}
      <ul className="grid gap-2 sm:grid-cols-2">{children.map(n =>
        <li key={n.id}><Link className={`${card} flex items-center justify-between gap-2 p-3 text-brand hover:underline`} to={`/learn/${n.id}`}>
          {n.title}{progress.get(n.id)?.completed && <span className="shrink-0 text-xs text-muted">Đã học</span>}
        </Link></li>)}</ul>
    </section>}
    {(previous || next) && <nav className="mt-6 flex flex-wrap gap-3" aria-label="Chuyển mục học">
      {previous && <Link className={secondary} to={`/learn/${previous.id}`}>Mục trước · {previous.title}</Link>}
      {next && <Link className={secondary} to={`/learn/${next.id}`}>Mục tiếp · {next.title}</Link>}
    </nav>}
  </article>;
}

export function Learn(props: Props) {
  const { nodeId } = useParams();
  const [params, setParams] = useSearchParams();
  const node = props.nodes.find(n => n.id === nodeId || n.code === nodeId);
  const saved = useLiveQuery(() => db.lessons.orderBy('visitedAt').reverse().toArray());
  if (!saved) return <p role="status">Đang mở tiến độ học…</p>;
  const progress = new Map(saved.map(item => [item.id, item]));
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
      <CurriculumTree key={node?.id ?? 'root'} nodes={props.nodes} current={node} query={q} progress={progress} />
    </div>
    {node ? <Lesson key={node.id} {...props} node={node} progress={progress} /> : nodeId
      ? <Empty title="Không tìm thấy mục này"><Link className={secondary} to="/learn">Về giáo trình</Link></Empty>
      : <section><PageHeader title="Học theo chương" description={props.catalog.status === 'study'
        ? 'Mục tiêu, lý thuyết và ví dụ song ngữ theo từng chương.' : 'Giáo trình theo mã mục và thứ tự từ tài liệu Word.'} />
        {recent ? <Link className={`${primary} mb-4`} to={`/learn/${recent.id}`}>Đọc tiếp · {lessonLinks.get(recent.id)?.title}</Link>
          : firstLesson && <Link className={`${primary} mb-4`} to={`/learn/${firstLesson.id}`}>Mở mục đầu tiên</Link>}
        {bookmarked.length > 0 && <details className={`${card} mb-4 p-4`}>
          <summary className="cursor-pointer font-semibold">Các mục đã đánh dấu ({bookmarked.length})</summary>
          <ul className="mt-2 space-y-2">{bookmarked.map(item =>
            <li key={item.id}><Link className="text-brand underline" to={`/learn/${item.id}`}>{lessonLinks.get(item.id)?.title}</Link></li>)}</ul>
        </details>}
        <h2 className="mb-3 text-lg font-bold">Các phần giáo trình</h2>
        <ul className="grid gap-3">{props.nodes.filter(n => n.level === 1).map(part => {
          const scope = chapterScope(props.nodes, part.id);
          const lessons = props.nodes.filter(item => item.hasLesson && scope.has(item.id));
          const done = lessons.filter(item => progress.get(item.id)?.completed).length;
          return <li key={part.id}><Link className={`${card} block space-y-1 p-5 hover:border-brand`} to={`/learn/${part.id}`}>
            <span className="block font-semibold">{part.title}</span>
            {lessons.length > 0 && <span className="block text-sm text-muted">Đã học {done}/{lessons.length} mục lý thuyết</span>}
          </Link></li>;
        })}</ul>
      </section>}
  </div>;
}

export function Vocabulary({ catalog, nodes }: Props) {
  const [params, setParams] = useSearchParams();
  const chapters = nodes.filter(n => catalog.vocabNodes.includes(n.id));
  const id = chapters.find(n => n.id === params.get('node'))?.id ?? chapters[0]?.id;
  const exercise = catalog.skills.find(skill => skill.kind === 'vocabulary' && id && skill.nodeIds.includes(id));
  const [all, setAll] = useState(false);
  const [pos, setPos] = useState('');
  const mastery = params.get('mastery') ?? '';
  function setMastery(value: string) {
    const next = new URLSearchParams(params);
    if (value) next.set('mastery', value);
    else next.delete('mastery');
    setParams(next, { replace: true });
    setLimit(24);
  }
  const scope = all ? 'all' : id;
  const list = useResource(`${catalog.version}/${scope}`, async () =>
    all ? (await Promise.all(chapters.map(n => loadVocab(catalog.version, n.id)))).flat()
      : id ? loadVocab(catalog.version, id) : []);
  const states = useLiveQuery(() => db.lexemes.toArray().catch(() => [])) ?? [];
  const reviewById = new Map(states.map(state => [state.id, state]));
  const mastered = states.filter(isMastered).length;
  const now = Date.now();
  const [query, setQuery] = useState('');
  const [limit, setLimit] = useState(24);
  const [error, setError] = useState<unknown>();
  const needle = fold(query);
  const tts = useVocabularyTts(JSON.stringify([scope, query, pos, mastery]));
  const labels = [...new Set(list.value?.flatMap(s => s.partOfSpeech?.split(' / ') ?? []))].sort((a, b) => a.localeCompare(b, 'vi'));
  const found = (list.value ?? []).filter(s => {
    const review = reviewById.get(s.id);
    if (pos && !s.partOfSpeech?.split(' / ').includes(pos)) return false;
    if (mastery === 'new' && review) return false;
    if (mastery === 'mastered' && !isMastered(review)) return false;
    if (mastery === 'unmastered' && isMastered(review)) return false;
    if (mastery === 'due' && (!review || review.dueAt > now)) return false;
    if (mastery === 'learning' && (!review || review.step >= 3)) return false;
    if (mastery === 'familiar' && (!review || review.step < 3)) return false;
    return !needle || fold(`${s.term} ${s.meaningVi} ${s.example} ${s.spokenText ?? ''}`).includes(needle);
  });
  const showRelated = (text: string) => {
    setAll(true); setQuery(text); setPos(''); setMastery(''); setLimit(24);
    document.getElementById('vocabulary-search')?.focus();
  };
  return <>
    <PageHeader title="Ngân hàng từ vựng" description={catalog.vocabCount
      ? `${catalog.vocabCount.toLocaleString('vi-VN')} mục từ trong ${chapters.length} chủ đề.`
      : 'Tra từ theo chủ đề và lên lịch ôn lại.'}>
      {id && <Link className={primary} to="/vocabulary/quiz">Kiểm tra từ đã thuộc ({mastered})</Link>}
    </PageHeader>
    {!id ? <Empty title="Các bộ từ vựng đang được rà soát">
      <TextLink to="/sources">Xem hướng dẫn tự học</TextLink>
    </Empty> : <>
      <div className={`${card} mb-4 grid items-end gap-4 p-4 md:grid-cols-2 xl:grid-cols-4`}>
        <label className="min-w-0 text-sm font-semibold xl:col-span-2">Chủ đề
          <select className={`${inputStyle} mt-1`} disabled={all} value={id} onChange={e => {
            setParams({ node: e.target.value }); setLimit(24); setPos(''); setQuery('');
          }}>
            {chapters.map((n, i) => <option key={n.id} value={n.id}>{vocabularyTitle(n, i)}</option>)}
          </select></label>
        <label className="min-w-0 text-sm font-semibold xl:col-span-2">{all ? 'Tìm từ hoặc nghĩa trong toàn kho' : 'Tìm từ hoặc nghĩa trong chủ đề'}
          <input id="vocabulary-search" type="search" placeholder="applicant, ứng viên…" className={`${inputStyle} mt-1`} value={query} onChange={e => { setQuery(e.target.value); setLimit(24); }} />
        </label>
        <label className="min-w-0 text-sm font-semibold">Từ loại và nhóm
          <select className={`${inputStyle} mt-1`} value={pos} onChange={e => { setPos(e.target.value); setLimit(24); }}>
            <option value="">Tất cả</option>
            {labels.map(label => <option key={label}>{label}</option>)}
          </select>
        </label>
        <label className="min-w-0 text-sm font-semibold">Mức độ ghi nhớ
          <select className={`${inputStyle} mt-1`} value={mastery} onChange={e => setMastery(e.target.value)}>
            <option value="">Tất cả thẻ</option>
            <option value="mastered">Đã thuộc</option>
            <option value="unmastered">Chưa thuộc</option>
            <option value="new">Chưa học</option><option value="learning">Đang học</option>
            <option value="familiar">Đã quen</option><option value="due">Đến hạn ôn</option>
          </select>
        </label>
        <label className="min-w-0 text-sm font-semibold">Giọng đọc
          <select className={`${inputStyle} mt-1`} value={tts.voice} onChange={e => tts.setVoice(e.target.value as VoiceMode)}>
            <option value="recording">Bản ghi Mỹ</option>
            <option value="en-US">TTS Mỹ · thiết bị</option><option value="en-GB">TTS Anh · thiết bị</option>
          </select>
        </label>
        <label className="min-w-0 text-sm font-semibold">Tốc độ đọc
          <select className={`${inputStyle} mt-1`} value={tts.rate} onChange={e => tts.setRate(Number(e.target.value))}>
            {[0.75, 0.9, 1, 1.25].map(rate => <option key={rate} value={rate}>{rate.toLocaleString('vi-VN')}×</option>)}
          </select>
        </label>
        <label className="flex min-h-10 items-center gap-2 text-sm font-semibold md:col-span-2"><input type="checkbox" className="size-4 accent-brand-solid" checked={all}
          onChange={e => { setAll(e.target.checked); setPos(''); setLimit(24); }} /> Tìm trong toàn kho</label>
        <p className="text-xs leading-relaxed text-muted md:col-span-2">IPA Mỹ tham khảo, tạo tự động. Với tiền tố và hậu tố, bấm loa để nghe từ minh họa.</p>
      </div>
      {list.value && <div className={`${card} mb-4 grid gap-3 p-4 sm:grid-cols-[auto_1fr] sm:items-center sm:gap-6`}>
        <h2 className="font-bold">{all ? 'Tiến độ toàn kho' : 'Tiến độ chủ đề này'}</h2>
        <VocabularyMeter total={list.value.length}
          known={list.value.filter(word => isMastered(reviewById.get(word.id))).length} />
      </div>}
      {exercise && !all && <div className="mb-4 flex flex-wrap gap-2">
        {Boolean(exercise.studyPractice) && <Link className={secondary} to={`/practice?skill=${exercise.id}&node=${id}&size=all`}>
          Luyện {exercise.studyPractice} câu
        </Link>}
        {Boolean(exercise.studyCheck) && <Link className={secondary} to={`/tests?skill=${exercise.id}&node=${id}&size=all`}>
          Kiểm tra {exercise.studyCheck} câu
        </Link>}
      </div>}
      {error ? <ErrorNotice error={error} /> : null}
      {list.error ? <ErrorNotice error={list.error} retry={list.retry} /> : !list.value
        ? <p role="status">Đang tải từ vựng…</p>
        : !found.length ? <Empty title="Không có thẻ phù hợp" /> : <>
          <p className="mb-3 text-sm text-muted" aria-live="polite">{found.length} mục trong bộ lọc</p>
          {tts.notice && <p className="mb-3 text-sm text-warn" role="status">{tts.notice}</p>}
          <div className="grid items-start gap-3 md:grid-cols-2 xl:grid-cols-3">{found.slice(0, limit).map(s => {
            const review = reviewById.get(s.id);
            const playing = tts.playing === s.id;
            const spoken = s.spokenText ?? s.term;
            const term = vocabularyTerm(s);
            const known = isMastered(review);
            return <article key={s.id} className={`${card} relative min-w-0 p-4 [overflow-wrap:anywhere] ${playing ? 'border-brand ring-1 ring-brand' : ''}`}>
              <button type="button" aria-label={`${playing ? 'Dừng đọc' : 'Nghe'} ${spoken}`} aria-pressed={playing}
                title={playing ? 'Dừng đọc' : 'Nghe phát âm'} onClick={() => tts.toggle({ id: s.id, text: spoken, audio: s.audio })}
                className={`absolute top-3 right-3 grid size-11 place-items-center rounded-full ${playing ? 'bg-brand-solid text-white' : 'bg-tint text-brand hover:ring-1'}`}>
                {playing ? <Square size={17} fill="currentColor" aria-hidden="true" /> : <Volume2 size={21} aria-hidden="true" />}
              </button>
              {s.partOfSpeech && <div className="mb-3 mr-12 text-xs font-semibold text-good">{s.partOfSpeech}</div>}
              <details>
              <summary className="mr-12 min-h-10 cursor-pointer text-lg leading-tight font-bold text-brand">
                <span lang="en">{term}</span>
                <span className="mt-1 block text-base font-medium text-ink" lang="vi">{s.meaningVi}</span>
              </summary>
              {s.example && <div className="my-3 rounded-lg bg-canvas p-3 text-sm leading-relaxed">
                <p className="mb-1 text-xs font-semibold text-muted">{s.exampleSource === 'supplement' ? 'Ví dụ bổ sung' : 'Ví dụ và cách dùng'}</p>
                <p>{s.example}</p>
              </div>}
              {s.wordFamily && <div className="mb-3 text-sm">
                <p className="mb-1 font-semibold">Họ từ{s.familyHead && <span lang="en"> · {s.familyHead}</span>}</p>
                <dl>{Object.entries(s.wordFamily).map(([label, value]) => <div key={label} className="flex flex-wrap justify-between gap-x-2 py-0.5">
                  <dt className="text-muted">{label}</dt><dd lang="en" className="font-medium">{value.replaceAll('/', ' / ')}</dd>
                </div>)}</dl>
              </div>}
              {s.collocations && <div className="mb-2 text-sm"><p className="font-semibold">Cụm từ liên quan</p>
                {s.collocations.map(phrase => <button key={phrase} lang="en" onClick={() => showRelated(phrase)}
                  className="block min-h-9 text-left font-medium text-brand hover:underline">{phrase} →</button>)}</div>}
              <Link className="text-sm text-brand underline" to={`/learn/${s.sourceNodeId}`}>Xem bài gốc</Link>
              <div className="mt-3 flex flex-wrap gap-2">
                <button className={secondary} onClick={() => recordLexeme(s.id, false).catch(setError)}>Cần ôn</button>
                <button className={primary} onClick={() => recordLexeme(s.id, true).catch(setError)}>Đã nhớ</button>
              </div>
              </details>
              {s.ipa && <div className="mt-2 text-sm text-muted" lang="en-US">
                {spoken !== term && <span className="mr-2 font-medium text-ink">{spoken}</span>}{s.ipa}
              </div>}
              <div className="mt-3 flex flex-wrap items-center justify-between gap-x-2 border-t border-line pt-1">
                <label className="flex min-h-11 cursor-pointer items-center gap-2 text-sm font-semibold has-checked:text-good">
                  <input type="checkbox" aria-label={`Đã thuộc ${term}`} checked={known} className="size-4 accent-brand-solid"
                    onChange={e => recordLexeme(s.id, e.target.checked).catch(setError)} />
                  Đã thuộc
                </label>
                {review && <span className="text-xs text-muted">Ôn tiếp {new Date(review.dueAt).toLocaleDateString('vi-VN')}</span>}
              </div>
            </article>;
          })}</div>
          {found.length > limit && <button className={`${secondary} mt-4`} onClick={() => setLimit(n => n + 24)}>Hiện thêm</button>}
        </>}
    </>}
  </>;
}
