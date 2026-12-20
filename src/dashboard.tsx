import { useMemo, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { Link } from 'react-router-dom';
import { ArrowRight, BookOpen, ClipboardCheck, Crosshair, Flame, Repeat2, Target } from 'lucide-react';
import type { Catalog, Node } from './content';
import { authoring, catalogTotals } from './content';
import { ActivityChart } from './activity-chart';
import { activityWindow, dailyGoal, loadLearningHistory, topicProgress } from './learning-stats';
import { db, vocabularyProgress } from './storage';
import { card, TextLink } from './ui';

function TopicProgress({ catalog, progress }: { catalog: Catalog; progress: ReturnType<typeof topicProgress> }) {
  const vocab = useLiveQuery(async () => vocabularyProgress(await db.lexemes.toArray()));
  const { practice, tests, practiceGoal, testGoal, complete, topics } = progress;
  const done = practice + tests;
  const goal = practiceGoal + testGoal;
  if (!goal) return null;
  const percent = 100 * done / goal;
  const percentage = done && percent < 1 ? '<1' : Math.floor(percent);
  const series = [
    { label: 'Câu luyện', value: practice, goal: practiceGoal, color: 'bg-brand', to: '/practice' },
    { label: 'Câu kiểm tra', value: tests, goal: testGoal, color: 'bg-good', to: '/tests' },
    { label: 'Từ vựng đã thuộc', value: vocab?.mastered ?? 0, goal: catalog.vocabCount ?? 0, color: 'bg-violet-500', to: '/vocabulary' },
  ];
  return <div className="mb-5 border-b border-line pb-4">
    <div className="grid items-center gap-5 md:grid-cols-[auto_1fr] md:gap-10">
      <div className="flex items-center gap-4">
        <div className="grid size-24 shrink-0 place-items-center rounded-full"
          style={{ background: `conic-gradient(var(--color-brand) ${percent}%, var(--color-line) 0)` }}>
          <div className="grid size-19 place-items-center rounded-full bg-panel text-xl font-bold tabular-nums">{percentage}%</div>
        </div>
        <div>
          <p className="font-semibold">{done.toLocaleString('vi-VN')} / {goal.toLocaleString('vi-VN')} câu đã làm</p>
          <p className="mt-1 text-sm text-muted">{complete}/{topics} chuyên đề hoàn thành</p>
        </div>
      </div>
      <div className="grid gap-4">
        {series.map(({ label, value, goal, color, to }) => goal > 0 && (
          <div key={label}>
            <div className="mb-1.5 flex flex-wrap justify-between gap-x-2 text-sm">
              <Link className="font-semibold hover:underline" to={to}>{label}</Link>
              <span className="tabular-nums text-muted">{value.toLocaleString('vi-VN')} / {goal.toLocaleString('vi-VN')}</span>
            </div>
            <div className="h-2.5 overflow-hidden rounded-full bg-line" role="progressbar" aria-label={label}
              aria-valuenow={value} aria-valuemin={0} aria-valuemax={goal}>
              <div className={`h-full rounded-full ${color}`} style={{ width: `${100 * value / goal}%`, minWidth: value ? 3 : 0 }} />
            </div>
          </div>
        ))}
      </div>
    </div>
    <div className="mt-3 flex flex-wrap items-center justify-between gap-x-4 text-sm">
      <p className="text-muted">Mỗi câu chuyên đề đã trả lời và nộp chỉ được tính một lần.</p>
      <div className="flex flex-wrap items-center gap-x-3">
        {!!vocab?.total && <span>Lần kiểm tra từ gần nhất đúng {vocab.correct}/{vocab.total}</span>}
        {vocab?.mastered ? <TextLink to="/vocabulary/quiz">Kiểm tra từ đã thuộc</TextLink>
          : <TextLink to="/vocabulary">Đánh dấu từ đã thuộc</TextLink>}
      </div>
    </div>
  </div>;
}

export function Dashboard({ catalog, nodes }: { catalog: Catalog; nodes: Node[] }) {
  const lessons = useLiveQuery(() => db.lessons.toArray().catch(() => [])) ?? [];
  const study = catalog.status === 'study';
  const totals = catalogTotals(catalog);
  const history = useLiveQuery(() => loadLearningHistory(study ? 'study' : 'published').catch(() => undefined), [study]);
  const coverage = useMemo(() => topicProgress(catalog, history?.attempts ?? []), [catalog, history]);
  const reviews = useLiveQuery(() => db.reviews.where('dueAt').belowOrEqual(Date.now()).toArray().catch(() => [])) ?? [];
  const eligible = (history?.attempts ?? []).filter(a => authoring || !a.draft);
  const active = eligible.find(a => a.status === 'active');
  const recent = eligible.filter(a => a.status === 'completed').slice(0, 5);
  const first = history?.first;

  const start = lessons.length ? Math.min(...lessons.map(l => l.visitedAt)) : undefined;
  const day = start === undefined ? 1 : Math.min(30, Math.max(1, 1 + Math.floor((Date.now() - start) / 86_400_000)));
  const structureStep = {
    to: nodes.length ? '/structure' : '/structure?mode=structure-study',
    title: 'Phân tích câu', detail: 'Nhận diện vai trò của cụm từ và mẫu mệnh đề.', Icon: Target,
  };
  const steps = nodes.length ? [
    { to: '/learn', title: 'Ôn quy tắc', detail: 'Tìm công thức và ví dụ theo mã mục trong Word.', Icon: BookOpen },
    structureStep,
    { to: '/practice', title: 'Luyện vận dụng', detail: 'Kiểm tra từng lựa chọn và đọc lời giải.', Icon: ClipboardCheck },
  ] : [
    structureStep,
    { to: '/sources', title: 'Tự học với bài mẫu', detail: 'Xem tài liệu TOEIC và cách ghi lại lỗi để ôn tập.', Icon: BookOpen },
  ];
  const [period, setPeriod] = useState(7);
  const { days, streak } = activityWindow(history?.daily ?? new Map(), Date.now(), period);
  const today = days[days.length - 1];
  const goal = dailyGoal;
  const progress = Math.min(1, today.total / goal);
  const due = reviews.filter(r => authoring || !r.draft);
  const weak = [...new Set(due.map(r => r.skill))].slice(0, 4);
  const metrics = [
    { label: 'Đúng lần đầu', value: first && first.total >= 20 ? `${Math.round(100 * first.correct / first.total)}%` : 'Chưa đủ mẫu',
      Icon: Crosshair, color: 'bg-teal-100 text-teal-800', to: '/progress' },
    { label: 'Bài đã học xong', value: lessons.filter(l => l.completed).length, Icon: BookOpen, color: 'bg-indigo-100 text-indigo-800', to: '/learn' },
    { label: 'Lỗi đến hạn ôn', value: due.length, Icon: Repeat2, color: 'bg-orange-100 text-orange-800', to: '/review' },
    { label: study ? 'Đề luyện có giờ' : 'Đề thi sẵn sàng', value: totals.mocks,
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
      <ActivityChart days={days} onPeriodChange={setPeriod} />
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
      <TopicProgress catalog={catalog} progress={coverage} />
      <dl className="grid gap-3 sm:grid-cols-3">
        <div><dt className="font-semibold">Giáo trình</dt>
          <dd>{nodes.filter(node => node.hasLesson).length} bài đã mở trên web</dd>
          <TextLink to="/learn/3.5">Xem bài 3.5 Quá khứ đơn</TextLink>
        </div>
        <div><dt className="font-semibold">Tất cả bộ học</dt>
          <dd>{catalog.skills.length} bộ · {totals.questions.toLocaleString('vi-VN')} câu</dd>
          <TextLink to="/practice">Mở luyện tập</TextLink>
        </div>
        <div><dt className="font-semibold">Đề thi thử</dt>
          <dd>{coverage.mocks}/{totals.mocks} đề đã làm</dd>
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
