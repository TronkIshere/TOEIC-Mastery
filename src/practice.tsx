import { answerPackId, isReviewDrill, reviewCode } from './common/review';
import { useLoading } from './common/loading';
import { useCallback, useEffect, useRef, useState } from 'react';
import type { FormEvent, ReactNode } from 'react';
import { Link, useNavigate, useRouteParams, useSearchParams } from './common/navigation';
import { useLiveQuery } from 'dexie-react-hooks';
import { ArrowLeft, ArrowRight, Check, Flag, Timer } from 'lucide-react';
import { assetUrl, authoring, chapterScope, loadSessionAnswers, loadExamAnswers, loadQuestions, validateAnswer } from './content';
import type { Answer, Catalog, Node, Question, Skill, Stimulus } from './content';
import { changeAttempt, createAttempt, db, evaluate, exposedFamilies, hasResponse, isAnswered, isTest, remaining } from './storage';
import type { Attempt, Grade, Mode } from './storage';
import { listeningSessions } from './listening';
import { ScoreMedal } from './common/motion';
import { submittedQuestions } from './learning-stats';
import { StructureStudy } from './structure-study';
import { challenge, questionType, types } from './study-filters';
import { Shelf } from './study-shelf';
import { card, Confirm, DataTable, Empty, ErrorNotice, inputStyle, PageHeader, primary, secondary, TextLink, useResource } from './common/ui';

type Area = 'practice' | 'tests' | 'structure' | 'reading' | 'listening';
const titles: Record<Area, string> = {
  practice: 'Luyện tập', tests: 'Kiểm tra', structure: 'Phân tích cấu trúc',
  reading: 'Listening & Reading · Luyện đọc', listening: 'Listening & Reading · Luyện nghe',
};
const skillLabels: Record<string, string> = {
  grammar: 'Ngữ pháp', structure: 'Cấu trúc câu', vocabulary: 'Từ vựng', listening: 'Luyện nghe', reading: 'Luyện đọc',
};
const modeLabels: Partial<Record<Mode | 'structure-study', string>> = {
  practice: 'Luyện áp dụng', 'structure-study': 'Học cấu trúc', 'structure-practice': 'Luyện cấu trúc',
  'structure-test': 'Kiểm tra cấu trúc', 'topic-test': 'Kiểm tra chủ đề', 'mixed-test': 'Kiểm tra hỗn hợp',
  'part-practice': 'Luyện theo Part', 'part-test': 'Kiểm tra theo Part', 'full-mock': 'Thi thử Listening & Reading',
};

function availableModes(area: Area): (Mode | 'structure-study')[] {
  if (area === 'structure') return ['structure-study', 'structure-practice', 'structure-test'];
  if (area === 'tests') return ['topic-test', 'mixed-test', 'part-test'];
  return area === 'reading' || area === 'listening' ? ['part-practice', 'part-test'] : ['practice'];
}

function permitted(area: Area, mode: Mode | 'structure-study', skill: Skill) {
  if (area === 'structure') return skill.id.startsWith('structure-');
  if (area === 'listening') return /^part-[1-4]$/.test(skill.id) || skill.id === 'part-1-scenes';
  if (area === 'reading') return /^part-[5-7]$/.test(skill.id);
  if (mode === 'part-test') return /^part-[1-7]$/.test(skill.id) || skill.id === 'part-1-scenes';
  return !skill.id.startsWith('structure-');
}

function questionGroups(questions: Question[]) {
  const groups = new Map<string, Question[]>();
  for (const question of questions) {
    const key = question.stimulusId ? `stimulus:${question.stimulusId}` : question.id;
    const group = groups.get(key);
    if (group) group.push(question);
    else groups.set(key, [question]);
  }
  return [...groups.values()];
}

function selectQuestions(groups: Question[][], size: number, mixed: boolean) {
  if (!mixed) {
    if (groups.reduce((count, group) => count + group.length, 0) === size) return groups.flat();
    if (groups.every(group => group.length === 1)) return groups.slice(0, size).flat();
  }
  if (mixed) {
    const turns = new Map<string, number>();
    const ranked = groups.map(group => {
      const skill = group[0].skill;
      const turn = turns.get(skill) ?? 0;
      turns.set(skill, turn + 1);
      return { group, turn };
    });
    groups = ranked.sort((a, b) => a.turn - b.turn).map(entry => entry.group);
  }
  const reachable = new Map<number, Question[]>([[0, []]]);
  for (const group of groups) {
    for (const [count, questions] of [...reachable]) {
      const total = count + group.length;
      if (total > size || reachable.has(total)) continue;
      const selected = [...questions, ...group];
      if (total === size) return selected;
      reachable.set(total, selected);
    }
  }
  return [];
}

