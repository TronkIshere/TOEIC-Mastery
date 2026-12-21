import { reviewCandidates, reviewCode } from './common/review';
import { lazy, Suspense, useState } from 'react';
import { Link, useNavigate, useSearchParams } from './common/navigation';
import { useLiveQuery } from 'dexie-react-hooks';
import { authoring, catalogTotals, loadQuestions, loadAnswers, studyVersion } from './content';
import type { Catalog } from './content';
import { ArrowRight, Flame, RotateCcw, Target } from 'lucide-react';
import { CountUp, ReplayChart } from './common/motion';
import { ActivityChart } from './common/activity-chart';
import { activityWindow, dailyGoal, loadLearningHistory } from './learning-stats';
import { clearProgress, createAttempt, db, exposedFamilies, exportBackup, mergeBackup, parseBackup } from './storage';
import type { Backup, Review as ReviewRow, Settings } from './storage';
import { card, Confirm, Empty, ErrorNotice, inputStyle, PageHeader, primary, secondary } from './common/ui';

const Explanation = lazy(() => import('./practice').then(m => ({ default: m.Explanation })));

function practiceUrl(skill: string) {
  return `/${skill.startsWith('structure-') ? 'structure' : 'practice'}?skill=${encodeURIComponent(skill)}`;
}

function ReviewItem({ row }: { row: ReviewRow }) {
  const navigate = useNavigate();
  const [canRepeat, setCanRepeat] = useState(false);
  const [starting, setStarting] = useState(false);
  const [notes, setNotes] = useState(row.notes);
  const [status, setStatus] = useState('');
  const [error, setError] = useState<unknown>();
  const [reviewing, setReviewing] = useState(false);
  const snapshot = useLiveQuery(async () => {
    if (!reviewing) return;
    const attempt = await db.attempts.get(row.attemptId);
    const question = attempt?.questions.find(q => q.id === row.questionId);
    const grade = attempt?.results[row.questionId];
    return question && grade ? { question, grade } : null;
  }, [reviewing, row.attemptId, row.questionId]);
  async function startVariant(repeat = false) {
    setStarting(true);
    setError(undefined);
    setStatus('');
    setCanRepeat(false);
    try {
      const original = await db.attempts.get(row.attemptId);
      const source = original?.questions.find(q => q.id === row.questionId);
      if (!original || !source || row.skill !== source.skill || row.draft !== original.draft) {
        throw new Error('Không tìm thấy câu gốc của mục ôn này.');
      }
      const code = reviewCode(source.id, original.results[source.id]?.answer.errorCode ?? row.errorCode);
      const packs = [source.skill];
      if (original.version === studyVersion && /^part-[2-7]$/.test(source.skill)) {
        packs.push(`review-${source.skill}`);
      }
      const [history, ...banks] = await Promise.all([
        db.attempts.toArray(),
        ...packs.map(async skill => {
          const [pack, answers] = await Promise.all([
            loadQuestions(original.version, skill), loadAnswers(original.version, skill),
          ]);
          return { pack, candidates: reviewCandidates(source, code, pack.questions, answers) };
        }),
      ] as const);
      const seen = exposedFamilies(history, row.draft);
      const candidates = banks.flatMap(({ pack, candidates }) => candidates.map(question => ({
        question, stimulus: question.stimulusId ? pack.stimuli[question.stimulusId] : undefined,
      }))).filter(({ question, stimulus }) => !question.stimulusId || stimulus);
      const next = candidates.find(({ question }) => !seen.has(question.family))
        ?? (repeat ? candidates[0] : undefined);
      if (!next) {
        setCanRepeat(candidates.length > 0);
        setStatus(candidates.length ? 'Bạn đã dùng hết nhóm câu mới cùng dạng. Có thể ôn lại câu cùng dạng đã gặp.'
          : 'Chưa có câu luyện khác cùng dạng. Bạn có thể xem lại lời giải câu gốc.');
        return;
      }
      const { question, stimulus } = next;
      const attempt = await createAttempt({ version: original.version, draft: row.draft, mode: 'review',
        reviewId: row.id, questions: [question], minutes: 0, stimuli: stimulus ? { [stimulus.id]: stimulus } : {} });
      navigate(`/session/?id=${attempt.id}`);
    } catch (cause) { setError(cause); }
    finally { setStarting(false); }
  }
  async function update() {
    try {
      setError(undefined);
      setStatus('Đang lưu…');
      const changed = await db.reviews.update(row.id, { notes, updatedAt: Date.now() });
      if (!changed) throw new Error('Mục này đã được chuyển hoặc xóa.');
      setStatus('Đã lưu ghi chú.');
    } catch (cause) { setError(cause); setStatus(''); }
  }
  return <article className={`${card} space-y-2 p-4`}>
    <h2 className="font-bold">{reviewCode(row.questionId, row.errorCode) ?? row.skill}</h2>
    <p className="text-sm text-muted">{row.wrongCount} lần sai · Ôn từ {new Date(row.dueAt).toLocaleDateString('vi-VN')}{row.draft ? ' · Nháp' : ''}</p>
    <div className="flex flex-wrap gap-2">
      <button className={primary} disabled={starting} onClick={() => void startVariant()}>{starting ? 'Đang chọn câu…' : 'Ôn bằng câu mới'}</button>
      {canRepeat && <button className={secondary} disabled={starting} onClick={() => void startVariant(true)}>Ôn lại câu cùng dạng</button>}
      <button className={secondary} aria-expanded={reviewing} onClick={() => setReviewing(v => !v)}>{reviewing ? 'Ẩn lời giải' : 'Xem lời giải'}</button>
      <Link className={secondary} to={practiceUrl(row.skill)}>Luyện cùng chủ đề</Link>
    </div>
    {reviewing && (snapshot === null ? <p className="text-sm text-muted">Không tìm thấy bản ghi lời giải.</p>
      : snapshot ? <Suspense fallback={<p role="status">Đang mở lời giải…</p>}>
        <Explanation q={snapshot.question} grade={snapshot.grade} />
      </Suspense> : <p role="status">Đang mở lời giải…</p>)}
    <label className="block text-sm font-semibold">Ghi chú
      <textarea className={`${inputStyle} mt-1 resize-y`} rows={2} maxLength={4000} value={notes} onChange={e => { setNotes(e.target.value); setStatus(''); }} />
    </label>
    <button className={secondary} disabled={notes === row.notes} onClick={() => void update()}>Lưu ghi chú</button>
    {status && <p role="status" className="text-sm text-muted">{status}</p>}
    {error ? <ErrorNotice error={error} /> : null}
  </article>;
}

