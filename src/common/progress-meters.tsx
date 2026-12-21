import { ReplayChart } from './motion';
import { Link } from './navigation';
import { progressPercent, type LessonGroup } from '../learning-stats';

export function ProgressBar({ value, total, color, label, compact = false }: {
  value: number; total: number; color: string; label?: string; compact?: boolean;
}) {
  const width = total ? Math.min(100, 100 * value / total) : 0;
  const track = <span aria-hidden="true" className={`bar-track block overflow-hidden rounded-full bg-line ${compact ? 'h-1.5' : 'h-2'}`}>
    <span className={`meter-fill block h-full rounded-full ${color}`} style={{ width: `${width}%`, minWidth: width ? 2 : 0 }} />
  </span>;
  if (!label) return <span className="mt-2 block">{track}</span>;
  return <ReplayChart label={label} className={`compact-meter rounded-full ${compact ? 'my-1.5' : 'mt-2'}`}>
    {track}
  </ReplayChart>;
}

export function LessonMeter({ row, label }: { row: LessonGroup; label?: string }) {
  return <div className="min-w-0 text-sm tabular-nums">
    <div className="flex flex-wrap items-center justify-between gap-x-2">
      <span className="font-semibold">Đã học {row.learned}/{row.total} bài</span>
      <span className="text-xs text-muted">{progressPercent(row.learned, row.total)}</span>
      <span className={row.left ? 'text-muted' : 'font-semibold text-good'}>
        {row.left ? `Chưa học ${row.left} bài` : 'Đã hoàn thành'}
      </span>
    </div>
    <ProgressBar label={label} value={row.learned} total={row.total} color={row.left ? 'bg-sky-500' : 'bg-good'} />
  </div>;
}

export function VocabularyMeter({ total, known, nodeId, label }: { total: number; known: number; nodeId?: string; label?: string }) {
  const learned = `Đã thuộc ${known.toLocaleString('vi-VN')}/${total.toLocaleString('vi-VN')}`;
  const remaining = `Chưa thuộc ${(total - known).toLocaleString('vi-VN')}`;
  const url = `/vocabulary?node=${nodeId}`;
  return <div className="min-w-0 text-sm tabular-nums">
    <div className="flex flex-wrap justify-between gap-x-2 gap-y-1">
      {nodeId && known > 0
        ? <Link className="font-semibold text-brand hover:underline" to={`${url}&mastery=mastered`}>{learned}</Link>
        : <span className="font-semibold">{learned}</span>}
      <span className="text-xs font-semibold text-muted">{progressPercent(known, total)}</span>
      {nodeId && known < total
        ? <Link className="font-semibold text-brand hover:underline" to={`${url}&mastery=unmastered`}>{remaining}</Link>
        : <span className="text-muted">{remaining}</span>}
    </div>
    <ProgressBar label={label} value={known} total={total} color="bg-violet-500" />
  </div>;
}