export function Setup({ catalog, area, nodes }: { catalog: Catalog; area: Area; nodes: Node[] }) {
  const [search, setSearch] = useSearchParams();
  const navigate = useNavigate();
  const study = catalog.status === 'study';
  const modes = availableModes(area);
  const mode = modes.find(m => m === search.get('mode')) ?? (area === 'structure' ? 'structure-practice' : modes[0]);
  const chapterId = search.get('node');
  const chapter = nodes.find(n => n.id === chapterId);
  const scope = chapterId ? chapterScope(nodes, chapterId) : undefined;
  const test = mode !== 'structure-study' && isTest(mode);
  const freshOnly = (test && !study) || search.get('fresh') === 'yes';
  const pendingOnly = study && !freshOnly && search.get('pending') === 'yes';
  const level = search.get('level') ?? '';
  const format = search.get('format') ?? '';
  function filter(name: string, value: string) {
    const next = new URLSearchParams(search);
    if (value) next.set(name, value);
    else next.delete(name);
    if (name === 'skill' || name === 'mode') next.delete('format');
    if (name === 'pending') next.delete('fresh');
    if (name === 'fresh') next.delete('pending');
    setSearch(next);
  }
  const matching = catalog.skills.filter(s => permitted(area, mode, s)
    && (!study || (test ? s.studyCheck : s.studyPractice))
    && (!scope || s.nodeIds.some(id => scope.has(id))));
  const chosen = matching.find(s => s.id === search.get('skill')) ?? matching[0];
  const [quantity, setQuantity] = useState(5);
  const [minutes, setMinutes] = useState(0);
  const [error, setError] = useState<unknown>();
  const [busy, setBusy] = useState(false);
  const selected = mode === 'mixed-test' ? matching.filter(s => study || (authoring ? s.draftTest > 0 : s.approved > 0))
    : chosen ? [chosen] : [];
  const pack = useResource(`${catalog.version}:${mode}:${selected.map(s => s.id).join(',')}`, async () => {
    if (mode === 'structure-study' || (area === 'listening' && authoring)) return { questions: [], stimuli: {} };
    const sets = await Promise.all(selected.map(s => loadQuestions(catalog.version, s.id)));
    const bySkill = sets.map(set => set.questions.filter(q =>
      q.pool === (test ? 'topic-test' : 'practice')
      && (q.part === undefined || q.part >= 5 || (!authoring && q.stimulusId && set.stimuli[q.stimulusId]?.audio))
      && q.status === (study ? 'study' : authoring ? 'draft' : 'published')));
    return { questions: bySkill.flat(), stimuli: Object.assign({}, ...sets.map(s => s.stimuli)) as Record<string, Stimulus> };
  });
  const historyFilter = freshOnly ? 'fresh' : pendingOnly ? 'pending' : '';
  const history = useLiveQuery(async () => {
    if (!historyFilter) return;
    const attempts = await db.attempts.toArray();
    const used = historyFilter === 'fresh' ? exposedFamilies(attempts, authoring)
      : new Set(Array.from(submittedQuestions(attempts, catalog.version), q => q.id));
    return { filter: historyFilter, used };
  }, [historyFilter, catalog.version]);
  const waiting = Boolean(historyFilter && history?.filter !== historyFilter);
  useLoading(busy || waiting);
  const groups = questionGroups(pack.value?.questions ?? []);
  const stimulusFor = (q: Question) => q.stimulusId ? pack.value?.stimuli[q.stimulusId] : undefined;
  const formats = new Set(groups.map(([q]) => questionType(q, stimulusFor(q))));
  const eligible = groups.filter(group => {
    const stimulus = stimulusFor(group[0]);
    return (!level || level === challenge(group, stimulus))
      && (!format || format === questionType(group[0], stimulus))
      && (!freshOnly || group.every(q => !history?.used.has(q.family)))
      && (!pendingOnly || group.some(q => !history?.used.has(q.id)));
  });
  const eligibleCount = eligible.reduce((count, group) => count + group.length, 0);
  const shortSizes = study ? [1, 2, 3, 4] : [1];
  const fullSize = mode !== 'mixed-test' ? eligibleCount : Math.min(50, eligibleCount);
  const wholeTopic = study && mode !== 'mixed-test';
  const options = [...new Set([...shortSizes, 5, 10, 20, 30, Math.min(50, eligibleCount), fullSize].filter(x => x > 0))]
    .sort((a, b) => a - b)
    .filter(size => !study || selectQuestions(eligible, size, mode === 'mixed-test').length === size);
  const selectedQuantity = wholeTopic && search.get('size') === 'all' && fullSize > 0 ? fullSize
    : study && !options.includes(quantity) ? options[0] ?? quantity : quantity;
  const questions = selectQuestions(eligible, selectedQuantity, mode === 'mixed-test');

  async function begin(event: FormEvent) {
    event.preventDefault();
    if (waiting || !pack.value || questions.length !== selectedQuantity || mode === 'structure-study') return;
    setBusy(true);
    setError(undefined);
    try {
      const stimuli = Object.fromEntries(questions.flatMap(q =>
        q.stimulusId && pack.value?.stimuli[q.stimulusId] ? [[q.stimulusId, pack.value.stimuli[q.stimulusId]]] : []));
      const attempt = await createAttempt({ version: catalog.version, draft: authoring, mode, questions, stimuli, minutes: test ? minutes : 0 });
      navigate(`/session/?id=${attempt.id}`);
    } catch (cause) { setError(cause); } finally { setBusy(false); }
  }

  const structureGuide = nodes.find(n => n.code === '14F.1');
  const listeningGuide = nodes.find(n => n.code === '40B');
  return <>
    <PageHeader title={titles[area]} description={study
      ? test ? 'Tự kiểm tra theo chuyên đề và làm lại khi cần. Xem đáp án sau khi nộp.' : mode === 'structure-study'
        ? undefined : 'Làm bài tự học và xem lời giải tiếng Việt.'
      : area === 'tests'
      ? 'Chọn bộ kiểm tra. Đáp án mở sau khi nộp.'
      : mode === 'structure-study' ? undefined : 'Chọn chuyên đề để xem số câu có thể dùng trong phiên.'} />
    {chapter && <p className="mb-4 text-sm"><Link className="font-medium text-brand hover:underline" to={`/learn/${chapter.id}`}>{chapter.title}</Link></p>}
    <div className="mb-4 flex flex-wrap gap-2" aria-label="Chế độ học">
      {modes.map(m => <button key={m} className={m === mode ? primary : secondary} aria-pressed={m === mode}
        onClick={() => filter('mode', m)}>{modeLabels[m]}</button>)}
    </div>
    {area === 'listening' && (authoring || !matching.length) ? <Empty title="Các bài nghe đang được đối chiếu với kịch bản">
      <TextLink to={listeningGuide ? `/learn/${listeningGuide.id}` : '/sources'}>Xem hướng dẫn luyện nghe</TextLink>
    </Empty> : mode === 'structure-study' ? <StructureStudy guideId={structureGuide?.id} /> : !matching.length ? <Empty title={chapterId ? 'Mục này chưa có bộ câu hỏi phù hợp' : 'Các bộ câu hỏi đang được rà soát'}>
      <TextLink to={area === 'structure' ? '/structure?mode=structure-study' : '/sources'}>
        {area === 'structure' ? 'Xem ví dụ phân tích câu' : 'Xem bài mẫu TOEIC'}
      </TextLink>
    </Empty> :
      <form onSubmit={begin} className={`${card} grid max-w-3xl gap-4 p-5 sm:p-6`}>
        {mode !== 'mixed-test' && <label className="text-sm font-semibold">Chuyên đề
          <select className={`${inputStyle} mt-1`} value={chosen?.id ?? ''} onChange={e => filter('skill', e.target.value)}>
            {[...new Set(matching.map(s => s.kind))].map(kind =>
              <optgroup key={kind} label={skillLabels[kind] ?? kind}>
                {matching.filter(s => s.kind === kind).map(s => <option value={s.id} key={s.id}>{s.title}</option>)}
              </optgroup>)}
          </select></label>}
        <div className="grid gap-4 sm:grid-cols-2">
          <label className="text-sm font-semibold">Số câu
            <select className={`${inputStyle} mt-1`} value={selectedQuantity} onChange={e => {
              const size = Number(e.target.value);
              setQuantity(size);
              if (wholeTopic) {
                const next = new URLSearchParams(search);
                if (size === fullSize) next.set('size', 'all');
                else next.delete('size');
                setSearch(next, { replace: true });
              }
            }}>
              {!options.includes(selectedQuantity) && <option value={selectedQuantity}>{selectedQuantity}</option>}
              {options.map(x => <option value={x} key={x}>{wholeTopic && x === fullSize ? `Toàn bộ (${x} câu)` : x}</option>)}
            </select>
          </label>
          {test && <label className="text-sm font-semibold">Giới hạn thời gian
            <select className={`${inputStyle} mt-1`} value={minutes} onChange={e => setMinutes(Number(e.target.value))}>
              <option value={0}>Không giới hạn</option><option value={5}>5 phút</option><option value={10}>10 phút</option><option value={20}>20 phút</option>
            </select></label>}
        </div>
        <div className="grid gap-3 sm:grid-cols-2">
          <label className="text-sm font-semibold">Độ khó ước tính
            <select className={`${inputStyle} mt-1`} value={level} onChange={e => filter('level', e.target.value)}>
              <option value="">Mọi mức</option>
              {Object.entries({ basic: 'Cơ bản', standard: 'Tiêu chuẩn', advanced: 'Nâng cao' }).map(([id, label]) =>
                <option key={id} value={id} disabled={!groups.some(g => challenge(g, stimulusFor(g[0])) === id)}>{label}</option>)}
            </select>
          </label>
          <label className="text-sm font-semibold">Dạng câu
            <select className={`${inputStyle} mt-1`} value={format} onChange={e => filter('format', e.target.value)}>
              <option value="">Tất cả dạng</option>
              {[...formats].map(id => <option key={id} value={id}>{types[id]}</option>)}
            </select>
          </label>
        </div>
        {study && <label className="flex min-h-10 items-center gap-2 text-sm font-semibold">
          <input type="checkbox" checked={pendingOnly} onChange={e => filter('pending', e.target.checked ? 'yes' : '')} />
          Chỉ lấy nhóm còn câu chưa làm
        </label>}
        {(!test || study) && <label className="flex min-h-10 items-center gap-2 text-sm font-semibold">
          <input type="checkbox" checked={freshOnly} onChange={e => filter('fresh', e.target.checked ? 'yes' : '')} />
          Chỉ lấy câu chưa gặp
        </label>}
        {pack.error ? <ErrorNotice error={pack.error} retry={pack.retry} /> : <p className="text-sm text-muted" aria-live="polite">
          {pack.value && !waiting ? `${eligibleCount} câu khả dụng${authoring ? ' trong bản nháp' : ''}.${freshOnly ? ' Đã loại các nhóm câu từng đưa vào phiên.' : ''}` : 'Đang kiểm tra số câu…'}
          {pendingOnly && !waiting && ' Giữ cả nhóm nếu còn câu chưa trả lời trong cùng bài đọc hoặc đoạn nghe.'}
        </p>}
        {pack.value && !eligibleCount ? <p className="text-sm text-warn">Không có câu phù hợp. Hãy đổi bộ lọc hoặc chọn chuyên đề khác.</p>
          : pack.value && questions.length !== selectedQuantity && <p className="text-sm text-warn">Chọn số câu khác. Câu dùng chung văn bản được giữ trong cùng một nhóm.</p>}
        {error ? <ErrorNotice error={error} /> : null}
        <button disabled={busy || questions.length !== selectedQuantity || waiting} className={`${primary} w-fit`}>{busy ? 'Đang lưu phiên…' : 'Bắt đầu'}</button>
      </form>}
  </>;
}