export function Review() {
  const [params] = useSearchParams();
  const [due, setDue] = useState(false);
  const [repeated, setRepeated] = useState(false);
  const rows = useLiveQuery(() => db.reviews.orderBy('dueAt').toArray());
  const skill = params.get('skill');
  const entries = rows?.filter(r => (authoring || !r.draft) && (!due || r.dueAt <= Date.now())
    && (!repeated || r.wrongCount >= 2) && (!skill || r.skill === skill));
  const dueAt = rows?.filter(r => (authoring || !r.draft) && r.dueAt <= Date.now()).length;
  return <>
    <PageHeader title="Sổ lỗi" description={dueAt === undefined ? undefined : `${dueAt} mục đến hạn ôn.`} />
    <div className={`${card} mb-4 flex flex-wrap gap-4 px-4 py-2`}>
      <label className="flex min-h-11 items-center gap-2 text-sm"><input type="checkbox" checked={due} onChange={e => setDue(e.target.checked)} /> Đến hạn</label>
      <label className="flex min-h-11 items-center gap-2 text-sm"><input type="checkbox" checked={repeated} onChange={e => setRepeated(e.target.checked)} /> Sai từ 2 lần</label>
      {skill && <Link className="inline-flex min-h-11 items-center text-sm text-brand hover:underline" to="/review">Xóa bộ lọc chủ đề</Link>}
    </div>
    {entries === undefined ? <p role="status">Đang tải sổ lỗi…</p> : !entries.length
      ? <Empty title="Không có lỗi phù hợp"><Link to="/practice" className={primary}>Mở luyện tập</Link></Empty>
      : <div className="grid gap-3 lg:grid-cols-2">{entries.map(row => <ReviewItem key={row.id} row={row} />)}</div>}
  </>;
}

