import { Link } from 'react-router-dom';
import { progressPercent } from './learning-stats';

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
    <div className="mt-2 h-2 overflow-hidden rounded-full bg-line" aria-hidden="true">
      <div className="h-full rounded-full bg-violet-500"
        style={{ width: total ? `${100 * known / total}%` : 0, minWidth: known ? 2 : 0 }} />
    </div>
  </div>;
}