function Passage({ stimulus, answer }: { stimulus?: Stimulus; answer?: Answer }) {
  if (!stimulus?.documents?.length) return null;
  return <section className={`${card} min-w-0 space-y-3 self-start p-4`} aria-label="Tài liệu đọc">
    {stimulus.documents.map((doc, index) => {
      const fragments = answer?.documentEvidence ? answer.documentEvidence[doc.id] ?? []
        : answer?.evidence ? [answer.evidence] : [];
      const lower = doc.text.toLowerCase();
      const ranges = fragments.map(fragment => ({ start: lower.indexOf(fragment.toLowerCase()), length: fragment.length }))
        .filter(range => range.start >= 0).sort((a, b) => a.start - b.start || b.length - a.length);
      const marked: ReactNode[] = [];
      let cursor = 0;
      for (const range of ranges) {
        const end = range.start + range.length;
        if (end <= cursor) continue;
        const start = Math.max(cursor, range.start);
        marked.push(doc.text.slice(cursor, start), <mark className="bg-tint text-ink" key={start}>{doc.text.slice(start, end)}</mark>);
        cursor = end;
      }
      return <details key={doc.id} open={index === 0 || marked.length > 0}>
        <summary className="min-h-11 font-bold text-brand">{doc.id} · {doc.title}</summary>
        <p className="whitespace-pre-wrap break-words leading-relaxed [[data-reading=serif]_&]:font-serif" lang="en">
          {marked}{doc.text.slice(cursor)}
        </p>
      </details>;
    })}
  </section>;
}