function LearningCharts({ daily }: { daily: Awaited<ReturnType<typeof loadLearningHistory>>['daily'] }) {
  const [period, setPeriod] = useState(7);
  const { days, streak } = activityWindow(daily, Date.now(), period);
  const today = days[days.length - 1].total;
  const total = days.reduce((sum, day) => sum + day.total, 0);
  const correct = days.reduce((sum, day) => sum + day.correct, 0);
  const percent = total ? 100 * correct / total : 0;
  const activeDays = days.filter(day => day.total > 0).length;
  return <div className="mb-5">
    <div className="grid gap-4 lg:grid-cols-[minmax(19rem,2fr)_3fr]">
      <section aria-labelledby="accuracy" className="flex flex-col justify-between gap-4 rounded-xl bg-linear-to-br from-[#102c52] to-[#164b63] p-5 text-white">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 id="accuracy" className="text-lg font-bold">{period} ngày qua</h2>
          <span className="flex items-center gap-1 rounded-full bg-white/10 px-3 py-1 text-sm font-semibold">
            <Flame size={17} className="text-orange-300" aria-hidden="true" />{streak ? `${streak} ngày liên tiếp` : 'Bắt đầu chuỗi học'}
          </span>
        </div>
        <div className="flex flex-wrap items-center justify-evenly gap-4">
          <ReplayChart label="Tỷ lệ đúng" key={period} className="grid rounded-full size-32 place-content-center text-center sm:size-36">
            <svg viewBox="0 0 100 100" aria-hidden="true" className="absolute inset-0 size-full -rotate-90" fill="none" strokeWidth="9">
              <circle className="draw" cx="50" cy="50" r="44" pathLength={100} strokeDasharray="100 100" stroke="#ffffff26" />
              {correct > 0 && <circle className="draw" cx="50" cy="50" r="44" pathLength={100}
                strokeDasharray={`${percent} 100`} stroke="#5eead4" />}
              {total > correct && <circle className="draw" cx="50" cy="50" r="44" pathLength={100}
                strokeDasharray={`${100 - percent} 100`} strokeDashoffset={-percent} stroke="#fdba74" />}
            </svg>
            <strong className="ring-value text-3xl tabular-nums">{total ? <><CountUp value={Math.round(percent)} />%</> : '—'}</strong>
            <span className="text-xs text-blue-100">Tỷ lệ đúng</span>
          </ReplayChart>
          <dl className="space-y-2 text-sm tabular-nums">
            {[
              ['Đúng', correct, 'bg-teal-300'], ['Sai', total - correct, 'bg-orange-300'],
              ['Ngày học', `${activeDays}/${period}`, 'bg-blue-300'],
            ].map(([label, value, color]) => <div key={label} className="flex items-center justify-between gap-3">
              <dt className="flex items-center gap-2"><span className={`size-2 rounded-full ${color}`} />{label}</dt>
              <dd className="font-bold">{value}</dd>
            </div>)}
          </dl>
        </div>
        <div className="border-t border-white/20 pt-4">
          <ReplayChart label="Mục tiêu hôm nay">
            <div className="flex items-center justify-between gap-2 text-sm font-semibold">
              <span className="flex items-center gap-2"><Target size={17} aria-hidden="true" />Mục tiêu hôm nay</span>
              <span><CountUp value={today} />/{dailyGoal} câu</span>
            </div>
            <div className="bar-track my-2 h-2 overflow-hidden rounded-full bg-white/20">
              <div className="bar-fill h-full rounded-full bg-teal-300" style={{ width: `${Math.min(100, 100 * today / dailyGoal)}%` }} />
            </div>
          </ReplayChart>
          <Link className="flex min-h-10 items-center justify-between gap-2 text-sm font-semibold text-teal-200 hover:underline"
            to={today >= dailyGoal ? '/review' : '/practice'}>
            {today >= dailyGoal ? 'Đạt mục tiêu! Mở Sổ lỗi' : today ? `Còn ${dailyGoal - today} câu nữa. Luyện tiếp` : 'Bắt đầu luyện tập'}
            <ArrowRight size={17} aria-hidden="true" />
          </Link>
        </div>
      </section>
      <ActivityChart days={days} onPeriodChange={setPeriod} showTrend />
    </div>
    <p className="mt-2 text-sm text-muted">Biểu đồ tính lần chấm đầu của mỗi câu trong từng phiên chuyên đề, bỏ qua câu trống và đề thi thử. Chọn một ngày để xem chi tiết.</p>
  </div>;
}

