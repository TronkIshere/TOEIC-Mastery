import { useEffect, useState } from 'react';
import { useRouter } from 'next/router';
import { Trophy, X } from 'lucide-react';
import type { StudyProps } from './app';
import { Confetti } from './common/motion';
import { onStudyChange } from './storage';
import { unlockedBy, type EarnedBadge } from './study-awards';

export function AchievementNotice({ catalog, nodes }: StudyProps) {
  const { pathname } = useRouter();
  const [queue, setQueue] = useState<EarnedBadge[]>([]);
  const badge = queue[0];
  const paused = pathname === '/exam';

  useEffect(() => {
    let active = true;
    const unsubscribe = onStudyChange(change => {
      unlockedBy(change, catalog, nodes).then(badges => {
        if (!active || !badges.length) return;
        setQueue(current => [...current, ...badges.filter(b => !current.some(item => item.title === b.title))]);
      }).catch(error => console.warn('Không thể cập nhật thông báo thành tựu.', error));
    });
    return () => { active = false; unsubscribe(); };
  }, [catalog, nodes]);

  useEffect(() => {
    if (!badge || paused) return;
    const timer = setTimeout(() => setQueue(current => current.slice(1)), 5500);
    return () => clearTimeout(timer);
  }, [badge, paused]);

  return <div className="pointer-events-none fixed inset-x-3 top-3 z-50 mx-auto max-w-sm sm:left-auto sm:right-5 sm:top-5 sm:w-96">
    {badge && !paused && <div key={badge.title}
      className="achievement-toast relative flex items-center gap-3 overflow-hidden rounded-2xl border border-blue-300/40 bg-navy p-3 text-white shadow-xl">
      <Confetti />
      <span className="pop grid size-12 shrink-0 place-items-center rounded-full bg-gradient-to-br from-yellow-100 to-amber-400 text-navy ring-4 ring-amber-300/15">
        <Trophy size={25} aria-hidden="true" />
      </span>
      <div role="status" aria-atomic="true" className="relative min-w-0 grow">
        <strong className="text-xs font-bold uppercase tracking-wider text-amber-200">Thành tựu mới!</strong>
        <p className="text-base font-bold">{badge.title}</p>
        <p className="text-sm text-blue-100">{badge.goal.toLocaleString('vi-VN')} {badge.unit}</p>
      </div>
      <button type="button" className="pointer-events-auto relative grid size-10 shrink-0 place-items-center self-start rounded-xl hover:bg-white/15"
        aria-label="Đóng thông báo thành tựu" onClick={() => setQueue(current => current.slice(1))}>
        <X size={18} aria-hidden="true" />
      </button>
    </div>}
  </div>;
}
