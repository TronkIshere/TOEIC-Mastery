import { useState } from 'react';
import { ArrowRight, Award, BookOpenCheck, Brain, Check, Crown, Crosshair, Flame, Sprout, Trophy, Zap } from 'lucide-react';
import { revealOnScroll } from './common/motion';
import { Link } from './common/navigation';
import { ProgressBar } from './common/progress-meters';
import { card } from './common/ui';
import type { achievements } from './milestones';

const icons = {
  lessons: Sprout, streak: Flame, questions: Zap, words: Brain,
  chapters: BookOpenCheck, accuracy: Crosshair, exams: Trophy, mastery: Crown,
};
const medals = [
  'from-orange-200 to-orange-400', 'from-slate-100 to-slate-400',
  'from-yellow-200 to-amber-400', 'from-cyan-100 to-teal-400',
];
const filters = { featured: 'Nổi bật', earned: 'Đã đạt', pending: 'Chưa đạt', all: 'Tất cả' } as const;
const format = (value: number) => value.toLocaleString('vi-VN');

export function Achievements({ awards }: { awards: ReturnType<typeof achievements> }) {
  const [filter, setFilter] = useState<keyof typeof filters>('featured');
  const { next, earned, all } = awards;
  return <section className={`${card} mt-5 p-4 sm:p-5`} aria-labelledby="awards">
    <div className="flex flex-wrap items-center justify-between gap-2">
      <h2 id="awards" className="flex items-center gap-2 text-lg font-bold"><Award aria-hidden="true" size={21} />Huy hiệu học tập</h2>
      <span className="rounded-full bg-tint px-3 py-1 text-sm font-bold text-brand">{earned.length}/{all.length} thành tựu</span>
    </div>
    <div ref={revealOnScroll} className="scroll-in my-4 flex flex-wrap items-center justify-between gap-3 rounded-xl bg-navy px-4 py-3 text-white">
      {next ? <>
        <div className="grow">
          <p className="text-xs font-bold uppercase tracking-wider text-teal-200">Mốc gần nhất</p>
          <p className="my-1 font-bold">{next.title} <span className="text-sm font-normal text-blue-100">· {format(next.value)}/{format(next.goal)} {next.unit}</span></p>
          <ProgressBar label={`Mốc gần nhất · ${next.title}`} value={next.value} total={next.goal} color="bg-teal-300" compact />
        </div>
        {next.to !== '/' && <Link to={next.to} className="inline-flex min-h-10 items-center gap-2 rounded-lg bg-teal-300 px-3 text-sm font-bold text-navy hover:bg-teal-200">
          Học tiếp <ArrowRight size={16} aria-hidden="true" />
        </Link>}
      </> : <p className="font-semibold">Bạn đã mở khóa toàn bộ huy hiệu!</p>}
    </div>
    <div role="group" aria-label="Lọc thành tựu" className="mb-4 flex flex-wrap gap-2">
      {(Object.keys(filters) as (keyof typeof filters)[]).map(key =>
        <button key={key} type="button" aria-pressed={filter === key} onClick={() => setFilter(key)}
          className="min-h-10 rounded-lg border border-line px-3 text-sm font-semibold hover:bg-tint aria-pressed:border-brand aria-pressed:bg-tint aria-pressed:text-brand">
          {filters[key]} · {awards[key].length}
        </button>)}
    </div>
    {!awards[filter].length && <p role="status" className="text-sm text-muted">
      {next ? 'Bạn chưa đạt huy hiệu nào. Hãy thử mốc gần nhất ở trên.' : 'Bạn đã đạt tất cả các mốc.'}
    </p>}
    <ul className="grid grid-cols-2 gap-3 xl:grid-cols-4">
      {awards[filter].map(({ title, group, tier, value, goal, unit, earned }) => {
        const Icon = icons[group];
        return <li ref={revealOnScroll} key={title} className={`scroll-in flex min-w-0 flex-col items-center gap-2 rounded-xl border p-3 text-center sm:flex-row sm:text-left ${
          earned ? 'border-amber-400/50 bg-amber-400/10' : 'border-line bg-canvas'}`}>
          <span className={`grid size-11 shrink-0 place-items-center rounded-full ${earned
            ? `medal bg-gradient-to-br ${medals[tier - 1]} text-navy shadow-sm` : 'border border-line bg-panel text-muted'}`}>
            <Icon size={23} aria-hidden="true" />
          </span>
          <div className="w-full min-w-0 text-sm"><strong>{title}</strong>
            <p className="mt-1 text-xs text-muted">{format(Math.min(value, goal))}/{format(goal)} {unit}</p>
            {earned ? <span className="inline-flex items-center gap-1 text-xs font-semibold text-good"><Check aria-hidden="true" size={13} />Đã đạt</span>
              : <ProgressBar label={title} value={value} total={goal} color="bg-brand" compact />}
          </div>
        </li>;
      })}
    </ul>
    <p className="mt-3 text-xs leading-relaxed text-muted">Mục Nổi bật hiển thị mốc cao nhất đã đạt hoặc mốc đầu tiên của từng nhóm. Các chuỗi dùng kỷ lục đã lưu. Chuỗi câu đúng chỉ tính lần trả lời đầu tiên của mỗi câu tự học. Các mốc khác dựa trên tiến độ hiện tại.</p>
  </section>;
}