export function Progress({ catalog }: { catalog: Catalog }) {
  const study = catalog.status === 'study';
  const history = useLiveQuery(() => loadLearningHistory(study ? 'study' : 'published'), [study]);
  const lessons = useLiveQuery(() => db.lessons.toArray());
  const finished = history?.attempts.filter(a => a.status === 'completed' && (authoring || !a.draft)) ?? [];
  const first = history?.first;
  const accuracy = first && first.total >= 20 ? `${Math.round(100 * first.correct / first.total)}%` : 'Chưa đủ mẫu';
  const skillTitles = new Map(catalog.skills.map(skill => [skill.id, skill.title]));
  return <>
    <PageHeader title="Thống kê học tập" description="Tiến độ dựa trên các phiên được lưu trên thiết bị này." />
    {history && <LearningCharts daily={history.daily} />}
    <div className="mb-5 grid gap-3 sm:grid-cols-3">
      {[
        ['Bài đã đánh dấu học xong', lessons ? String(lessons.filter(l => l.completed).length) : '…'],
        ['Độ chính xác lần đầu', accuracy], ['Phiên đã nộp', String(finished.length)],
      ].map(([label, value]) => <div className={`${card} p-4`} key={label}>
        <p className="text-sm text-muted">{label}</p><p className="mt-2 text-xl font-bold">{value}</p></div>)}
    </div>
    {history && history.skills.length > 0 && <div className={`${card} mb-5 overflow-x-auto`} tabIndex={0}>
      <table className="w-full border-collapse text-left text-sm">
        <caption className="px-4 pt-4 pb-2 text-left text-lg font-bold">
          {study ? 'Kết quả tự học theo kỹ năng' : 'Mức độ nắm vững theo kỹ năng'}
        </caption>
        <thead className="bg-tint"><tr>{['Kỹ năng', 'Đúng lần đầu', 'Đúng trên câu độc lập', 'Nhóm câu đã làm', 'Đánh giá']
          .map(label => <th key={label} scope="col" className="p-3">{label}</th>)}</tr></thead>
        <tbody className="divide-y divide-line">{history.skills.map(skill => <tr key={skill.id}>
          <th scope="row" className="p-3 font-medium">
            <Link className="text-brand underline underline-offset-4" to={practiceUrl(skill.id)}>
              {skillTitles.get(skill.id) ?? skill.id}
            </Link>
          </th>
          <td className="min-w-36 p-3">
            {skill.first.total ? <ReplayChart label={`Đúng lần đầu · ${skillTitles.get(skill.id) ?? skill.id}`}>
              <div className="flex justify-between gap-2 tabular-nums">
                <span><CountUp value={skill.first.correct} />/{skill.first.total}</span>
                <strong><CountUp value={Math.round(100 * skill.first.correct / skill.first.total)} />%</strong>
              </div>
              <div className="bar-track mt-1 h-2 overflow-hidden rounded-full bg-line">
                <div className="bar-fill h-full rounded-full bg-brand" style={{ width: `${100 * skill.first.correct / skill.first.total}%` }} />
              </div>
            </ReplayChart> : 'Chưa có mẫu'}
          </td>
          <td className="p-3">{skill.unseen.total ? `${skill.unseen.correct}/${skill.unseen.total}` : 'Chưa có mẫu'}</td>
          <td className="p-3">{skill.families}</td>
          <td className="p-3">{skill.status}</td>
        </tr>)}</tbody>
      </table>
    </div>}
    {history === undefined ? <p role="status">Đang mở lịch sử…</p> : !finished.length
      ? <Empty title="Chưa có bài đã nộp" />
      : <div className={`${card} overflow-x-auto`} tabIndex={0}>
        <table className="w-full border-collapse text-left text-sm">
          <caption className="px-4 pt-4 pb-2 text-left text-lg font-bold">Lịch sử buổi học</caption>
          <thead className="bg-tint"><tr>{['Ngày nộp', 'Đúng', 'Nội dung', 'Lời giải'].map(t => <th scope="col" className="p-3" key={t}>{t}</th>)}</tr></thead>
          <tbody className="divide-y divide-line">{finished.map(a =>
            <tr key={a.id}>
              <td className="p-3">{new Date(a.submittedAt ?? a.updatedAt).toLocaleString('vi-VN')}</td>
              <td className="p-3">{Object.values(a.results).filter(g => g.correct).length}/{a.questions.length}</td>
              <td className="p-3">{a.draft ? 'Nháp' : a.questions[0]?.status === 'study' ? 'Tự học' : 'Đã phát hành'}</td>
              <td className="p-3"><Link className="font-medium text-brand underline" to={`/results/?id=${a.id}`}>Mở kết quả</Link></td>
            </tr>)}</tbody>
        </table>
      </div>}
  </>;
}

