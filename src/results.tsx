import { useLoading } from './common/loading';
import { useState } from 'react';
import { Link, useRouteParams, useSearchParams } from './common/navigation';
import { useLiveQuery } from 'dexie-react-hooks';
import { authoring } from './content';
import { db, hasResponse } from './storage';
import type { Attempt } from './storage';
import { ScoreMedal } from './common/motion';
import { examScores } from './common/exam-format';
import type { HistoryEntry } from './common/history';
import { card, Empty, inputStyle, PageHeader, secondary } from './common/ui';
import { Explanation, Passage, QuestionVisual } from './common/explanation';

function ResultMedal({ attempt, correct }: { attempt: Attempt; correct: number }) {
  const record = useLiveQuery(async () => {
    if (!attempt.submittedAt || attempt.draft || attempt.integrityWarning || !correct) return false;
    const signature = (a: Pick<HistoryEntry, 'questions'>) => a.questions.map(q => q.skill).sort().join('|');
    const skills = signature(attempt);
    let best = -1;
    await db.history.where('submittedAt').below(attempt.submittedAt).each(other => {
      if (other.status !== 'completed' || other.draft || other.integrityWarning || other.version !== attempt.version ||
          other.mode !== attempt.mode || other.exam?.id !== attempt.exam?.id ||
          other.questions.length !== attempt.questions.length || signature(other) !== skills) return;
      best = Math.max(best, Object.values(other.results).filter(r => r.correct).length);
    });
    return best >= 0 && correct > best;
  }, [attempt.id, correct]);
  return <div className="mb-3"><ScoreMedal correct={correct} total={attempt.questions.length} record={record} /></div>;
}

export function Results() {
  const { attemptId } = useRouteParams();
  const [search] = useSearchParams();
  const attempt = useLiveQuery(() => db.attempts.get(attemptId ?? '').then(a => a ?? null), [attemptId]);
  const [filter, setFilter] = useState('all');
  useLoading(attempt === undefined);
  if (attempt === undefined) return null;
  if (!attempt || attempt.status !== 'completed' || (!authoring && attempt.draft)) return <Empty title="Chưa có kết quả cho phiên này"><Link className={secondary} to="/progress">Mở lịch sử</Link></Empty>;
  const scores = attempt.exam && examScores(attempt.questions, q => attempt.results[q.id].correct);
  const all = Object.values(attempt.results);
  const correct = all.filter(r => r.correct).length;
  const unanswered = all.filter(r => !hasResponse(r)).length;
  const structureScore = all.some(r => r.score !== undefined)
    ? all.reduce((sum, result) => sum + (result.score ?? Number(result.correct)), 0) : undefined;
  return <>
    <PageHeader title="Kết quả buổi học" description={attempt.draft ? 'Kết quả bản nháp chỉ dùng trong biên tập.' : 'Điểm thô của phiên.'} />
    {attempt.integrityWarning && <p role="status" className="mb-3 font-semibold text-warn">Phát hiện thay đổi đồng hồ trong phiên.</p>}
    <ResultMedal attempt={attempt} correct={correct} />
    <div className={`${card} mb-5 grid gap-3 p-5 sm:grid-cols-3`}>
      <p><strong className="block text-2xl">{correct}/{all.length}</strong> Đúng</p>
      <p><strong className="block text-2xl">{all.length - correct - unanswered}</strong> Sai</p>
      <p><strong className="block text-2xl">{unanswered}</strong> Bỏ trống</p>
    </div>
    {structureScore !== undefined && <p className="mb-5 text-sm text-muted">Điểm cấu trúc theo từng cụm {structureScore.toLocaleString('vi-VN')}/{all.length}</p>}
    {scores && <section className={`${card} mb-5 space-y-2 p-5`}>
      <h2 className="font-bold">Điểm thô theo phần và Part</h2>
      {Object.entries(scores.sections).map(([label, score]) => score.total > 0 &&
        <p key={label}>{label} {score.correct}/{score.total}</p>)}
      <ul className="flex flex-wrap gap-4">{Array.from(scores.parts, ([part, score]) =>
        <li key={part}>Part {part} · {score.correct}/{score.total}</li>)}</ul>
    </section>}
    <label className="mb-4 block max-w-xs text-sm font-semibold">Hiện lời giải
      <select className={`${inputStyle} mt-1`} value={filter} onChange={e => setFilter(e.target.value)}>
        <option value="all">Tất cả các câu</option><option value="wrong">Câu chưa đúng</option><option value="flagged">Câu đã đánh dấu</option>
      </select>
    </label>
    <div className="space-y-3">{attempt.questions.map((q, i) => {
      const grade = attempt.results[q.id];
      if (!grade || (filter === 'wrong' && grade.correct) || (filter === 'flagged' && !attempt.flags.includes(q.id))) return null;
      const stimulus = q.stimulusId ? attempt.stimuli[q.stimulusId] : undefined;
      return <details key={q.id} className={`${card} p-4`} open={search.get('question') === q.id}>
        <summary className="min-h-11 py-2 font-semibold"><span className="text-muted">Câu {i + 1} · </span><span lang="en">{q.stem}</span></summary>
        <div className="grid gap-3">
          <Passage stimulus={stimulus} answer={grade.answer} />
          <QuestionVisual stimulus={stimulus} />
          <Explanation q={q} grade={grade} />
        </div>
      </details>;
    })}</div>
  </>;
}
