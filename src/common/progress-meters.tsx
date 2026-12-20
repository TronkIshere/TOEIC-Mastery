import { Link } from 'react-router-dom';
import { progressPercent, type LessonGroup } from '../learning-stats';

export function ProgressBar({ value, total, color, compact = false }: {
  value: number; total: number; color: string; compact?: boolean;
}) {
  const width = total ? Math.min(100, 100 * value / total) : 0;
  return <span aria-hidden="true" className={`block overflow-hidden rounded-full bg-line ${compact ? 'my-1.5 h-1.5' : 'mt-2 h-2'}`}>
    <span className={`meter-fill block h-full rounded-full ${color}`} style={{ width: `${width}%`, minWidth: width ? 2 : 0 }} />
  </span>;
}

export function LessonMeter({ row }: { row: LessonGroup }) {
  return <div className="min-w-0 text-sm tabular-nums">
    <div className="flex flex-wrap items-center justify-between gap-x-2">
      <span className="font-semibold">Đã học {row.learned}/{row.total} bài</span>
      <span className="text-xs text-muted">{progressPercent(row.learned, row.total)}</span>
      <span className={row.left ? 'text-muted' : 'font-semibold text-good'}>
        {row.left ? `Chưa học ${row.left} bài` : 'Đã hoàn thành'}
      </span>
    </div>
    <ProgressBar value={row.learned} total={row.total} color={row.left ? 'bg-sky-500' : 'bg-good'} />
  </div>;
}

export function VocabularyMeter({ total, known, nodeId }: { total: number; known: number; nodeId?: string }) {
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
    <ProgressBar value={known} total={total} color="bg-violet-500" />
  </div>;
}