function QuestionVisual({ stimulus, source, photoLabel }: { stimulus?: Stimulus; source?: string; photoLabel?: string }) {
  if (stimulus?.objects) return <Shelf objects={stimulus.objects} />;
  if (stimulus?.visualTable && !photoLabel) {
    const { title, headers, rows } = stimulus.visualTable;
    return <div className="mb-4"><DataTable caption={title} headers={headers} rows={rows} showCaption lang="en" /></div>;
  }
  if (stimulus?.visual?.startsWith('study/photos/part-1-scenes/')) {
    return <figure className="mb-4">
      <img className="max-h-[48vh] max-w-full rounded-lg object-contain" src={assetUrl(stimulus.visual)}
        alt={photoLabel ?? 'Ảnh cho bài nghe Part 1'} />
      <figcaption className="mt-1 text-xs text-muted">
        <a href={assetUrl('study/photos/part-1-scenes/credits.txt')} target="_blank" rel="noreferrer" className="underline">
          Nguồn và giấy phép ảnh · {stimulus.visual.split('/').pop()}
        </a>
      </figcaption>
    </figure>;
  }
  return stimulus?.visual ? <img className="mb-4 h-auto max-w-full rounded-lg"
    src={source ?? assetUrl(stimulus.visual)}
    alt={photoLabel ?? stimulus.visualDescription ?? 'Đồ họa của nhóm câu'} /> : null;
}

export function Explanation({ q, grade, feedback }: { q: Question; grade: Grade; feedback?: boolean }) {
  const selected = q.options.find(o => o.id === grade.selected);
  const answer = grade.answer;
  const code = reviewCode(q.id, answer.errorCode);
  return <section className={`${card} space-y-3 p-5 ${feedback ? 'arrive' : ''}`} aria-label="Lời giải">
    <h2 tabIndex={-1} className={`font-bold ${grade.correct ? 'text-good' : hasResponse(grade) ? 'text-bad' : 'text-ink'}`}>
      {feedback && grade.correct && <Check className="tick mr-2 inline" size={20} aria-hidden="true" />}
      {grade.correct ? 'Đúng' : hasResponse(grade) ? 'Chưa đúng' : 'Bỏ trống'}
      {q.roleTask ? ` · ${Object.values(grade.spanResults ?? {}).filter(Boolean).length}/${q.roleTask.spans.length} cụm đúng` : ` · Đáp án ${answer.answerId}`}
    </h2>
    {q.roleTask ? <ul className="space-y-1">{q.roleTask.spans.map(span =>
      <li key={span.id}><span lang="en" className="font-semibold">{span.text}</span> · {q.roleTask!.roles.find(role =>
        role.id === grade.judgedRubric?.[span.id])?.text} · {grade.spanResults?.[span.id] ? 'Đúng' :
          `Bạn chọn ${q.roleTask!.roles.find(role => role.id === grade.spanResponses?.[span.id])?.text ?? 'bỏ trống'}`}</li>
    )}</ul> : selected && !grade.correct && <p>Bạn chọn {selected.id}. {answer.rationale[selected.id]}</p>}
    <p>{answer.correctReasonVi}</p>
    {code && <p className="text-sm">{grade.correct ? 'Mã phân loại' : 'Mã lỗi'}{' '}
      <code className="break-all rounded bg-canvas px-2 py-1 font-semibold text-brand">{code}</code>
    </p>}
    {answer.sentenceTranslationVi && <div className="rounded-lg bg-canvas p-3">
      <h3 className="font-semibold">{answer.explanationSource === 'assisted' ? 'Bản dịch tham khảo' : 'Bản dịch'}</h3>
      <p className="mt-1 whitespace-pre-line">{answer.sentenceTranslationVi}</p>
    </div>}
    {answer.documentEvidence ? <ul className="space-y-1">{Object.entries(answer.documentEvidence).map(([id, excerpts]) =>
      <li key={id}><strong>Dẫn chứng · Tài liệu {id}</strong> <span lang="en">{excerpts.join(' … ')}</span></li>)}</ul>
      : answer.evidence && <p><strong>Dẫn chứng</strong> <span lang="en">{answer.evidence}</span></p>}
    <div className="space-y-2 border-l-2 border-brand pl-3">
      <p><strong>Mẹo nhận biết</strong> {answer.recognitionTipVi}</p>
      {answer.contrastVi && <p><strong>Ví dụ đối chiếu</strong> {answer.contrastVi}</p>}
    </div>
    {!!answer.transcript?.length && <details><summary className="min-h-10 py-2 font-semibold text-brand">Kịch bản nghe</summary>
      <ul lang="en" className="space-y-1">{answer.transcript.map((line, i) => <li key={i}>{line.speaker}. {line.text}</li>)}</ul>
    </details>}
    {!q.roleTask && <details><summary className="min-h-10 py-2 font-semibold text-brand">Phân tích từng lựa chọn</summary>
      <ul className="space-y-2 text-sm">{q.options.map(o => <li key={o.id}><strong>{o.id}.</strong> {answer.rationale[o.id]}</li>)}</ul>
    </details>}
    <details><summary className="min-h-10 py-2 font-semibold text-brand">Quy tắc và cách nhận biết</summary>
      <p>{answer.ruleVi}</p>
      <div className="mt-2 flex flex-wrap gap-3">{q.nodeIds.map((id, i) => <Link key={id} className="text-brand underline" to={`/learn/${id}`}>Mở mục lý thuyết {i + 1}</Link>)}</div>
    </details>
  </section>;
}

function studyClock(initial: Attempt) {
  const wall = Math.max(initial.updatedAt, Date.now());
  const monotonic = performance.now();
  return () => Math.floor(Math.max(Date.now(), wall + performance.now() - monotonic));
}

