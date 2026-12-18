import { useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { Link } from 'react-router-dom';
import { ArrowRight, BookOpen, ClipboardCheck, Crosshair, Flame, Repeat2, Target } from 'lucide-react';
import type { Catalog, Node } from './content';
import { authoring } from './content';
import { activityWindow, loadLearningHistory } from './learning-stats';
import { db } from './storage';
import { card, TextLink } from './ui';

function TopicProgress({ catalog }: { catalog: Catalog }) {
  const topics = new Set(catalog.topicIds);
  if (!topics.size) return null;

  const practiceGoal = 200;
  const testGoal = 100;
  let complete = 0;
  let practice = 0;
  let tests = 0;
  for (const skill of catalog.skills) {
    if (!topics.has(skill.id)) continue;
    const exercises = skill.studyPractice ?? 0;
    const checks = skill.studyCheck ?? 0;
    if (exercises >= practiceGoal && checks >= testGoal) complete++;
    practice += Math.min(exercises, practiceGoal);
    tests += Math.min(checks, testGoal);
  }
  const percentage = Math.round(100 * complete / topics.size);
  const series = [
    { label: 'Câu luyện', value: practice, goal: topics.size * practiceGoal, color: 'bg-brand' },
    { label: 'Câu kiểm tra', value: tests, goal: topics.size * testGoal, color: 'bg-good' },
  ];
  return <div className="mb-5 grid items-center gap-5 border-b border-line pb-5 md:grid-cols-[auto_1fr] md:gap-10">
    <div className="flex items-center gap-4">
      <div className="grid size-24 shrink-0 place-items-center rounded-full"
        style={{ background: `conic-gradient(var(--color-brand) ${complete / topics.size * 100}%, var(--color-line) 0)` }}>
        <div className="grid size-19 place-items-center rounded-full bg-panel text-xl font-bold tabular-nums">{percentage}%</div>
      </div>
      <div>
        <p className="font-semibold">{complete}/{topics.size} chuyên đề đủ câu</p>
        <p className="mt-1 text-sm text-muted">{practiceGoal} câu luyện và {testGoal} câu kiểm tra mỗi bộ</p>
      </div>
    </div>
    <div className="grid gap-4">
      {series.map(({ label, value, goal, color }) => (
        <div key={label}>
          <div className="mb-1.5 flex flex-wrap justify-between gap-x-2 text-sm">
            <span className="font-semibold">{label}</span>
            <span className="tabular-nums text-muted">{value.toLocaleString('vi-VN')} / {goal.toLocaleString('vi-VN')}</span>
          </div>
          <div className="h-2.5 overflow-hidden rounded-full bg-line" role="progressbar" aria-label={label}
            aria-valuenow={value} aria-valuemin={0} aria-valuemax={goal}>
            <div className={`h-full rounded-full ${color}`} style={{ width: `${100 * value / goal}%` }} />
          </div>
        </div>
      ))}
    </div>
  </div>;
}

export function Dashboard({ catalog, nodes }: { catalog: Catalog; nodes: Node[] }) {
  const lessons = useLiveQuery(() => db.lessons.toArray().catch(() => [])) ?? [];
  const study = catalog.status === 'study';
  const history = useLiveQuery(() => loadLearningHistory(study ? 'study' : 'published').catch(() => undefined), [study]);
  const reviews = useLiveQuery(() => db.reviews.where('dueAt').belowOrEqual(Date.now()).toArray().catch(() => [])) ?? [];
  const eligible = (history?.attempts ?? []).filter(a => authoring || !a.draft);
  const active = eligible.find(a => a.status === 'active');
  const recent = eligible.filter(a => a.status === 'completed').slice(0, 5);
  const first = history?.first;

  const start = lessons.length ? Math.min(...lessons.map(l => l.visitedAt)) : undefined;
  const day = start === undefined ? 1 : Math.min(30, Math.max(1, 1 + Math.floor((Date.now() - start) / 86_400_000)));
  const steps = [
    ...(nodes.length ? [
      { to: '/learn', title: 'Ôn quy tắc', detail: 'Tìm công thức và ví dụ theo mã mục trong Word.', Icon: BookOpen },
      { to: '/structure', title: 'Phân tích câu', detail: 'Nhận diện vai trò của cụm từ và mẫu mệnh đề.', Icon: Target },
      { to: '/practice', title: 'Luyện vận dụng', detail: 'Kiểm tra từng lựa chọn và đọc lời giải.', Icon: ClipboardCheck },
    ] : [
      { to: '/structure?mode=structure-study', title: 'Phân tích câu', detail: 'Nhận diện vai trò của cụm từ và mẫu mệnh đề.', Icon: Target },
      { to: '/sources', title: 'Tự học với bài mẫu', detail: 'Xem tài liệu TOEIC và cách ghi lại lỗi để ôn tập.', Icon: BookOpen },
    ]),
  ];
const [period, setPeriod] = useState(7);
  const [selectedDay, setSelectedDay] = useState<number>();
  const { days, streak } = activityWindow(history?.daily ?? new Map(), Date.now(), period);
  const today = days[days.length - 1];
  const selected = days.find(d => d.day === selectedDay) ?? today;
  const goal = 20;
  const progress = Math.min(1, today.total / goal);
  const peak = Math.max(goal, ...days.map(d => d.total));
  const total = days.reduce((sum, d) => sum + d.total, 0);
  const correct = days.reduce((sum, d) => sum + d.correct, 0);
  const due = reviews.filter(r => authoring || !r.draft);
  const weak = [...new Set(due.map(r => r.skill))].slice(0, 4);
  const metrics = [
    { label: 'Đúng lần đầu', value: first && first.total >= 20 ? `${Math.round(100 * first.correct / first.total)}%` : 'Chưa đủ mẫu',
      Icon: Crosshair, color: 'bg-teal-100 text-teal-800', to: '/progress' },
    { label: 'Bài đã học xong', value: lessons.filter(l => l.completed).length, Icon: BookOpen, color: 'bg-indigo-100 text-indigo-800', to: '/learn' },
    { label: 'Lỗi đến hạn ôn', value: due.length, Icon: Repeat2, color: 'bg-orange-100 text-orange-800', to: '/review' },
    { label: study ? 'Đề luyện có giờ' : 'Đề thi sẵn sàng', value: catalog.mocks.filter(m => study ? m.studyPlayable : m.ready).length,
      Icon: ClipboardCheck, color: 'bg-sky-100 text-sky-800', to: '/mocks' },
  ];
  return <>
    <h1 className="sr-only">Trang chủ</h1>
    <section className="relative isolate flex flex-wrap items-center justify-between gap-5 overflow-hidden rounded-3xl bg-[radial-gradient(ellipse_at_top_right,#245b94,transparent_65%),linear-gradient(115deg,#0a2043,#0e3661)] p-6 text-white sm:px-9 sm:py-7">
      <div aria-hidden="true" className="absolute inset-y-0 right-0 -z-10 w-1/2 opacity-20 [background-image:radial-gradient(#98d9fa_1px,transparent_1px)] [background-size:18px_18px] [mask-image:linear-gradient(to_right,transparent,black)]" />
      <div className="max-w-lg">
        <div className="flex flex-wrap items-center gap-3 text-sm font-semibold">
          <span className="inline-flex items-center gap-1.5 rounded-full bg-white/10 px-3 py-1 text-[#ffdc97]">
            <Flame size={16} aria-hidden="true" />{streak ? `${streak} ngày liên tiếp` : 'Bắt đầu chuỗi học'}</span>
          <span className="text-blue-100">Ngày {day} / 30</span>
        </div>
        <h2 className="mt-4 text-3xl font-bold tracking-tight sm:text-4xl">{progress === 1 ? 'Bạn đã đạt mục tiêu!' : today.total ? `Còn ${goal - today.total} câu nữa!` : 'Buổi học hôm nay'}</h2>
        <p className="mt-2 text-blue-100">{active ? 'Tiếp tục phiên đang làm với các đáp án đã lưu.'
          : progress === 1 ? 'Xem lại những câu còn sai để ghi nhớ cách làm.'
          : today.total ? `Bạn đã trả lời đúng ${today.correct} trong ${today.total} câu hôm nay.`
            : 'Thử sức với 20 câu hôm nay để duy trì thói quen học.'}</p>
        <div className="mt-5 flex flex-wrap gap-3">
          <Link to={active ? `/${active.exam ? 'exam' : 'session'}/${active.id}` : progress === 1 && due.length ? '/review' : catalog.skills.length ? '/practice' : '/structure?mode=structure-study'}
            className="inline-flex min-h-11 items-center gap-2 rounded-xl bg-teal-300 px-4 font-bold text-navy hover:bg-teal-200">
            {active ? 'Tiếp tục buổi học' : progress === 1 && due.length ? 'Ôn câu sai' : 'Luyện ngay'}<ArrowRight size={17} aria-hidden="true" />
          </Link>
          <Link to={catalog.skills.length ? '/tests?mode=mixed-test' : '/sources'} className="inline-flex min-h-11 items-center rounded-xl border border-blue-200/50 px-4 font-semibold hover:bg-white/10">
            {catalog.skills.length ? 'Tự kiểm tra' : 'Xem tài liệu luyện TOEIC'}
          </Link>
        </div>
      </div>
      <div className="relative mx-auto grid size-44 shrink-0 place-items-center rounded-full bg-navy/60 sm:mx-0 xl:mr-14 xl:size-48">
        <svg className="absolute inset-0 size-full -rotate-90" viewBox="0 0 120 120" aria-hidden="true">
          <circle cx="60" cy="60" r="54" stroke="#ffffff26" strokeWidth="7" fill="none" />
          {progress > 0 && <circle cx="60" cy="60" r="54" pathLength={100} strokeDasharray={`${progress * 100} 100`}
            stroke="#5eead4" strokeWidth="7" strokeLinecap="round" fill="none" />}
        </svg>
        <div className="text-center">
          <Target className="mx-auto mb-1 text-teal-200" size={20} aria-hidden="true" />
          <strong className="text-4xl tabular-nums">{today.total}<span className="text-lg font-medium text-blue-100"> / {goal}</span></strong>
          <p className="text-sm text-blue-100">câu hôm nay</p>
        </div>
      </div>
    </section>
    <div className="mt-4 grid grid-cols-2 gap-3 xl:grid-cols-4">
      {metrics.map(({ label, value, Icon, color, to }) => <Link to={to} key={label} className={`${card} flex flex-wrap items-center gap-3 p-4 hover:border-brand`}>
        <span className={`grid size-10 place-items-center rounded-xl ${color}`}><Icon size={21} aria-hidden="true" /></span>
        <div><div className="text-sm text-muted">{label}</div><strong className="text-xl tracking-tight">{value}</strong></div>
      </Link>)}
    </div>
    <div className="mt-4 grid gap-4 xl:grid-cols-[1.8fr_1fr]">
      <section className={`${card} min-w-0 p-5`} aria-labelledby="activity">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 id="activity" className="text-lg font-bold">Nhịp học của bạn</h2>
          <div className="flex rounded-lg bg-canvas p-1">
            {[7,14].map(n => <button key={n} aria-pressed={period === n} onClick={() => { setPeriod(n); setSelectedDay(undefined); }}
              className={`min-h-9 rounded-md px-3 text-sm font-semibold ${period === n ? 'bg-brand-solid text-white' : 'text-muted'}`}>{n} ngày</button>)}
          </div>
        </div>
        <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-sm text-muted">
          <span><strong className="text-xl text-ink">{total}</strong> câu đã làm</span>
          <span className="flex items-center gap-1.5"><i className="size-2.5 rounded-sm bg-brand" />{correct} đúng</span>
          <span className="flex items-center gap-1.5"><i className="size-2.5 rounded-sm bg-orange-400" />{total - correct} sai</span>
        </div>
        <div className="relative mt-4 flex gap-0.5">
          <div aria-hidden="true" className="absolute inset-x-0 top-0 flex h-32 flex-col justify-between">
            {[0,1,2,3].map(i => <div key={i} className="border-t border-dashed border-line" />)}
          </div>
          {days.map(({day, correct, total}) => {
            const date = new Date(day);
            const label = period === 7 ? ['CN','T2','T3','T4','T5','T6','T7'][date.getDay()] : date.getDate();
            return <button key={day} onClick={() => setSelectedDay(day)} aria-pressed={day === selected.day}
              aria-label={`${date.toLocaleDateString('vi-VN')}, đúng ${correct} trên ${total} câu`}
              className="relative flex min-w-0 flex-1 flex-col items-center gap-2 rounded-md hover:bg-tint">
              <span className="flex h-32 w-3/5 max-w-10 flex-col justify-end">
                <span style={{ height: `${100 * total / peak}%` }} className="flex min-h-1 flex-col justify-end overflow-hidden rounded-t-md bg-line">
                  <span style={{ height: `${100 * (total - correct) / (total || 1)}%` }} className="bg-orange-400" />
                  <span style={{ height: `${100 * correct / (total || 1)}%` }} className="bg-brand" />
                </span>
              </span>
              <span className={`text-xs ${day === selected.day ? 'font-bold text-brand underline underline-offset-4' : 'text-muted'}`}>{label}</span>
            </button>;
          })}
        </div>
        <p aria-live="polite" className="mt-4 text-sm text-muted">{selected.day === today.day ? 'Hôm nay' : new Date(selected.day).toLocaleDateString('vi-VN')} · {selected.total
          ? `${selected.correct}/${selected.total} câu đúng · ${Math.round(100 * selected.correct / selected.total)}%`
          : 'Chưa có câu đã chấm'}</p>
      </section>
      <section className={`${card} flex flex-col gap-3 p-5`}>
        <h2 className="flex items-center gap-2 text-lg font-bold"><Repeat2 size={19} aria-hidden="true" /> Ưu tiên ôn lại</h2>
        {weak.length ? <ul className="grow divide-y divide-line">{weak.map(id => <li key={id}>
          <Link className="flex items-center justify-between gap-3 py-3 text-sm font-semibold hover:text-brand" to={`/review?skill=${id}`}>
            {catalog.skills.find(s => s.id === id)?.title ?? id}
            <span className="shrink-0 rounded-lg bg-tint px-2 py-1 text-brand">{due.filter(r => r.skill === id).length} câu</span>
          </Link>
        </li>)}</ul> : <p className="grow text-sm text-muted">Chưa có lỗi đến hạn. Sau khi làm bài, các câu cần ôn sẽ xuất hiện ở đây.</p>}
        <TextLink to="/review">Mở sổ lỗi</TextLink>
      </section>
    </div>

    {catalog.status === 'study' && <section className={`${card} mt-5 p-5`} aria-labelledby="project-progress">
      <h2 id="project-progress" className="mb-3 text-lg font-bold">Tiến độ nội dung</h2>
      <TopicProgress catalog={catalog} />
      <dl className="grid gap-3 sm:grid-cols-3">
        <div><dt className="font-semibold">Giáo trình</dt>
          <dd>{nodes.filter(node => node.hasLesson).length} bài đã mở trên web</dd>
          <TextLink to="/learn/3.5">Xem bài 3.5 Quá khứ đơn</TextLink>
        </div>
        <div><dt className="font-semibold">Tất cả bộ học</dt>
          <dd>{catalog.skills.length} bộ · {catalog.skills.reduce((sum, skill) =>
            sum + (skill.studyPractice ?? 0) + (skill.studyCheck ?? 0), 0).toLocaleString('vi-VN')} câu</dd>
          <TextLink to="/practice">Mở luyện tập</TextLink>
        </div>
        <div><dt className="font-semibold">Đề thi thử</dt>
          <dd>{catalog.mocks.filter(mock => mock.studyPlayable).length} đề luyện có giờ · {catalog.mocks.length} đề đã biên soạn</dd>
          <TextLink to="/mocks">Xem tiến độ từng đề</TextLink>
        </div>
      </dl>
    </section>}
    <section aria-labelledby="today" className="mt-8">
      <h2 id="today" className="mb-3 text-xl font-bold">Lộ trình hôm nay</h2>
      <div className="grid gap-3 md:grid-cols-3">{steps.map(({ to, title, detail, Icon }) => <Link key={to} to={to}
        className={`${card} flex flex-col gap-3 p-5 hover:border-brand`}>
        <span className="grid size-10 place-items-center rounded-lg bg-tint text-brand"><Icon size={19} aria-hidden="true" /></span>
        <span className="font-semibold">{title}</span><span className="text-sm text-muted">{detail}</span>
      </Link>)}</div>
    </section>
    <div className="mt-5">
      <section className={`${card} p-5`}><h2 className="text-lg font-bold">Kết quả gần đây</h2>
        {recent.length ? <ul className="mt-3 divide-y divide-line">{recent.map(a => <li key={a.id} className="py-2">
          <Link to={`/results/${a.id}`} className="flex flex-wrap justify-between gap-2 text-brand hover:underline">
            <span>{a.exam ? 'Thi thử' : catalog.skills.find(s => s.id === a.questions[0]?.skill)?.title ?? 'Luyện tập'}</span>
            {new Date(a.updatedAt).toLocaleDateString('vi-VN')} · {Object.values(a.results).filter(r => r.correct).length}/{a.questions.length}{a.draft ? ' · Nháp' : ''}
          </Link>
        </li>)}</ul> : <p className="mt-3 text-sm text-muted">Chưa có phiên đã hoàn thành.</p>}
        <TextLink to="/progress">Xem lịch sử</TextLink>
      </section>
    </div>
  </>;
}