export function Sources({ catalog }: { catalog: Catalog }) {
  const totals = catalogTotals(catalog);
  const resources = [
    ['IIBC · Định dạng Listening & Reading', 'https://www.iibc-global.org/english/toeic/test/lr/about/format.html'],
    ['ETS · Tài nguyên luyện thi', 'https://www.ets.org/toeic/test-takers/prepare.html'],
    ['Cambridge · Quá khứ đơn và hiện tại hoàn thành', 'https://dictionary.cambridge.org/grammar/british-grammar/past-simple-or-present-perfect'],
    ['British Council · Mẫu mệnh đề và động từ', 'https://learnenglish.britishcouncil.org/free-resources/grammar/english-grammar-reference/clause-structure-verb-patterns'],
  ];
  return <>
    <PageHeader title="Nguồn và tình trạng nội dung" description="English 900 Study Lab là dự án học tập độc lập, không liên kết với ETS." />
    <section className={`${card} mb-4 space-y-3 p-5`}>
      <h2 className="text-xl font-bold">Giáo trình gốc</h2>
      <p>Tài liệu Word cung cấp mã chương, lý thuyết và ví dụ. Các ghi chú biên tập được lưu riêng để đối chiếu với bản gốc.</p>
      {(catalog.skills.length > 0 || catalog.mocks.length > 0) && <p className="text-sm text-muted">
        {catalog.status === 'study' ? 'Bản tự học' : catalog.status === 'draft' ? 'Bản biên tập' : 'Bản đã duyệt'} · {catalog.version}
        {' · '}{totals.questions.toLocaleString('vi-VN')} câu luyện và kiểm tra · {totals.mocks} đề có thể làm bài
      </p>}
    </section>
    <section className={`${card} mb-4 space-y-3 p-5`}>
      <h2 className="text-xl font-bold">Cách tự học với bài mẫu</h2>
      <ol className="list-decimal space-y-2 pl-6">
        <li>Làm một cụm câu mẫu trước khi xem đáp án và ghi lại thời gian làm.</li>
        <li>Với câu nghe sai, ghi từ hoặc âm đã nghe nhầm. Với câu đọc sai, tìm câu trong bài làm bằng chứng rồi so lại với lựa chọn.</li>
        <li>Ở buổi sau, thử lại dạng câu bị sai bằng một cụm mới để kiểm tra xem lỗi còn lặp lại không.</li>
      </ol>
    </section>
    <section className={`${card} p-5`}><h2 className="text-xl font-bold">Tài liệu đối chiếu</h2>
      <ul className="mt-4 space-y-2">{resources.map(([title, href]) =>
        <li key={href}><a className="inline-flex min-h-11 items-center font-medium text-brand underline" href={href}>{title}</a></li>)}</ul>
    </section>
  </>;
}

const chartSpeedLabels = { slow: 'Chậm', normal: 'Bình thường', fast: 'Nhanh' } as const;

