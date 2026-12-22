import { useLoading } from './common/loading';
import { useState } from 'react';
import type { FormEvent } from 'react';
import { Link, useNavigate, useSearchParams } from './common/navigation';
import { useLiveQuery } from 'dexie-react-hooks';
import { authoring, chapterScope, loadQuestions } from './content';
import type { Catalog, Node, Question, Skill, Stimulus } from './content';
import { createAttempt, seenFamilies, submittedIds, isTest } from './storage';
import type { Mode } from './storage';
import { StructureStudy } from './structure-study';
import { challenge, questionType, types } from './study-filters';
import { card, Empty, ErrorNotice, inputStyle, PageHeader, primary, secondary, TextLink, useResource } from './common/ui';
import { modeLabels } from './common/mode-labels';

type Area = 'practice' | 'tests' | 'structure' | 'reading' | 'listening';
const titles: Record<Area, string> = {
  practice: 'Luyện tập', tests: 'Kiểm tra', structure: 'Phân tích cấu trúc',
  reading: 'Listening & Reading · Luyện đọc', listening: 'Listening & Reading · Luyện nghe',
};
const skillLabels: Record<string, string> = {
  grammar: 'Ngữ pháp', structure: 'Cấu trúc câu', vocabulary: 'Từ vựng', listening: 'Luyện nghe', reading: 'Luyện đọc',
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
    const used = historyFilter === 'fresh' ? await seenFamilies(authoring)
      : await submittedIds(catalog.version, selected.map(skill => skill.id));
    return { filter: historyFilter, used };
  }, [historyFilter, catalog.version, selected.map(skill => skill.id).join(',')]);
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
