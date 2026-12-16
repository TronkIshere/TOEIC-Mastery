import { useLiveQuery } from 'dexie-react-hooks';
import { Link } from 'react-router-dom';
import { ArrowRight, BookOpen, ClipboardCheck, Repeat2, Target } from 'lucide-react';
import type { Catalog, Node } from './content';
import { authoring } from './content';
import { loadLearningHistory } from './learning-stats';
import { db } from './storage';
import { card, PageHeader, TextLink } from './ui';

export function Dashboard({ catalog, nodes }: { catalog: Catalog; nodes: Node[] }) {
  const lessons = useLiveQuery(() => db.lessons.toArray().catch(() => [])) ?? [];
  const study = catalog.status === 'study';
  const history = useLiveQuery(() => loadLearningHistory(study ? 'study' : 'published').catch(() => undefined), [study]);
  const reviews = useLiveQuery(() => db.reviews.where('dueAt').belowOrEqual(Date.now()).toArray().catch(() => [])) ?? [];
  const eligible = (history?.attempts ?? []).filter(a => authoring || !a.draft);
  const active = eligible.find(a => a.status === 'active');
  const recent = eligible.filter(a => a.status === 'completed').slice(0, 5);
  const first = history?.first;
  const weak = [...new Set(reviews.filter(r => authoring || !r.draft).map(r => r.skill))].slice(0, 4);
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
  const metrics = [
    ['Bài đã đánh dấu học xong', String(lessons.filter(l => l.completed).length)],
    ['Đúng lần đầu', first && first.total >= 20 ? `${Math.round(100 * first.correct / first.total)}%` : 'Chưa đủ mẫu'],
    ['Lỗi đến hạn ôn', String(reviews.filter(r => authoring || !r.draft).length)],
  ];
  if (catalog.status !== 'study' && catalog.mocks.length) {
    metrics.push(['Đề thi sẵn sàng', String(catalog.mocks.filter(e => e.ready).length)]);
  }
  return <>
    <PageHeader title="Trang chủ" description="Theo dõi buổi học và chọn kỹ năng cần luyện hôm nay." />
    <section className="relative isolate overflow-hidden rounded-2xl bg-navy p-6 text-white sm:p-9">
      <div aria-hidden="true" className="absolute -top-23 -right-10 -z-10 hidden size-85 rounded-full border-36 border-[#27466f] sm:block" />
      <div aria-hidden="true" className="absolute top-28 -right-24 -z-10 hidden size-70 rounded-full border-26 border-[#23416a] lg:block" />
      <div className="max-w-xl">
        <p className="mb-3 inline-flex items-center gap-2 rounded-full border border-[#7088ab] px-3 py-1 text-xs font-semibold text-[#e0edff]">
          <Target size={14} aria-hidden="true" /> Lộ trình 30 ngày · Ngày {day}
        </p>
        <h2 className="text-3xl leading-tight font-bold tracking-tight sm:text-4xl">Buổi học hôm nay</h2>
        <p className="mt-3 max-w-md text-[#dbe8f9]">{active
          ? 'Mở lại phiên đang làm với các đáp án đã lưu.'
          : catalog.status === 'study' ? 'Chọn một bài trong giáo trình và ôn lại bằng ví dụ song ngữ.'
          : nodes.length ? 'Chọn một bài trong giáo trình hoặc kiểm tra kỹ năng để xác định phần cần ôn.'
            : 'Bắt đầu bằng ví dụ phân tích câu hoặc xem bài mẫu TOEIC để xác định phần cần ôn.'}</p>
        <div className="mt-6 flex flex-wrap gap-3">
          <Link to={active ? `/${active.exam ? 'exam' : 'session'}/${active.id}` : nodes.length ? '/learn' : '/structure?mode=structure-study'}
            className="inline-flex min-h-11 items-center gap-2 rounded-lg bg-white px-4 font-semibold text-navy hover:bg-[#e8f1fe]">
            {active ? 'Tiếp tục buổi học' : nodes.length ? 'Mở giáo trình' : 'Phân tích một câu'}<ArrowRight size={17} aria-hidden="true" />
          </Link>
          <Link to={catalog.skills.length ? '/tests?mode=mixed-test' : '/sources'} className="inline-flex min-h-11 items-center rounded-lg border border-[#8299ba] px-4 font-semibold hover:bg-[#27466f]">
            {catalog.skills.length ? study ? 'Tự kiểm tra' : 'Kiểm tra chẩn đoán' : 'Xem tài liệu luyện TOEIC'}
          </Link>
        </div>
      </div>
    </section>
    <dl className="mt-5 grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
      {metrics.map(([label, value]) => <div className={`${card} p-4`} key={label}>
        <dt className="text-sm text-muted">{label}</dt><dd className="mt-2 text-xl font-bold">{value}</dd>
      </div>)}
    </dl>
    {catalog.status === 'study' && <section className={`${card} mt-5 p-5`} aria-labelledby="project-progress">
      <h2 id="project-progress" className="mb-3 text-lg font-bold">Tiến độ nội dung</h2>
      <dl className="grid gap-3 sm:grid-cols-3">
        <div><dt className="font-semibold">Giáo trình</dt>
          <dd>{nodes.filter(node => node.hasLesson).length} bài đã mở trên web</dd>
          <TextLink to="/learn/3.5">Xem bài 3.5 Quá khứ đơn</TextLink>
        </div>
        <div><dt className="font-semibold">Luyện tập theo chương</dt>
          <dd>{catalog.skills.reduce((sum, skill) => sum + (skill.studyPractice ?? 0), 0)} câu luyện ·{' '}
            {catalog.skills.reduce((sum, skill) => sum + (skill.studyCheck ?? 0), 0)} câu tự kiểm tra</dd>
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
    <div className="mt-8 grid gap-4 xl:grid-cols-2">
      <section className={`${card} p-5`}><h2 className="flex items-center gap-2 text-lg font-bold"><Repeat2 size={19} aria-hidden="true" /> Cần ôn lại</h2>
        {weak.length ? <ul className="mt-3 space-y-2">{weak.map(id => <li key={id}>
          <Link className="font-medium text-brand hover:underline" to={`/review?skill=${id}`}>{catalog.skills.find(s => s.id === id)?.title ?? id}</Link>
        </li>)}</ul> : <p className="mt-3 text-sm text-muted">Chưa có lỗi đến hạn.</p>}
        <TextLink to="/review">Mở sổ lỗi</TextLink>
      </section>
      <section className={`${card} p-5`}><h2 className="text-lg font-bold">Kết quả gần đây</h2>
        {recent.length ? <ul className="mt-3 divide-y divide-line">{recent.map(a => <li key={a.id} className="py-2">
          <Link to={`/results/${a.id}`} className="text-brand hover:underline">
            {new Date(a.updatedAt).toLocaleDateString('vi-VN')} · {Object.values(a.results).filter(r => r.correct).length}/{a.questions.length}{a.draft ? ' · Nháp' : ''}
          </Link>
        </li>)}</ul> : <p className="mt-3 text-sm text-muted">Chưa có phiên đã hoàn thành.</p>}
        <TextLink to="/progress">Xem lịch sử</TextLink>
      </section>
    </div>
  </>;
}
