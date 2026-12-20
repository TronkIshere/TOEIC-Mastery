import { Award, BookOpenCheck, Brain, Check, Crown, Crosshair, Flame, Sprout, Trophy, Zap } from 'lucide-react';
import { card } from './common/ui';

type Milestones = {
  learned: number; days: number; answered: number; mastered: number; chapters: number; chapterGoal: number;
  bestRun: number; exams: number; examGoal: number; completed: number; goal: number;
};

export function Achievements({ stats }: { stats: Milestones }) {
  const badges = [
    { title: 'Khởi đầu', Icon: Sprout, value: stats.learned, goal: 1, unit: 'bài đã học' },
    { title: 'Chăm chỉ', Icon: Flame, value: stats.days, goal: 7, unit: 'ngày liên tiếp' },
    { title: 'Bứt phá', Icon: Zap, value: stats.answered, goal: 1000, unit: 'câu đã làm' },
    { title: 'Trí nhớ tốt', Icon: Brain, value: stats.mastered, goal: 500, unit: 'từ đã thuộc' },
    { title: 'Bậc thầy ngữ pháp', Icon: BookOpenCheck, value: stats.chapters, goal: stats.chapterGoal, unit: 'chương' },
    { title: 'Chính xác', Icon: Crosshair, value: stats.bestRun, goal: 100, unit: 'câu đúng liên tiếp' },
    { title: 'Chinh phục TOEIC', Icon: Trophy, value: stats.exams, goal: stats.examGoal, unit: 'đề làm đủ câu' },
    { title: 'Hoàn thành toàn bộ', Icon: Crown, value: stats.completed, goal: stats.goal, unit: 'mục' },
  ].filter(b => b.goal > 0);
  const count = badges.filter(b => b.value >= b.goal).length;
  return <section className={`${card} mt-5 p-4 sm:p-5`} aria-labelledby="awards">
    <div className="mb-4 flex items-center justify-between gap-2">
      <h2 id="awards" className="flex items-center gap-2 text-lg font-bold"><Award aria-hidden="true" size={21} />Huy hiệu học tập</h2>
      <span className="rounded-full bg-tint px-3 py-1 text-sm font-bold text-brand">{count}/{badges.length}</span>
    </div>
    <ul className="grid grid-cols-2 gap-3 xl:grid-cols-4">
      {badges.map(({ title, Icon, value, goal, unit }) => {
        const unlocked = value >= goal;
        return <li key={title} className={`relative flex min-w-0 flex-col items-center gap-2 rounded-xl border p-3 text-center sm:flex-row sm:text-left ${
          unlocked ? 'border-amber-400/50 bg-amber-400/10' : 'border-line bg-canvas'}`}>
          <span className={`grid size-11 shrink-0 place-items-center rounded-full ${unlocked
            ? 'pop bg-gradient-to-br from-yellow-200 to-amber-400 text-amber-950 shadow-sm' : 'border border-line bg-panel text-muted'}`}>
            <Icon size={23} aria-hidden="true" />
          </span>
          <div className="text-sm"><strong>{title}</strong>
            <p className="mt-1 text-xs text-muted">{Math.min(value, goal).toLocaleString('vi-VN')}/{goal.toLocaleString('vi-VN')} {unit}</p>
            {unlocked && <span className="inline-flex items-center gap-1 text-xs font-semibold text-good"><Check size={13} />Đã đạt</span>}
          </div>
        </li>;
      })}
    </ul>
    <p className="mt-3 text-xs leading-relaxed text-muted">Chuỗi ngày và chuỗi câu đúng tính theo kỷ lục đã lưu. Chuỗi câu đúng chỉ tính lần trả lời đầu tiên của từng câu tự học. Các mốc khác theo tiến độ hiện tại.</p>
  </section>;
}
