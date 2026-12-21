import { useLoading } from './common/loading';
import { useMemo, useState } from 'react';
import { Link, useSearchParams } from './common/navigation';
import { Layers, LayoutGrid } from 'lucide-react';
import { AudioIcon, Flashcards } from './flashcards';
import { useReward } from './common/motion';
import { useLiveQuery } from 'dexie-react-hooks';
import { VocabularyMeter } from './common/progress-meters';
import { card, Empty, ErrorNotice, inputStyle, PageHeader, primary, secondary, TextLink, useResource } from './common/ui';
import { fold, loadVocab, vocabularyTitle, type Catalog, type Node } from './content';
import { db, isMastered, recordLexeme } from './storage';
import { vocabularyTerm } from './vocabulary-quiz';
import { useVocabularyTts, type VoiceMode } from './vocabulary-tts';

export default function Vocabulary({ catalog, nodes }: { catalog: Catalog; nodes: Node[] }) {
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
    resetList();
  }
  const scope = all ? 'all' : id;
  const list = useResource(`${catalog.version}/${scope}`, async () =>
    all ? (await Promise.all(chapters.map(n => loadVocab(catalog.version, n.id)))).flat()
      : id ? loadVocab(catalog.version, id) : []);
  const states = useLiveQuery(() => db.lexemes.toArray().catch(() => []));
  useLoading(states === undefined);
  const reviewById = useMemo(() => new Map(states?.map(state => [state.id, state])), [states]);
  const mastered = useMemo(() => states?.filter(isMastered).length ?? 0, [states]);
  const knownInScope = useMemo(() => list.value?.filter(word => isMastered(reviewById.get(word.id))).length ?? 0,
    [list.value, reviewById]);
  const now = Date.now();
  const [query, setQuery] = useState('');
  const [limit, setLimit] = useState(24);
  const [error, setError] = useState<unknown>();
  const needle = fold(query);
  const [flipMode, setFlipMode] = useState(false);
  const [index, setIndex] = useState(0);
  const { announce, notice } = useReward();
  const labels = useMemo(() => [...new Set(list.value?.flatMap(s => s.partOfSpeech?.split(' / ') ?? []))]
    .sort((a, b) => a.localeCompare(b, 'vi')), [list.value]);
  const searchText = useMemo(() => list.value?.map(s =>
    fold(`${s.term} ${s.meaningVi} ${s.example} ${s.spokenText ?? ''}`)) ?? [], [list.value]);
  const found = (list.value ?? []).filter((s, index) => {
    const review = reviewById.get(s.id);
    if (pos && !s.partOfSpeech?.split(' / ').includes(pos)) return false;
    if (mastery === 'new' && review) return false;
    if (mastery === 'mastered' && !isMastered(review)) return false;
    if (mastery === 'unmastered' && isMastered(review)) return false;
    if (mastery === 'due' && (!review || review.dueAt > now)) return false;
    if (mastery === 'learning' && (!review || review.step >= 3)) return false;
    if (mastery === 'familiar' && (!review || review.step < 3)) return false;
    return !needle || searchText[index].includes(needle);
  });
  const position = Math.max(0, Math.min(index, found.length - 1));
  const current = flipMode ? found[position] : undefined;
  const tts = useVocabularyTts(JSON.stringify([scope, query, pos, mastery, current?.id]));
  function resetList() {
    setLimit(24);
    setIndex(0);
  }
  async function remember(wordId: string, known: boolean) {
    const gained = known && !isMastered(reviewById.get(wordId));
    try {
      await recordLexeme(wordId, known);
      if (gained) {
        if (knownInScope + 1 === list.value?.length) announce(all ? 'Bạn đã thuộc toàn bộ kho từ!' : 'Bạn đã thuộc tất cả từ trong chủ đề!', true);
        else announce('+1 từ đã thuộc');
      } else if (!known) announce('Đã chuyển sang cần ôn');
    } catch (cause) { setError(cause); }
  }
  const showRelated = (text: string) => {
    setAll(true); setQuery(text); setPos(''); setMastery('');
    document.getElementById('vocabulary-search')?.focus();
  };
  return <>
    {notice}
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
            setParams({ node: e.target.value }); resetList(); setPos(''); setQuery('');
          }}>
            {chapters.map((n, i) => <option key={n.id} value={n.id}>{vocabularyTitle(n, i)}</option>)}
          </select></label>
        <label className="min-w-0 text-sm font-semibold xl:col-span-2">{all ? 'Tìm từ hoặc nghĩa trong toàn kho' : 'Tìm từ hoặc nghĩa trong chủ đề'}
          <input id="vocabulary-search" type="search" placeholder="applicant, ứng viên…" className={`${inputStyle} mt-1`} value={query} onChange={e => { setQuery(e.target.value); resetList(); }} />
        </label>
        <label className="min-w-0 text-sm font-semibold">Từ loại và nhóm
          <select className={`${inputStyle} mt-1`} value={pos} onChange={e => { setPos(e.target.value); resetList(); }}>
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
          onChange={e => { setAll(e.target.checked); setPos(''); resetList(); }} /> Tìm trong toàn kho</label>
        <p className="text-xs leading-relaxed text-muted md:col-span-2">IPA Mỹ tham khảo, tạo tự động. Với tiền tố và hậu tố, bấm loa để nghe từ minh họa.</p>
      </div>
      {list.value && <div className={`${card} mb-4 grid gap-3 p-4 sm:grid-cols-[auto_1fr] sm:items-center sm:gap-6`}>
        <h2 className="font-bold">{all ? 'Tiến độ toàn kho' : 'Tiến độ chủ đề này'}</h2>
        <VocabularyMeter total={list.value.length} known={knownInScope} />
      </div>}
      <div className="mb-4 flex flex-wrap gap-2">
        <button className={flipMode ? primary : secondary} aria-pressed={flipMode} onClick={() => setFlipMode(!flipMode)}>
          {flipMode ? <><LayoutGrid size={18} />Về danh sách</> : <><Layers size={18} />Lật thẻ</>}
        </button>
        {exercise && !all && <>
          {Boolean(exercise.studyPractice) && <Link className={secondary} to={`/practice?skill=${exercise.id}&node=${id}&size=all`}>
            Luyện {exercise.studyPractice} câu
          </Link>}
          {Boolean(exercise.studyCheck) && <Link className={secondary} to={`/tests?skill=${exercise.id}&node=${id}&size=all`}>
            Kiểm tra {exercise.studyCheck} câu
          </Link>}
        </>}
      </div>
      {error ? <ErrorNotice error={error} /> : null}
      {list.error ? <ErrorNotice error={list.error} retry={list.retry} /> : !list.value ? null
        : !found.length ? <Empty title="Không có thẻ phù hợp" /> : <>
          <p className="mb-3 text-sm text-muted" aria-live="polite">{found.length} mục trong bộ lọc</p>
          {tts.notice && <p className="mb-3 text-sm text-warn" role="status">{tts.notice}</p>}
          {current ? <Flashcards words={found} position={position} navigate={setIndex} tts={tts}
            known={isMastered(reviewById.get(current.id))} remember={value => void remember(current.id, value)} />
            : <div className="grid items-start gap-3 md:grid-cols-2 xl:grid-cols-3">{found.slice(0, limit).map(s => {
            const review = reviewById.get(s.id);
            const playing = tts.playing === s.id;
            const spoken = s.spokenText ?? s.term;
            const term = vocabularyTerm(s);
            const known = isMastered(review);
            return <article key={s.id} className={`${card} relative min-w-0 p-4 [overflow-wrap:anywhere] ${playing ? 'border-brand ring-1 ring-brand' : ''}`}>
              <button type="button" aria-label={`${playing ? 'Dừng đọc' : 'Nghe'} ${spoken}`} aria-pressed={playing}
                title={playing ? 'Dừng đọc' : 'Nghe phát âm'} onClick={() => tts.toggle({ id: s.id, text: spoken, audio: s.audio })}
                className={`absolute top-3 right-3 grid size-11 place-items-center rounded-full ${playing ? 'bg-brand-solid text-white' : 'bg-tint text-brand hover:ring-1'}`}>
                <AudioIcon playing={playing} />
              </button>
              {s.partOfSpeech && <div className="mb-3 mr-12 text-xs font-semibold text-good">{s.partOfSpeech}</div>}
              <details className="unfold">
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
                <button className={secondary} onClick={() => void remember(s.id, false)}>Cần ôn</button>
                <button className={primary} onClick={() => void remember(s.id, true)}>Đã nhớ</button>
              </div>
              </details>
              {s.ipa && <div className="mt-2 text-sm text-muted" lang="en-US">
                {spoken !== term && <span className="mr-2 font-medium text-ink">{spoken}</span>}{s.ipa}
              </div>}
              <div className="mt-3 flex flex-wrap items-center justify-between gap-x-2 border-t border-line pt-1">
                <label className="flex min-h-11 cursor-pointer items-center gap-2 text-sm font-semibold has-checked:text-good">
                  <input type="checkbox" aria-label={`Đã thuộc ${term}`} checked={known} className="marked size-4 accent-brand-solid"
                    onChange={e => void remember(s.id, e.target.checked)} />
                  Đã thuộc
                </label>
                {review && <span className="text-xs text-muted">Ôn tiếp {new Date(review.dueAt).toLocaleDateString('vi-VN')}</span>}
              </div>
            </article>;
          })}</div>}
          {!flipMode && found.length > limit && <button className={`${secondary} mt-4`} onClick={() => setLimit(n => n + 24)}>Hiện thêm</button>}
        </>}
    </>}
  </>;
}
