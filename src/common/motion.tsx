import { useEffect, useRef, useState, type CSSProperties } from 'react';
import { Award, Trophy } from 'lucide-react';

const listeners = new WeakMap<Element, (visible: boolean) => void>();
let observer: IntersectionObserver | undefined;

function observe(element: HTMLElement, update: (visible: boolean) => void) {
  if (!window.IntersectionObserver) {
    update(true);
    return;
  }
  observer ??= new IntersectionObserver(entries => {
    for (const entry of entries) {
      // The shortest columns sit at the bottom of the plot. Wait until their baseline is visible.
      const threshold = entry.target.classList.contains('activity-plot') ? 0.85 : 0.2;
      if (!entry.isIntersecting) listeners.get(entry.target)?.(false);
      else if (entry.intersectionRatio >= threshold) listeners.get(entry.target)?.(true);
    }
  }, { threshold: [0, 0.2, 0.85] });
  listeners.set(element, update);
  observer.observe(element);
  return () => {
    observer?.unobserve(element);
    listeners.delete(element);
  };
}

export function revealOnScroll(element: HTMLElement | null) {
  if (element) return observe(element, visible => element.toggleAttribute('data-reveal', visible));
}

const number = new Intl.NumberFormat('vi-VN');
const decimal = new Intl.NumberFormat('vi-VN', { minimumFractionDigits: 3, maximumFractionDigits: 3 });

export function CountUp({ value, from = 0, fractional = false, active: controlled }: {
  value: number; from?: number; fractional?: boolean; active?: boolean;
}) {
  const format = fractional ? decimal : number;
  const ref = useRef<HTMLSpanElement>(null);
  const [inView, setInView] = useState(false);
  const active = controlled ?? inView;
  useEffect(() => {
    if (controlled === undefined && ref.current) return observe(ref.current, setInView);
  }, [controlled]);
  useEffect(() => {
    const el = ref.current;
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)');
    if (!el || !active || !value || reduced.matches || document.documentElement.dataset.motion !== 'on') return;
    const start = performance.now();
    const initial = from < value ? from : 0;
    const counter = el.lastElementChild as HTMLElement;
    let id: number;
    function frame(now: number) {
      const t = reduced.matches || document.documentElement.dataset.motion !== 'on' ? 1 : Math.min(1, Math.max(0, now - start - 160) / 1050);
      const current = initial + (value - initial) * t * t * (3 - 2 * t);
      counter.dataset.rolling = format.format(fractional ? current : Math.round(current));
      if (t < 1) id = requestAnimationFrame(frame);
      else delete counter.dataset.rolling;
    }
    id = requestAnimationFrame(frame);
    return () => { cancelAnimationFrame(id); delete counter.dataset.rolling; };
  }, [value, from, active, format, fractional]);
  return <span ref={ref} className="counter relative inline-block tabular-nums">
    <span>{format.format(value)}</span><span aria-hidden="true" className="rolling" />
  </span>;
}

export function Confetti() {
  return <span aria-hidden="true" className="confetti pointer-events-none absolute inset-0 overflow-hidden">
    {Array.from({ length: 20 }, (_, i) => <i key={i} style={{
      left: `${i * 5 + 2}%`, background: ['#fbbf24', '#38bdf8', '#a78bfa', '#34d399'][i % 4],
      '--drift': `${i % 2 ? -24 : 20}px`, animationDelay: `${i * 83 % 470}ms`,
    } as CSSProperties} />)}
  </span>;
}

export function useReward() {
  const [reward, setReward] = useState<{ message: string; milestone: boolean; id: number }>();
  useEffect(() => {
    if (!reward) return;
    const timer = setTimeout(() => setReward(undefined), 2400);
    return () => clearTimeout(timer);
  }, [reward]);
  function announce(message: string, milestone = false) {
    setReward(current => ({ message, milestone, id: (current?.id ?? 0) + 1 }));
  }
  const notice = reward && <div key={reward.id} role="status" className={`${reward.milestone ? 'arrive' : 'delta'} pointer-events-none fixed inset-x-4 bottom-8 z-40 mx-auto flex w-fit max-w-[90%] items-center gap-2 overflow-hidden rounded-xl bg-navy px-4 py-3 text-sm font-semibold text-white shadow-lg`}>
    {reward.milestone && <><Confetti /><Trophy aria-hidden="true" className="pop text-amber-300" size={20} /></>}
    <span className="relative">{reward.message}</span>
  </div>;
  return { announce, notice };
}

export function ScoreMedal({ correct, total, record = false }: { correct: number; total: number; record?: boolean }) {
  const ratio = total ? correct / total : 0;
  const perfect = ratio === 1;
  const Icon = perfect ? Trophy : Award;
  return <div className="arrive relative flex items-center gap-3 overflow-hidden rounded-xl border border-line bg-panel p-4">
    {perfect && <Confetti />}
    <div className="reveal relative grid size-16 shrink-0 place-items-center">
      <svg aria-hidden="true" className="absolute inset-0 size-full -rotate-90" viewBox="0 0 72 72" fill="none" strokeWidth="6">
        <circle cx="36" cy="36" r="32" stroke="var(--color-line)" />
        <circle className="draw" cx="36" cy="36" r="32" pathLength={100} strokeDasharray={`${ratio * 100} 100`}
          stroke={ratio >= .8 ? 'var(--color-good)' : 'var(--color-brand)'} />
      </svg>
      <strong className="text-sm">{Math.floor(100 * correct / Math.max(total, 1))}%</strong>
    </div>
    <div className="relative">
      {record && <strong className="block text-sm text-good">Kỷ lục mới</strong>}
      <p className="font-bold">{perfect ? 'Chính xác tuyệt đối!' : ratio >= .8 ? 'Làm tốt lắm!' :
        ratio >= .5 ? 'Bạn đã đi đúng hướng' : 'Thử lại sau khi xem lời giải nhé'}</p>
      <p className="text-sm text-muted">{perfect ? 'Bạn đã trả lời đúng tất cả các câu.' : `Ôn lại ${total - correct} câu chưa đúng để củng cố kiến thức.`}</p>
    </div>
    {ratio >= .8 && <Icon aria-hidden="true" size={36} className="pop ml-auto shrink-0 text-amber-500" />}
  </div>;
}