export function Preferences() {
  const settings = useLiveQuery(() => db.settings.get('settings'));
  const chartSpeed = settings?.chartSpeed ?? 'normal';
  const [backup, setBackup] = useState<Backup>();
  const [reset, setReset] = useState(false);
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState('');
  const [error, setError] = useState<unknown>();
  const [storage, setStorage] = useState('');

  async function run(action: () => Promise<void>) {
    setBusy(true);
    setError(undefined);
    setStatus('');
    try { await action(); } catch (cause) { setError(cause); } finally { setBusy(false); }
  }
  function save(change: Partial<Settings>) {
    void run(async () => {
      await db.transaction('rw', db.settings, async () => {
        const previous = await db.settings.get('settings');
        await db.settings.put({ id: 'settings', theme: 'light', font: 'normal', reading: 'sans',
          ...previous, ...change, updatedAt: Date.now() });
      });
      setStatus('Đã lưu cài đặt.');
    });
  }
  return <>
    <PageHeader title="Cài đặt" description="Tùy chỉnh cách đọc và quản lý dữ liệu học trên thiết bị." />
    <div className="max-w-3xl space-y-4">
      {error ? <ErrorNotice error={error} /> : null}
      {status && <p role="status" className="text-good">{status}</p>}
      <section className={`${card} grid gap-3 p-5 sm:grid-cols-3`}>
        <h2 className="text-xl font-bold sm:col-span-3">Hiển thị</h2>
        <label className="text-sm font-semibold">Giao diện
          <select className={`${inputStyle} mt-1`} disabled={busy} value={settings?.theme ?? 'light'}
            onChange={e => save({ theme: e.target.value as Settings['theme'] })}><option value="light">Sáng</option><option value="dark">Tối</option></select>
        </label>
        <label className="text-sm font-semibold">Cỡ chữ
          <select className={`${inputStyle} mt-1`} disabled={busy} value={settings?.font ?? 'normal'}
            onChange={e => save({ font: e.target.value as Settings['font'] })}><option value="normal">Tiêu chuẩn</option><option value="large">Lớn</option></select>
        </label>
        <label className="text-sm font-semibold">Chữ trong bài đọc
          <select className={`${inputStyle} mt-1`} disabled={busy} value={settings?.reading ?? 'sans'}
            onChange={e => save({ reading: e.target.value as Settings['reading'] })}><option value="sans">Không chân</option><option value="serif">Có chân</option></select>
        </label>
        <label className="flex min-h-11 items-center gap-3 text-sm sm:col-span-3">
          <input type="checkbox" className="size-5 accent-brand-solid" checked={settings?.motion !== false}
            disabled={busy} onChange={e => save({ motion: e.target.checked })} />
          <span><strong className="block">Hiệu ứng chuyển động</strong>
            <span className="text-muted">Tự tắt khi thi thử hoặc khi thiết bị bật chế độ giảm chuyển động.</span>
          </span>
        </label>
        <fieldset disabled={busy || settings?.motion === false} className="min-w-0 text-sm sm:col-span-3">
          <legend className="font-semibold">Tốc độ hiệu ứng biểu đồ</legend>
          <p className="mt-1 text-muted">Áp dụng cho biểu đồ và số đếm ở Trang chủ và Thống kê.</p>
          <div className="mt-2 grid grid-cols-3 gap-1 rounded-xl bg-canvas p-1">
            {(Object.keys(chartSpeedLabels) as (keyof typeof chartSpeedLabels)[]).map(speed =>
              <label key={speed} className="flex">
                <input type="radio" name="chartSpeed" value={speed} className="peer sr-only"
                  checked={chartSpeed === speed} onChange={() => save({ chartSpeed: speed })} />
                <span className="grid min-h-11 flex-1 cursor-pointer place-items-center rounded-lg px-1 text-center font-semibold hover:bg-tint peer-checked:bg-brand-solid peer-checked:text-white peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-brand peer-disabled:cursor-default peer-disabled:opacity-60">
                  {chartSpeedLabels[speed]}
                </span>
              </label>)}
          </div>
        </fieldset>
        <ReplayChart key={chartSpeed} label="biểu đồ mẫu" className="chart-preview hidden min-h-11 items-center gap-3 rounded-lg sm:col-span-3">
          <span className="flex items-center gap-1.5 text-sm font-semibold text-brand">
            <RotateCcw aria-hidden="true" size={16} />Xem thử
          </span>
          <div className="bar-track h-2.5 flex-1 overflow-hidden rounded-full bg-line" aria-hidden="true">
            <div className="bar-fill h-full w-4/5 rounded-full bg-brand" />
          </div>
        </ReplayChart>
      </section>
      <section className={`${card} space-y-3 p-5`}>
        <h2 className="text-xl font-bold">Sao lưu tiến độ</h2>
        <p className="text-sm text-muted">Tệp JSON chứa lượt làm bài, ghi chú và cài đặt. Trình duyệt đọc tệp ngay trên thiết bị.</p>
        <button className={primary} disabled={busy} onClick={() => void run(async () => {
          const data = await exportBackup();
          const url = URL.createObjectURL(new Blob([JSON.stringify(data)], { type: 'application/json' }));
          const anchor = document.createElement('a');
          anchor.href = url;
          anchor.download = `progress-backup-${new Date().toISOString().slice(0, 10)}.json`;
          anchor.click();
          setTimeout(() => URL.revokeObjectURL(url), 5000);
          setStatus('Đã tạo bản sao lưu.');
        })}>Xuất bản sao lưu</button>
        <label className="block text-sm font-semibold">Chọn bản sao để nhập
          <input type="file" accept="application/json,.json" className={`${inputStyle} mt-1 file:mr-2 file:font-semibold`} disabled={busy}
            onChange={event => {
              const file = event.currentTarget.files?.[0];
              event.currentTarget.value = '';
              setBackup(undefined);
              if (file) void run(async () => {
                if (file.size > 30_000_000) throw new Error('Bản sao lưu vượt quá 30 MB.');
                setBackup(await parseBackup(await file.text()));
              });
            }} />
        </label>
        {backup && <div className="space-y-3 rounded-lg bg-tint p-4">
          <p>{backup.attempts.length} phiên, {backup.reviews.length} lỗi, {backup.lessons.length} bài học và {backup.lexemes.length} thẻ từ.</p>
          <button className={primary} disabled={busy} onClick={() => void run(async () => {
            const result = await mergeBackup(backup);
            setBackup(undefined);
            setStatus(`Đã nhập ${result.added} mục. ${result.conflicts} phiên xung đột giữ bản trên thiết bị.`);
          })}>Hợp nhất bản sao lưu</button>
        </div>}
      </section>
      <section className={`${card} space-y-3 p-5`}>
        <h2 className="text-xl font-bold">Lưu trữ trên thiết bị</h2>
        <div className="flex flex-wrap gap-2">
          <button className={secondary} disabled={busy} onClick={() => void run(async () => {
            const estimate = await navigator.storage.estimate();
            setStorage(`Đã dùng khoảng ${Math.ceil((estimate.usage ?? 0) / 1048576)} MB.`);
          })}>Kiểm tra dung lượng</button>
          <button className={secondary} disabled={busy} onClick={() => void run(async () => {
            setStorage(await navigator.storage.persist() ? 'Trình duyệt đã cấp lưu trữ lâu dài.' : 'Trình duyệt chưa cấp lưu trữ lâu dài.');
          })}>Xin lưu trữ lâu dài</button>
          <button className={`${secondary} text-bad`} disabled={busy} onClick={() => setReset(true)}>Xóa dữ liệu học</button>
        </div>
        {storage && <p role="status" className="text-sm text-muted">{storage}</p>}
      </section>
    </div>
    {reset && <Confirm title="Xóa toàn bộ dữ liệu học?" confirm="Xác nhận xóa" onClose={() => setReset(false)}
      onConfirm={() => { setReset(false); void run(async () => { await clearProgress(); setStatus('Đã xóa dữ liệu học.'); }); }}>
      Thao tác này xóa lịch sử, bài đã học, sổ lỗi, lịch ôn và cài đặt. Hãy xuất bản sao nếu muốn lưu dữ liệu.
    </Confirm>}
  </>;
}