function ListeningClip({ stimulus, test, used, onPlay }: {
  stimulus: Stimulus; test: boolean; used: boolean; onPlay: () => Promise<boolean>;
}) {
  const player = useRef<HTMLAudioElement>(null);
  const [error, setError] = useState<unknown>();
  const [played, setPlayed] = useState(false);
  const [speed, setSpeed] = useState(1);
  return <div className="mb-4 space-y-2">
    <audio ref={player} src={assetUrl(stimulus.audio!)} controls={!test} preload="metadata" className={test ? 'hidden' : 'max-w-full'} />
    {test ? <button className={secondary} disabled={played || used} onClick={() => {
      if (played || used) return;
      setPlayed(true);
      const audio = player.current!;
      void audio.play().then(async () => {
        if (!await onPlay()) audio.pause();
      }, cause => { setError(cause); setPlayed(false); });
    }}>{used || played ? 'Đã mở bản ghi' : 'Nghe một lần'}</button> : <label className="flex max-w-56 items-center gap-2 whitespace-nowrap text-sm">Tốc độ
      <select className={inputStyle} value={speed} onChange={e => {
        const rate = Number(e.target.value);
        setSpeed(rate);
        if (player.current) player.current.playbackRate = rate;
      }}><option value={0.75}>0,75×</option><option value={1}>1×</option><option value={1.25}>1,25×</option></select>
    </label>}
    {error ? <ErrorNotice error={error} /> : null}
  </div>;
}

