import { useEffect, useMemo, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { Link } from './common/navigation';
import { ArrowRight, BookOpen, ClipboardCheck, Crosshair, Flame, Repeat2, Target, Trophy } from 'lucide-react';
import type { Catalog, Node } from './content';
import { authoring, catalogTotals } from './content';
import { achievements } from './milestones';
import { Achievements } from './achievements';
import { Confetti, CountUp, revealOnScroll } from './common/motion';
import { ActivityChart } from './common/activity-chart';
import { ChapterBreakdown, TopicBreakdown, VocabularyBreakdown } from './topic-breakdown';
import { activityWindow, curriculumProgress, dailyGoal, loadLearningHistory, longestStreak, progressPercent, topicProgress } from './learning-stats';
import { db, isMastered, vocabularyProgress } from './storage';
import { card, TextLink } from './common/ui';

type Visit = { version: string; day: number; today: number; streak: number; earned: string[]; counts: Record<string, number> };
let lastVisit: Visit | undefined;

function ProgressRing({ label, value, goal, color, unit, detail }: {
  label: string; value: number; goal: number; color: string; unit: string; detail: string;
}) {
  const percentage = progressPercent(value, goal);
  return <div ref={revealOnScroll} className="scroll-in flex min-w-0 flex-col items-center gap-2 text-center sm:flex-row sm:gap-4 sm:text-left">
    <div className="sweep grid size-28 shrink-0 place-items-center rounded-full sm:size-32"
      role="progressbar" aria-label={label} aria-valuemin={0} aria-valuenow={value} aria-valuemax={goal}
      aria-valuetext={percentage}
      style={{ background: `conic-gradient(${color} calc(${100 * value / goal}% * var(--sweep, 1)), var(--color-line) 0)` }}>
      <div className="ring-value grid size-23 place-items-center rounded-full bg-panel text-base font-bold tabular-nums sm:size-26 sm:text-lg">
        {percentage}
      </div>
    </div>
    <div>
      <h3 className="font-bold">{label}</h3>
      <p className="mt-1 text-sm tabular-nums">{value.toLocaleString('vi-VN')} / {goal.toLocaleString('vi-VN')} {unit}</p>
      <p className="mt-1 text-xs text-muted">{detail}</p>
    </div>
  </div>;
}

function progressSeries(progress: ReturnType<typeof topicProgress>, learned: number, lessonGoal: number, mastered: number, vocabGoal: number) {
  const { practice, tests, practiceGoal, testGoal, extra, extraGoal, examQuestions, examGoal } = progress;
  const series = [
    { label: 'Câu luyện', value: practice, goal: practiceGoal, color: 'bg-brand', to: '/practice' },
    { label: 'Câu kiểm tra', value: tests, goal: testGoal, color: 'bg-good', to: '/tests' },
    { label: 'Từ vựng đã thuộc', value: mastered, goal: vocabGoal, color: 'bg-violet-500', to: '/vocabulary' },
    { label: 'Bài đã học xong', value: learned, goal: lessonGoal, color: 'bg-sky-500', to: '/learn' },
    { label: 'Câu thi thử', value: examQuestions, goal: examGoal, color: 'bg-amber-500', to: '/mocks' },
    { label: 'Câu bổ sung', value: extra, goal: extraGoal, color: 'bg-rose-500', to: '/practice' },
  ];
  const total = series.reduce((sum, row) => sum + row.goal, 0);
  const completed = series.reduce((sum, row) => sum + row.value, 0);
  return { series, total, completed, answered: practice + tests + extra + examQuestions };
}

function ContentProgress({ summary, progress, vocab, previous }: {
  summary: ReturnType<typeof progressSeries>; progress: ReturnType<typeof topicProgress>;
  vocab: ReturnType<typeof vocabularyProgress>; previous?: Visit;
}) {
  const { practice, tests, practiceGoal, testGoal, complete, topics } = progress;
  const { series, total, completed } = summary;
  const done = practice + tests;
  const goal = practiceGoal + testGoal;
  if (!goal) return null;
  const gains = series.flatMap(({ label, value }) => {
    const before = previous?.counts[label] ?? value;
    return value > before ? [{ label, value, before }] : [];
  });
  return <div className="mb-5 border-b border-line pb-4">
    {gains.length > 0 && <div className="arrive mb-5 rounded-xl bg-tint p-3 text-sm" role="status">
      <strong className="text-brand">Tiến bộ từ lần xem trước</strong>
      <ul className="mt-1 flex flex-wrap gap-x-6 gap-y-1">{gains.map(({ label, value, before }) =>
        <li key={label}>{label} · {before.toLocaleString('vi-VN')} → {value.toLocaleString('vi-VN')}
          <strong className="pop ml-2 inline-block text-good">+{(value - before).toLocaleString('vi-VN')}</strong>
        </li>)}</ul>
    </div>}
    <div className="grid items-center gap-6 xl:grid-cols-[2fr_3fr] xl:gap-10">
      <div className="grid grid-cols-2 gap-3 xl:grid-cols-1 xl:gap-7">
        <ProgressRing label="Toàn bộ website" value={completed} goal={total} color="#0d9488"
          unit="mục" detail={completed === total ? 'Đã hoàn thành tất cả' : `Còn ${(total - completed).toLocaleString('vi-VN')} mục`} />
        <ProgressRing label="Câu chuyên đề" value={done} goal={goal} color="var(--color-brand)"
          unit="câu" detail={`Xong ${complete}/${topics} chuyên đề`} />
      </div>
      <div className="grid gap-3">
        {series.map(({ label, value, goal, color, to }, i) => goal > 0 && (
          <div key={label} ref={revealOnScroll} className="scroll-in">
            <div className="mb-1.5 flex flex-wrap items-baseline justify-between gap-x-2 text-sm">
              <Link className="font-semibold hover:underline" to={to}>{label}</Link>
              <span className="text-xs tabular-nums text-muted sm:text-sm">
                <CountUp value={value} from={previous?.counts[label]} /> / {goal.toLocaleString('vi-VN')}
                <strong className="ml-2 inline-block min-w-16 text-right text-ink sm:min-w-20">{progressPercent(value, goal)}</strong>
              </span>
            </div>
            <div className="h-2.5 overflow-hidden rounded-full bg-line" role="progressbar" aria-label={label}
              aria-valuenow={value} aria-valuemin={0} aria-valuemax={goal}>
              <div className={`bar-fill h-full rounded-full ${color}`} style={{ animationDelay: `${i * 45}ms`, width: `${100 * value / goal}%`, minWidth: value ? 3 : 0 }} />
            </div>
          </div>
        ))}
      </div>
    </div>
    <div className="mt-4 flex flex-wrap items-center justify-between gap-x-4 text-sm">
      <details className="max-w-prose text-muted">
        <summary className="cursor-pointer py-3 font-semibold text-brand">Cách tính tiến độ</summary>
        <p>Mỗi bài học đã đánh dấu, mỗi thẻ từ đã thuộc và mỗi câu đã trả lời trong bài đã nộp tính một mục.
          Câu bỏ trống không tính. Làm lại cùng câu chỉ tính một lần.</p>
        <p className="mt-2">Vòng chuyên đề gồm câu luyện và câu kiểm tra. Vòng toàn web cộng cả sáu thanh.
          Câu bổ sung gồm bài cấu trúc, bảy mẫu câu và bài nghe theo sơ đồ.</p>
      </details>
      <div className="flex flex-wrap items-center gap-x-3">
        {!!vocab.total && <span>Lần kiểm tra từ gần nhất đúng {vocab.correct}/{vocab.total}</span>}
        {vocab.mastered ? <TextLink to="/vocabulary/quiz">Kiểm tra từ đã thuộc</TextLink>
          : <TextLink to="/vocabulary">Đánh dấu từ đã thuộc</TextLink>}
      </div>
    </div>
  </div>;
}

export function Dashboard({ catalog, nodes }: { catalog: Catalog; nodes: Node[] }) {
  const lessons = useLiveQuery(() => db.lessons.toArray().catch(() => []));
  const curriculum = useMemo(() => curriculumProgress(nodes,
    new Set(lessons?.filter(l => l.completed).map(l => l.id))), [nodes, lessons]);
  const { learned, total: lessonGoal } = curriculum;
  const study = catalog.status === 'study';
  const lexemes = useLiveQuery(() => study ? db.lexemes.toArray() : [], [study]);
  const totals = catalogTotals(catalog);
  const history = useLiveQuery(() => loadLearningHistory(study ? 'study' : 'published').catch(() => undefined), [study]);
  const coverage = useMemo(() => topicProgress(catalog, history?.attempts ?? []), [catalog, history]);
  const reviews = useLiveQuery(() => db.reviews.where('dueAt').belowOrEqual(Date.now()).toArray().catch(() => [])) ?? [];
  const eligible = (history?.attempts ?? []).filter(a => authoring || !a.draft);
  const active = eligible.find(a => a.status === 'active');
  const recent = eligible.filter(a => a.status === 'completed').slice(0, 5);
  const first = history?.first;

  const start = lessons?.length ? Math.min(...lessons.map(l => l.visitedAt)) : undefined;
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
  const vocab = useMemo(() => vocabularyProgress(lexemes ?? []), [lexemes]);
  const bestDays = useMemo(() => history ? longestStreak(history.daily) : 0, [history]);
  const [previous] = useState(() => lastVisit?.version === catalog.version ? lastVisit : undefined);
  const ready = !!(history && lessons && lexemes);
  const vocabGoal = catalog.vocabCount ?? 0;
  const mastered = Math.min(vocab.mastered, vocabGoal);
  const summary = useMemo(() => progressSeries(coverage, learned, lessonGoal, mastered, vocabGoal),
    [coverage, learned, lessonGoal, mastered, vocabGoal]);
  const awards = useMemo(() => study && ready ? achievements({
    learned, lessonGoal, days: bestDays, answered: summary.answered, mastered, vocabGoal,
    chapters: curriculum.chapters.filter(c => !c.left).length, chapterGoal: curriculum.chapters.length,
    bestRun: history.bestRun, exams: coverage.finishedExams, examGoal: totals.mocks,
    topics: coverage.complete, topicGoal: coverage.topics, completed: summary.completed, goal: summary.total,
  }) : undefined, [study, ready, learned, lessonGoal, bestDays, summary, mastered, vocabGoal,
    curriculum, history, coverage, totals.mocks]);
  const unlocked = previous && awards ? awards.earned.filter(b => !previous.earned.includes(b.title)) : [];
  useEffect(() => {
    if (ready) lastVisit = { version: catalog.version, day: today.day, today: today.total, streak, earned: awards?.earned.map(b => b.title) ?? [],
      counts: Object.fromEntries(summary.series.map(row => [row.label, row.value])) };
  }, [ready, catalog.version, today.day, today.total, streak, summary, awards]);
  const reachedGoal = ready && progress === 1 && previous && (previous.day !== today.day || previous.today < goal);
  const due = reviews.filter(r => authoring || !r.draft);
  const dueBySkill = new Map<string, number>();
  for (const { skill } of due) dueBySkill.set(skill, (dueBySkill.get(skill) ?? 0) + 1);
  const weak = [...dueBySkill].slice(0, 4);
  const metrics = [
    { label: 'Đúng lần đầu', value: first && first.total >= 20 ? `${Math.round(100 * first.correct / first.total)}%` : 'Chưa đủ mẫu',
      Icon: Crosshair, color: 'bg-teal-100 text-teal-800', to: '/progress' },
    { label: 'Bài đã học xong', value: learned, Icon: BookOpen, color: 'bg-indigo-100 text-indigo-800', to: '/learn' },
    { label: 'Lỗi đến hạn ôn', value: due.length, Icon: Repeat2, color: 'bg-orange-100 text-orange-800', to: '/review' },
    { label: study ? 'Đề luyện có giờ' : 'Đề thi sẵn sàng', value: totals.mocks,
      Icon: ClipboardCheck, color: 'bg-sky-100 text-sky-800', to: '/mocks' },
  ];
  return <>
    <h1 className="sr-only">Trang chủ</h1>
    <section className="relative isolate flex flex-wrap items-center justify-between gap-5 overflow-hidden rounded-3xl bg-[radial-gradient(ellipse_at_top_right,#245b94,transparent_65%),linear-gradient(115deg,#0a2043,#0e3661)] p-6 text-white sm:px-9 sm:py-7">
      {reachedGoal && <Confetti />}
      <div aria-hidden="true" className="absolute inset-y-0 right-0 -z-10 w-1/2 opacity-20 [background-image:radial-gradient(#98d9fa_1px,transparent_1px)] [background-size:18px_18px] [mask-image:linear-gradient(to_right,transparent,black)]" />
      <div className="max-w-lg">
        <div className="flex flex-wrap items-center gap-3 text-sm font-semibold">
          <span className="inline-flex items-center gap-1.5 rounded-full bg-white/10 px-3 py-1 text-[#ffdc97]">
            <Flame className={previous && streak > previous.streak ? 'kindle' : ''} size={16} aria-hidden="true" />{streak ? `${streak} ngày liên tiếp` : 'Bắt đầu chuỗi học'}</span>
          <span className="text-blue-100">Ngày {day} / 30</span>
        </div>
        <h2 className="mt-4 text-3xl font-bold tracking-tight sm:text-4xl">{progress === 1 ? 'Bạn đã đạt mục tiêu!' : today.total ? `Còn ${goal - today.total} câu nữa!` : 'Buổi học hôm nay'}</h2>
        <p className="mt-2 text-blue-100">{active ? 'Tiếp tục phiên đang làm với các đáp án đã lưu.'
          : progress === 1 ? 'Xem lại những câu còn sai để ghi nhớ cách làm.'
          : today.total ? `Bạn đã trả lời đúng ${today.correct} trong ${today.total} câu hôm nay.`
            : 'Thử sức với 20 câu hôm nay để duy trì thói quen học.'}</p>
        <div className="mt-5 flex flex-wrap gap-3">
          <Link to={active ? `/${active.exam ? 'exam' : 'session'}/?id=${active.id}` : progress === 1 && due.length ? '/review' : catalog.skills.length ? '/practice' : '/structure?mode=structure-study'}
            className="inline-flex min-h-11 items-center gap-2 rounded-xl bg-teal-300 px-4 font-bold text-navy hover:bg-teal-200">
            {active ? 'Tiếp tục buổi học' : progress === 1 && due.length ? 'Ôn câu sai' : 'Luyện ngay'}<ArrowRight size={17} aria-hidden="true" />
          </Link>
          <Link to={catalog.skills.length ? '/tests?mode=mixed-test' : '/sources'} className="inline-flex min-h-11 items-center rounded-xl border border-blue-200/50 px-4 font-semibold hover:bg-white/10">
            {catalog.skills.length ? 'Tự kiểm tra' : 'Xem tài liệu luyện TOEIC'}
          </Link>
        </div>
      </div>
      <div ref={revealOnScroll} className={`scroll-in relative mx-auto grid size-44 shrink-0 place-items-center rounded-full bg-navy/60 sm:mx-0 xl:mr-14 xl:size-48 ${reachedGoal ? 'shine' : ''}`}>
        <svg className="absolute inset-0 size-full -rotate-90" viewBox="0 0 120 120" aria-hidden="true">
          <circle cx="60" cy="60" r="54" stroke="#ffffff26" strokeWidth="7" fill="none" />
          {progress > 0 && <circle className="draw" cx="60" cy="60" r="54" pathLength={100} strokeDasharray={`${progress * 100} 100`}
            stroke="#5eead4" strokeWidth="7" strokeLinecap="round" fill="none" />}
        </svg>
        <div className="text-center">
          <Target className="mx-auto mb-1 text-teal-200" size={20} aria-hidden="true" />
          <strong className="text-4xl tabular-nums"><CountUp value={today.total} from={previous?.day === today.day ? previous.today : 0} /><span className="text-lg font-medium text-blue-100"> / {goal}</span></strong>
          <p className="text-sm text-blue-100">câu hôm nay</p>
        </div>
      </div>
    </section>
    <div className="mt-4 grid grid-cols-2 gap-3 xl:grid-cols-4">
      {metrics.map(({ label, value, Icon, color, to }) => <Link ref={revealOnScroll} to={to} key={label} className={`scroll-in lift ${card} flex flex-wrap items-center gap-3 p-4 hover:border-brand`}>
        <span className={`grid size-10 place-items-center rounded-xl ${color}`}><Icon size={21} aria-hidden="true" /></span>
        <div><div className="text-sm text-muted">{label}</div><strong className="text-xl tracking-tight">{value}</strong></div>
      </Link>)}
    </div>
    {unlocked.length > 0 && <div role="status" ref={revealOnScroll} className="scroll-in achievement-toast relative mt-4 flex items-center gap-3 rounded-xl border border-amber-400/50 bg-amber-400/10 p-4">
      <Confetti />
      <Trophy className="medal shrink-0 text-warn" aria-hidden="true" />
      <p><strong>Thành tựu mới!</strong> {unlocked.map(b => b.title).join(' · ')}</p>
    </div>}
    <div className="mt-4 grid gap-4 xl:grid-cols-[1.8fr_1fr]">
      <ActivityChart days={days} onPeriodChange={setPeriod} />
      <section className={`${card} flex flex-col gap-3 p-5`}>
        <h2 className="flex items-center gap-2 text-lg font-bold"><Repeat2 size={19} aria-hidden="true" /> Ưu tiên ôn lại</h2>
        {weak.length ? <ul className="grow divide-y divide-line">{weak.map(([id, count]) => <li key={id}>
          <Link className="flex items-center justify-between gap-3 py-3 text-sm font-semibold hover:text-brand" to={`/review?skill=${id}`}>
            {catalog.skills.find(s => s.id === id)?.title ?? id}
            <span className="shrink-0 rounded-lg bg-tint px-2 py-1 text-brand">{count} câu</span>
          </Link>
        </li>)}</ul> : <p className="grow text-sm text-muted">Chưa có lỗi đến hạn. Sau khi làm bài, các câu cần ôn sẽ xuất hiện ở đây.</p>}
        <TextLink to="/review">Mở sổ lỗi</TextLink>
      </section>
    </div>

    {catalog.status === 'study' && <section className={`${card} mt-5 p-5`} aria-labelledby="project-progress">
      <h2 id="project-progress" className="mb-3 text-lg font-bold">Tiến độ nội dung</h2>
      <ContentProgress summary={summary} progress={coverage} vocab={vocab} previous={previous} />
      <dl className="grid gap-3 sm:grid-cols-3">
        <div><dt className="font-semibold">Giáo trình</dt>
          <dd>{lessonGoal} bài đã mở trên web</dd>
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
    {awards && <Achievements awards={awards} />}
    {study && <ChapterBreakdown curriculum={curriculum} />}
    {study && coverage.rows.length > 0 && <TopicBreakdown rows={coverage.rows} />}
    {study && catalog.vocabNodes.length > 0 && lexemes && <VocabularyBreakdown
      chapters={nodes.filter(node => catalog.vocabNodes.includes(node.id))}
      mastered={new Set(lexemes.filter(isMastered).map(s => s.id))} />}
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
          <Link to={`/results/?id=${a.id}`} className="flex flex-wrap justify-between gap-2 text-brand hover:underline">
            <span>{a.exam ? 'Thi thử' : catalog.skills.find(s => s.id === a.questions[0]?.skill)?.title ?? 'Luyện tập'}</span>
            {new Date(a.updatedAt).toLocaleDateString('vi-VN')} · {Object.values(a.results).filter(r => r.correct).length}/{a.questions.length}{a.draft ? ' · Nháp' : ''}
          </Link>
        </li>)}</ul> : <p className="mt-3 text-sm text-muted">Chưa có phiên đã hoàn thành.</p>}
        <TextLink to="/progress">Xem lịch sử</TextLink>
      </section>
    </div>
  </>;
}
