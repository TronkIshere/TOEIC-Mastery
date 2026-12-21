import { useState } from 'react';
import { ChartColumn, ChartLine } from 'lucide-react';
import type { activityWindow } from '../learning-stats';
import { useChartMotion } from './motion';
import { card } from './ui';

type Days = ReturnType<typeof activityWindow>['days'];

export function ActivityChart({ days, onPeriodChange, showTrend }: {
  days: Days; onPeriodChange: (period: number) => void; showTrend?: boolean;
}) {
  const [selectedDay, setSelectedDay] = useState<number>();
  const [trend, setTrend] = useState(false);
  const period = days.length;
  const { ref, active, run, replay, timing } = useChartMotion();
  const plotKey = `${period}-${trend}-${run}`;
  const today = days[period - 1];
  const selected = days.find(d => d.day === selectedDay) ?? today;
  // Scale to the selected period. The daily target has its own progress bar.
  const step = Math.max(1, Math.ceil(Math.max(...days.map(d => d.total)) / 3));
  const peak = 3 * step;
  const ticks = trend ? [100, 75, 50, 25, 0] : [peak, step * 2, step, 0];
  const total = days.reduce((sum, d) => sum + d.total, 0);
  const correct = days.reduce((sum, d) => sum + d.correct, 0);
  return <section className={`${card} flex min-w-0 flex-col justify-between p-5`} aria-labelledby="activity">
    <div className="flex flex-wrap items-center justify-between gap-2">
      <h2 id="activity" className="text-lg font-bold">Nhịp học của bạn</h2>
      <div className="flex rounded-lg bg-canvas p-1">
        {[7,14].map(n => <button key={n} aria-pressed={period === n} onClick={() => { onPeriodChange(n); setSelectedDay(undefined); }}
          className={`min-h-9 rounded-md px-3 text-sm font-semibold ${period === n ? 'bg-brand-solid text-white' : 'text-muted'}`}>{n} ngày</button>)}
      </div>
    </div>
    {showTrend && <div className="mt-2 flex gap-4 border-b border-line text-sm">
      {[{ label: 'Số câu', Icon: ChartColumn }, { label: 'Tỷ lệ đúng', Icon: ChartLine }].map(({ label, Icon }, index) =>
        <button key={label} aria-pressed={trend === Boolean(index)} onClick={() => setTrend(Boolean(index))}
          className={`flex min-h-10 items-center gap-1.5 border-b-2 font-semibold ${trend === Boolean(index) ? 'border-brand text-brand' : 'border-transparent text-muted'}`}>
          <Icon size={16} aria-hidden="true" />{label}
        </button>)}
    </div>}
    <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-sm text-muted">
      <span><strong className="text-xl text-ink">{total}</strong> câu đã làm</span>
      <span className="flex items-center gap-1.5"><i className="size-2.5 rounded-sm bg-brand" />{correct} đúng</span>
      <span className="flex items-center gap-1.5"><i className="size-2.5 rounded-sm bg-orange-400" />{total - correct} sai</span>
    </div>
    <div ref={ref} style={timing.style} data-reveal={active ? '' : undefined} className="activity-plot relative mt-4 ml-9 flex">
      <div key={plotKey} aria-hidden="true" className="absolute inset-x-0 top-0 flex h-32 flex-col justify-between">
        {ticks.map(tick => <div key={tick} className="relative">
          <div className="trace border-t border-dashed border-line" />
          <span className="absolute -left-10 top-0 -translate-y-1/2 text-xs tabular-nums text-muted">{tick}{trend && '%'}</span>
        </div>)}
      </div>
      {trend && <svg key={`trend-${plotKey}`} aria-hidden="true" className="trace absolute inset-x-0 top-0 h-32 w-full text-brand" viewBox={`0 0 ${period} 100`} preserveAspectRatio="none">
        {days.map(({day, correct, total}, i) => {
          const prev = days[i - 1];
          return total && prev?.total ? <line key={day} x1={i - 0.5} x2={i + 0.5}
            y1={100 - 100 * prev.correct / prev.total} y2={100 - 100 * correct / total}
            stroke="currentColor" strokeWidth="2.5" vectorEffect="non-scaling-stroke" /> : null;
        })}
      </svg>}
      {days.map(({day, correct, total}, i) => {
        const date = new Date(day);
        const label = period === 7 ? ['CN','T2','T3','T4','T5','T6','T7'][date.getDay()] : date.getDate();
        return <button key={day} onClick={() => { setSelectedDay(day); replay(); }} aria-pressed={day === selected.day}
          aria-label={`${date.toLocaleDateString('vi-VN')}, đúng ${correct} trên ${total} câu`}
          className="relative flex min-w-0 flex-1 flex-col items-center gap-2 rounded-md hover:bg-brand/5">
          {trend ? <span key={plotKey} className="relative h-32 w-full">
            {total > 0 && <span style={{ bottom: `${100 * correct / total}%`, animationDelay: `${i * 900 * timing.scale / period}ms` }}
              className={`trend-dot absolute left-1/2 size-3 -translate-x-1/2 translate-y-1/2 rounded-full border-2 border-panel bg-brand ${day === selected.day ? 'ring-2 ring-brand' : ''}`} />}
          </span> : <span key={plotKey} className="flex h-32 w-3/5 max-w-10 flex-col justify-end">
            <span style={{ height: `${100 * total / peak}%`, animationDelay: `${(120 + i * 360 / period) * timing.scale}ms` }} className="activity-bar flex min-h-1 flex-col justify-end overflow-hidden rounded-t-md bg-line">
              <span style={{ height: `${100 * (total - correct) / (total || 1)}%` }} className="bg-orange-400" />
              <span style={{ height: `${100 * correct / (total || 1)}%` }} className="bg-brand" />
            </span>
          </span>}
          <span className={`text-xs ${day === selected.day ? 'font-bold text-brand underline underline-offset-4' : 'text-muted'}`}>{label}</span>
        </button>;
      })}
    </div>
    <p aria-live="polite" className="mt-4 text-sm text-muted">{selected.day === today.day ? 'Hôm nay' : new Date(selected.day).toLocaleDateString('vi-VN')} · {selected.total
      ? `${selected.correct}/${selected.total} câu đúng · ${Math.round(100 * selected.correct / selected.total)}%`
      : 'Chưa có câu đã chấm'}</p>
    {!total && !showTrend && <p className="mt-1 text-sm text-muted">
      Biểu đồ đếm câu chuyên đề đã chấm. Bài học đã đánh dấu được tính riêng trong Tiến độ nội dung.
    </p>}
  </section>;
}