function Player({ attempt }: { attempt: Attempt }) {
  const navigate = useNavigate();
  const q = attempt.questions[attempt.index];
  const count = attempt.questions.length;
  const deadline = attempt.deadline;
  const clock = useRef(studyClock(attempt));
  const [seconds, setSeconds] = useState(() => deadline === undefined ? 0 : Math.ceil(remaining(deadline, Date.now(), clock.current()) / 1000));
  const [busy, setBusy] = useState(false);
  const pending = useRef(false);
  const auto = useRef(false);
  const [error, setError] = useState<unknown>();
  const [dialog, setDialog] = useState<'submit' | 'abandon'>();
  const [listeningAt, setListeningAt] = useState(0);
  const [volume, setVolume] = useState(100);
  const listening = attempt.exam?.section === 'listening';
  const media = attempt.exam ? listeningSessions.get(attempt.id) : undefined;
  const minIndex = attempt.exam?.section === 'reading' ? 100 : 0;
  const maxIndex = listening ? 100 : count;
  const [backward, setBackward] = useState(false);
  const [feedback, setFeedback] = useState<number>();
  const [retry, setRetry] = useState<Grade>();
  const test = isTest(attempt.mode);
  const selected = attempt.selections[q.id];
  const answered = isAnswered(attempt, q.id);
  const evaluation = test ? undefined : retry ?? attempt.results[q.id];
  const act = useCallback(async (change: Parameters<typeof changeAttempt>[2]) => {
    if (pending.current) return false;
    pending.current = true;
    setBusy(true);
    setError(undefined);
    try {
      if (change.type === 'move') setBackward(change.index < attempt.index);
      const saved = await changeAttempt(attempt.id, attempt.sequence, change, clock.current());
      if (change.type === 'check') setFeedback(saved.sequence);
      else if (change.type === 'move' || change.type === 'select' || change.type === 'select-span') setFeedback(undefined);
      if (change.type === 'move' || change.type === 'select' || change.type === 'select-span') setRetry(undefined);
      if (change.type === 'check' && attempt.results[change.questionId]) {
        const current = attempt.selections[change.questionId] ?? null;
        setRetry(evaluate(q, change.answer, current, attempt.spanSelections[change.questionId]));
      }
      if (saved.status === 'completed') navigate(`/results/?id=${saved.id}`, { replace: true });
      if (saved.status === 'abandoned') navigate(attempt.exam ? '/mocks' : '/tests', { replace: true });
      return true;
    } catch (cause) { setError(cause); return false; } finally {
      pending.current = false;
      setBusy(false);
    }
  }, [attempt, navigate, q]);

  const submit = useCallback(async () => {
    if (pending.current) return;
    setBusy(true);
    pending.current = true;
    try {
      const unansweredKeys = attempt.questions.filter(item => !attempt.results[item.id]);
      const keys = attempt.exam
        ? [await loadExamAnswers(attempt.version, attempt.exam.id, unansweredKeys)]
        : await Promise.all([...new Set(unansweredKeys.map(answerPackId))].map(skill => loadSessionAnswers(attempt.version, skill, unansweredKeys.filter(item => answerPackId(item) === skill))));
      const answers = Object.assign({}, ...keys) as Record<string, Answer>;
      pending.current = false;
      await act({ type: 'submit', answers });
    } catch (cause) { setError(cause); } finally {
      pending.current = false;
      setBusy(false);
    }
  }, [act, attempt]);
  const check = useCallback(async () => {
    if (!answered || test || pending.current) return;
    pending.current = true;
    setBusy(true);
    try {
      const key = attempt.results[q.id]?.answer ?? (await loadSessionAnswers(attempt.version, answerPackId(q), [q]))[q.id];
      pending.current = false;
      await act({ type: 'check', questionId: q.id, answer: validateAnswer(q, key) });
    } catch (cause) { setError(cause); } finally { pending.current = false; setBusy(false); }
  }, [act, answered, attempt.results, attempt.version, q, test]);
  const current = useRef({ act, attempt });
  current.current = { act, attempt };
  useEffect(() => {
    if (!media) return;
    if (!listening) return;
    let lastCue = '';
    const sync = () => {
      const now = Math.floor(media.audio.currentTime * 1000);
      setListeningAt(now);
      const cue = media.cues.find(item => item.startMs <= now && now < item.endMs);
      if (!cue || cue.questionId === lastCue || pending.current) return;
      const index = current.current.attempt.questions.findIndex(item => item.id === cue.questionId);
      if (index >= 0) {
        lastCue = cue.questionId;
        void current.current.act({ type: 'move', index });
      }
    };
    let terminal = false;
    const stop = (type: 'interrupt' | 'begin-reading') => {
      if (terminal) return;
      if (pending.current) { window.setTimeout(() => stop(type), 100); return; }
      terminal = true;
      void current.current.act({ type });
    };
    const ended = () => stop(Math.abs(media.listeningMs - media.audio.currentTime * 1000) <= 1000 ? 'begin-reading' : 'interrupt');
    const failed = () => stop('interrupt');
    const paused = () => { if (!media.audio.ended) failed(); };
    const seeking = () => failed();
    const rate = () => { if (media.audio.playbackRate !== 1) failed(); };
    const events: [string, () => void][] = [
      ['timeupdate', sync], ['ended', ended], ['error', failed], ['stalled', failed],
      ['pause', paused], ['seeking', seeking], ['ratechange', rate],
    ];
    for (const [event, listener] of events) media.audio.addEventListener(event, listener);
    sync();
    if (media.audio.ended) ended();
    else if (media.audio.paused) failed();
    return () => {
      for (const [event, listener] of events) media.audio.removeEventListener(event, listener);
    };
  }, [listening, media]);
  useEffect(() => {
    if (!media) return;
    if (media.cleanup !== undefined) window.clearTimeout(media.cleanup);
    const id = attempt.id;
    return () => {
      media.cleanup = window.setTimeout(() => {
        media.dispose();
        listeningSessions.delete(id);
      }, 0);
    };
  }, [attempt.id, media]);

  useEffect(() => {
    if (deadline === undefined) return;
    const tick = () => {
      const left = Math.ceil(remaining(deadline, Date.now(), clock.current()) / 1000);
      setSeconds(left);
      if (!left && !auto.current && !pending.current) {
        auto.current = true;
        setDialog(undefined);
        void submit();
      }
    };
    tick();
    const id = window.setInterval(tick, 250);
    document.addEventListener('visibilitychange', tick);
    return () => { window.clearInterval(id); document.removeEventListener('visibilitychange', tick); };
  }, [deadline, submit]);

  const expired = deadline !== undefined && seconds <= 0;
  useEffect(() => {
    const listener = (event: KeyboardEvent) => {
      if (event.altKey || event.ctrlKey || event.metaKey || event.shiftKey || event.repeat || busy || expired || dialog
          || (event.target instanceof HTMLElement && event.target.closest('input, button, a, textarea, select, summary, [contenteditable]'))) return;
      const key = event.key.toUpperCase();
      const choice = q.options.find(o => o.id === key) ?? (/^[1-4]$/.test(key) ? q.options[Number(key) - 1] : undefined);
      if (choice && !q.roleTask) { event.preventDefault(); void act({ type: 'select', questionId: q.id, optionId: choice.id }); }
      if (key === 'ENTER' && !test && answered) { event.preventDefault(); void check(); }
      if (key === 'ARROWLEFT' && attempt.index > minIndex) { event.preventDefault(); void act({ type: 'move', index: attempt.index - 1 }); }
      if (key === 'ARROWRIGHT' && attempt.index + 1 < maxIndex) { event.preventDefault(); void act({ type: 'move', index: attempt.index + 1 }); }
    };
    document.addEventListener('keydown', listener);
    return () => document.removeEventListener('keydown', listener);
  }, [act, answered, attempt.index, busy, check, dialog, expired, maxIndex, minIndex, q, test]);
  const timeLabel = `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;
  const guarded = busy || expired;
  const stimulus = q.stimulusId ? attempt.stimuli[q.stimulusId] : undefined;
  // Study clips contain the dialogue or description only. Mock recordings also read out the options.
  const hideText = Boolean(listening || isReviewDrill(q.id) || (q.type === 'toeic-mcq' && stimulus?.audio) || stimulus?.objects || (q.status !== 'study' && stimulus?.audio)) && (q.part ?? 5) < 3;
  const unanswered = attempt.questions.filter(item => !isAnswered(attempt, item.id)).length;
  if (listening && !media) return <Empty title="Bản ghi thi không còn chạy trong thẻ này">
    <p>Mở lại thẻ đang phát bản ghi. Sau khi tải lại hoặc đóng thẻ, bạn có thể lưu phiên ở trạng thái gián đoạn.</p>
    <button className={`${secondary} mt-3`} disabled={busy} onClick={() => void act({ type: 'interrupt' })}>Đánh dấu phiên gián đoạn</button>
    {error ? <ErrorNotice error={error} /> : null}
  </Empty>;
  return <>
    <PageHeader title={modeLabels[attempt.mode] ?? 'Ôn tập'} description={`Câu ${attempt.index + 1} / ${count}`}>
      <div className="flex flex-wrap items-center gap-3">
        {listening && media && <>
          <span className="text-sm text-muted">Listening · {Math.min(100, Math.floor(100 * listeningAt / media.listeningMs))}% bản ghi</span>
          <label className="flex min-h-11 items-center gap-2 text-sm">Âm lượng
            <input type="range" min={0} max={100} value={volume} onChange={e => {
              const v = Number(e.target.value);
              setVolume(v);
              media.audio.volume = v / 100;
            }} />
          </label>
        </>}
        {deadline !== undefined && <span role="timer" aria-label="Thời gian còn lại" className={`inline-flex items-center gap-2 font-semibold tabular-nums ${seconds <= 60 ? 'text-warn' : ''}`}><Timer size={18} aria-hidden="true" />{timeLabel}</span>}
        <span role="status" className="text-sm text-muted">{busy ? 'Đang xử lý…' : error ? 'Cần thử lại' : 'Đã lưu'}</span>
        {!listening && <button className={primary} disabled={busy} onClick={() => expired ? void submit() : setDialog('submit')}>Nộp bài</button>}
      </div>
    </PageHeader>
    {error ? <div className="mb-4"><ErrorNotice error={error} /></div> : null}
    <div className={`grid min-w-0 gap-4 ${stimulus?.documents?.length ? 'xl:grid-cols-2' : ''}`}>
      <Passage stimulus={stimulus} answer={evaluation?.answer} />
      <div className="min-w-0 space-y-4">
        <section className={`${card} p-5 sm:p-6`}>
          {stimulus?.audio && !attempt.exam && <ListeningClip key={stimulus.id} stimulus={stimulus} test={test}
            used={attempt.playedStimuli.includes(stimulus.id)} onPlay={() => act({ type: 'start-clip', stimulusId: stimulus.id })} />}
          <QuestionVisual stimulus={stimulus} source={stimulus?.visual ? media?.urls[stimulus.visual] : undefined}
            photoLabel={test && q.part === 1 ? `Ảnh cho câu ${attempt.index + 1}` : undefined} />
          <fieldset key={q.id} disabled={guarded} className={`min-w-0 ${!test ? 'slide' : ''}`}
            style={{ '--start': backward ? '-12px' : '12px' } as React.CSSProperties}>
            <legend className="mb-4 max-w-full break-words text-lg leading-relaxed font-semibold" lang={hideText || q.type === 'lexical-recall' ? 'vi' : 'en'}>
              {hideText ? `Câu ${attempt.index + 1}` : q.stem}
            </legend>
            {!q.roleTask && q.targetSpan && <p className="mb-4 w-fit rounded-md bg-tint px-2 py-1 font-semibold" lang="en">{q.targetSpan}</p>}
            {q.task === 'order' && q.roleTask && <p className="mb-3 rounded-md bg-canvas p-3" lang="en" aria-live="polite">
              {q.roleTask.roles.map(role => q.roleTask!.spans.find(s => attempt.spanSelections[q.id]?.[s.id] === role.id)?.text ?? '…').join(' ')}
            </p>}
            {q.roleTask ? <div className="grid gap-3 sm:grid-cols-2">{q.roleTask.spans.map(span => <label key={span.id}
              className="rounded-lg bg-tint p-3 text-sm font-semibold"><span lang="en">{span.text}</span>
              <select className={`${inputStyle} mt-1`}
                value={attempt.spanSelections[q.id]?.[span.id] ?? ''}
                onChange={event => void act({ type: 'select-span', questionId: q.id, spanId: span.id, role: event.target.value })}>
                <option disabled value="">{q.task === 'order' ? 'Chọn vị trí' : 'Chọn vai trò'}</option>
                {q.roleTask!.roles.map(role => <option value={role.id} key={role.id}>{role.text}</option>)}
              </select>
            </label>)}</div> : <div className="grid gap-2">
              {q.options.map(option => <label key={option.id}
                className={`answer flex min-h-12 min-w-0 items-center gap-3 rounded-lg border px-3 py-2.5 ${selected === option.id ? 'border-brand bg-tint' : 'border-line hover:bg-canvas'}`}>
                <input type="radio" name={`option-${q.id}`} checked={selected === option.id}
                  onChange={() => void act({ type: 'select', questionId: q.id, optionId: option.id })}
                  className="size-4 shrink-0 accent-brand-solid" />
                <span className="shrink-0 text-sm font-bold">{option.id}.</span>
                {!hideText && <span className="min-w-0 break-words">{option.text}</span>}
              </label>)}
            </div>}
          </fieldset>
          <div className="mt-4 flex flex-wrap gap-2">
            {!test && <button className={primary} disabled={guarded || !answered} onClick={() => void check()}>{attempt.results[q.id] ? 'Thử lại' : 'Kiểm tra'}</button>}
            <button className={`flag ${secondary}`} disabled={guarded} aria-pressed={attempt.flags.includes(q.id)} onClick={() => void act({ type: 'flag', questionId: q.id })}>
              <Flag size={16} aria-hidden="true" fill={attempt.flags.includes(q.id) ? 'currentColor' : 'none'} /> Đánh dấu
            </button>
          </div>
        </section>
        {evaluation && <div key={feedback ?? q.id}
          className={feedback && !evaluation.correct ? 'wrong rounded-xl ring-1 ring-bad' : ''}>
          <Explanation q={q} grade={evaluation} feedback={!!feedback} />
        </div>}
      </div>
    </div>
    <div className="mt-4 flex flex-wrap items-center justify-between gap-2">
      <button className={secondary} disabled={guarded || attempt.index === minIndex} onClick={() => void act({ type: 'move', index: attempt.index - 1 })}><ArrowLeft size={16} aria-hidden="true" />Câu trước</button>
      <button className={secondary} disabled={guarded || attempt.index + 1 === maxIndex} onClick={() => void act({ type: 'move', index: attempt.index + 1 })}>Câu tiếp<ArrowRight size={16} aria-hidden="true" /></button>
    </div>
    <section className={`sheet ${card} mt-4 p-4`} aria-label="Phiếu trả lời">
      <h2 className="mb-3 font-semibold">Phiếu trả lời</h2>
      <div className="flex flex-wrap gap-2">{attempt.questions.slice(minIndex, maxIndex).map((item, offset) => {
        const i = offset + minIndex;
        return <button key={item.id}
        className={`min-h-11 min-w-11 rounded-lg border border-line p-2 text-sm font-semibold ${attempt.index === i ? 'bg-brand-solid text-white' : isAnswered(attempt, item.id) ? 'bg-tint text-brand' : ''}`}
        aria-current={attempt.index === i ? 'step' : undefined}
        aria-label={`Câu ${i + 1}, ${isAnswered(attempt, item.id) ? 'đã trả lời' : 'bỏ trống'}${attempt.flags.includes(item.id) ? ', đánh dấu' : ''}`}
        disabled={guarded} onClick={() => void act({ type: 'move', index: i })}>{i + 1}{attempt.flags.includes(item.id) ? ' ⚑' : ''}</button>;
      })}</div>
      <button className="mt-3 min-h-11 text-sm font-semibold text-bad hover:underline" disabled={busy} onClick={() => setDialog('abandon')}>Hủy phiên</button>
    </section>
    {dialog && <Confirm title={dialog === 'submit' ? 'Nộp bài' : 'Hủy phiên học'}
      confirm={dialog === 'submit' ? 'Xác nhận nộp' : 'Xác nhận hủy'} onClose={() => setDialog(undefined)} onConfirm={() => {
        setDialog(undefined);
        if (dialog === 'submit') void submit();
        else void act({ type: 'abandon' });
      }}>{dialog === 'submit' ? `Còn ${unanswered} câu chưa trả lời.` : 'Phiên sẽ kết thúc và không được tính là một bài đã nộp.'}</Confirm>}
  </>;
}

export function Session() {
  const { sessionId } = useRouteParams();
  const attempt = useLiveQuery(() => db.attempts.get(sessionId ?? '').then(a => a ?? null), [sessionId]);
  useLoading(attempt === undefined);
  if (attempt === undefined) return null;
  if (!attempt || (!authoring && attempt.draft) || attempt.status === 'abandoned') return <Empty title="Không tìm thấy phiên đang hoạt động"><Link className={secondary} to="/practice">Về luyện tập</Link></Empty>;
  if (attempt.status === 'interrupted') return <Empty title="Phiên thi bị gián đoạn"><Link className={secondary} to="/mocks">Về thư viện đề</Link></Empty>;
  if (attempt.status === 'completed') return <Empty title="Phiên đã nộp"><Link className={primary} to={`/results/?id=${attempt.id}`}>Mở kết quả</Link></Empty>;
  return <Player key={attempt.id} attempt={attempt} />;
}

function ResultMedal({ attempt, correct }: { attempt: Attempt; correct: number }) {
  const record = useLiveQuery(async () => {
    if (!attempt.submittedAt || attempt.draft || attempt.integrityWarning || !correct) return false;
    const signature = (a: Attempt) => a.questions.map(q => q.skill).sort().join('|');
    const skills = signature(attempt);
    let best = -1;
    await db.attempts.where('submittedAt').below(attempt.submittedAt).each(other => {
      if (other.status !== 'completed' || other.draft || other.integrityWarning || other.version !== attempt.version ||
          other.mode !== attempt.mode || other.exam?.id !== attempt.exam?.id ||
          other.questions.length !== attempt.questions.length || signature(other) !== skills) return;
      best = Math.max(best, Object.values(other.results).filter(r => r.correct).length);
    });
    return best >= 0 && correct > best;
  }, [attempt.id, correct]);
  return <div className="mb-3"><ScoreMedal correct={correct} total={attempt.questions.length} record={record} /></div>;
}

export function Results() {
  const { attemptId } = useRouteParams();
  const [search] = useSearchParams();
  const attempt = useLiveQuery(() => db.attempts.get(attemptId ?? '').then(a => a ?? null), [attemptId]);
  const [filter, setFilter] = useState('all');
  useLoading(attempt === undefined);
  if (attempt === undefined) return null;
  if (!attempt || attempt.status !== 'completed' || (!authoring && attempt.draft)) return <Empty title="Chưa có kết quả cho phiên này"><Link className={secondary} to="/progress">Mở lịch sử</Link></Empty>;
  const all = Object.values(attempt.results);
  const correct = all.filter(r => r.correct).length;
  const unanswered = all.filter(r => !hasResponse(r)).length;
  const structureScore = all.some(r => r.score !== undefined)
    ? all.reduce((sum, result) => sum + (result.score ?? Number(result.correct)), 0) : undefined;
  return <>
    <PageHeader title="Kết quả buổi học" description={attempt.draft ? 'Kết quả bản nháp chỉ dùng trong biên tập.' : 'Điểm thô của phiên.'} />
    {attempt.integrityWarning && <p role="status" className="mb-3 font-semibold text-warn">Phát hiện thay đổi đồng hồ trong phiên.</p>}
    <ResultMedal attempt={attempt} correct={correct} />
    <div className={`${card} mb-5 grid gap-3 p-5 sm:grid-cols-3`}>
      <p><strong className="block text-2xl">{correct}/{all.length}</strong> Đúng</p>
      <p><strong className="block text-2xl">{all.length - correct - unanswered}</strong> Sai</p>
      <p><strong className="block text-2xl">{unanswered}</strong> Bỏ trống</p>
    </div>
    {structureScore !== undefined && <p className="mb-5 text-sm text-muted">Điểm cấu trúc theo từng cụm {structureScore.toLocaleString('vi-VN')}/{all.length}</p>}
    {attempt.exam && <section className={`${card} mb-5 space-y-2 p-5`}>
      <h2 className="font-bold">Điểm thô theo phần và Part</h2>
      <p>Listening {attempt.questions.slice(0, 100).filter(q => attempt.results[q.id].correct).length}/100</p>
      <p>Reading {attempt.questions.slice(100).filter(q => attempt.results[q.id].correct).length}/100</p>
      <ul className="flex flex-wrap gap-4">{[1, 2, 3, 4, 5, 6, 7].map(part => {
        const items = attempt.questions.filter(q => q.part === part);
        return <li key={part}>Part {part} · {items.filter(q => attempt.results[q.id].correct).length}/{items.length}</li>;
      })}</ul>
    </section>}
    <label className="mb-4 block max-w-xs text-sm font-semibold">Hiện lời giải
      <select className={`${inputStyle} mt-1`} value={filter} onChange={e => setFilter(e.target.value)}>
        <option value="all">Tất cả các câu</option><option value="wrong">Câu chưa đúng</option><option value="flagged">Câu đã đánh dấu</option>
      </select>
    </label>
    <div className="space-y-3">{attempt.questions.map((q, i) => {
      const grade = attempt.results[q.id];
      if (!grade || (filter === 'wrong' && grade.correct) || (filter === 'flagged' && !attempt.flags.includes(q.id))) return null;
      const stimulus = q.stimulusId ? attempt.stimuli[q.stimulusId] : undefined;
      return <details key={q.id} className={`${card} p-4`} open={search.get('question') === q.id}>
        <summary className="min-h-11 py-2 font-semibold"><span className="text-muted">Câu {i + 1} · </span><span lang="en">{q.stem}</span></summary>
        <div className="grid gap-3">
          <Passage stimulus={stimulus} answer={grade.answer} />
          <QuestionVisual stimulus={stimulus} />
          <Explanation q={q} grade={grade} />
        </div>
      </details>;
    })}</div>
  </>;
}
