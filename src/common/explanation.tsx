import { reviewCode } from './review';
import type { ReactNode } from 'react';
import { Link } from './navigation';
import { Check } from 'lucide-react';
import { assetUrl } from '../content';
import type { Answer, Question, Stimulus } from '../content';
import { hasResponse } from '../storage';
import type { Grade } from '../storage';
import { Shelf } from '../study-shelf';
import { card, DataTable } from './ui';

export function Passage({ stimulus, answer }: { stimulus?: Stimulus; answer?: Answer }) {
  if (!stimulus?.documents?.length) return null;
  return <section className={`${card} min-w-0 space-y-3 self-start p-4`} aria-label="Tài liệu đọc">
    {stimulus.documents.map((doc, index) => {
      const fragments = answer?.documentEvidence ? answer.documentEvidence[doc.id] ?? []
        : answer?.evidence ? [answer.evidence] : [];
      const lower = doc.text.toLowerCase();
      const ranges = fragments.map(fragment => ({ start: lower.indexOf(fragment.toLowerCase()), length: fragment.length }))
        .filter(range => range.start >= 0).sort((a, b) => a.start - b.start || b.length - a.length);
      const marked: ReactNode[] = [];
      let cursor = 0;
      for (const range of ranges) {
        const end = range.start + range.length;
        if (end <= cursor) continue;
        const start = Math.max(cursor, range.start);
        marked.push(doc.text.slice(cursor, start), <mark className="bg-tint text-ink" key={start}>{doc.text.slice(start, end)}</mark>);
        cursor = end;
      }
      return <details key={doc.id} open={index === 0 || marked.length > 0}>
        <summary className="min-h-11 font-bold text-brand">{doc.id} · {doc.title}</summary>
        <p className="whitespace-pre-wrap break-words leading-relaxed [[data-reading=serif]_&]:font-serif" lang="en">
          {marked}{doc.text.slice(cursor)}
        </p>
      </details>;
    })}
  </section>;
}

export function QuestionVisual({ stimulus, source, photoLabel }: { stimulus?: Stimulus; source?: string; photoLabel?: string }) {
  if (stimulus?.objects) return <Shelf objects={stimulus.objects} />;
  if (stimulus?.visualTable && !photoLabel) {
    const { title, headers, rows } = stimulus.visualTable;
    return <div className="mb-4"><DataTable caption={title} headers={headers} rows={rows} showCaption lang="en" /></div>;
  }
  if (stimulus?.visual?.startsWith('study/photos/part-1-scenes/')) {
    return <figure className="mb-4">
      <img className="max-h-[48vh] max-w-full rounded-lg object-contain" src={assetUrl(stimulus.visual)}
        alt={photoLabel ?? 'Ảnh cho bài nghe Part 1'} />
      <figcaption className="mt-1 text-xs text-muted">
        <a href={assetUrl('study/photos/part-1-scenes/credits.txt')} target="_blank" rel="noreferrer" className="underline">
          Nguồn và giấy phép ảnh · {stimulus.visual.split('/').pop()}
        </a>
      </figcaption>
    </figure>;
  }
  return stimulus?.visual ? <img className="mb-4 h-auto max-w-full rounded-lg"
    src={source ?? assetUrl(stimulus.visual)}
    alt={photoLabel ?? stimulus.visualDescription ?? 'Đồ họa của nhóm câu'} /> : null;
}

export function Explanation({ q, grade, feedback }: { q: Question; grade: Grade; feedback?: boolean }) {
  const selected = q.options.find(o => o.id === grade.selected);
  const answer = grade.answer;
  const code = reviewCode(q.id, answer.errorCode);
  return <section className={`${card} space-y-3 p-5 ${feedback ? 'arrive' : ''}`} aria-label="Lời giải">
    <h2 tabIndex={-1} className={`font-bold ${grade.correct ? 'text-good' : hasResponse(grade) ? 'text-bad' : 'text-ink'}`}>
      {feedback && grade.correct && <Check className="tick mr-2 inline" size={20} aria-hidden="true" />}
      {grade.correct ? 'Đúng' : hasResponse(grade) ? 'Chưa đúng' : 'Bỏ trống'}
      {q.roleTask ? ` · ${Object.values(grade.spanResults ?? {}).filter(Boolean).length}/${q.roleTask.spans.length} cụm đúng` : ` · Đáp án ${answer.answerId}`}
    </h2>
    {q.roleTask ? <ul className="space-y-1">{q.roleTask.spans.map(span =>
      <li key={span.id}><span lang="en" className="font-semibold">{span.text}</span> · {q.roleTask!.roles.find(role =>
        role.id === grade.judgedRubric?.[span.id])?.text} · {grade.spanResults?.[span.id] ? 'Đúng' :
          `Bạn chọn ${q.roleTask!.roles.find(role => role.id === grade.spanResponses?.[span.id])?.text ?? 'bỏ trống'}`}</li>
    )}</ul> : selected && !grade.correct && <p>Bạn chọn {selected.id}. {answer.rationale[selected.id]}</p>}
    <p>{answer.correctReasonVi}</p>
    {code && <p className="text-sm">{grade.correct ? 'Mã phân loại' : 'Mã lỗi'}{' '}
      <code className="break-all rounded bg-canvas px-2 py-1 font-semibold text-brand">{code}</code>
    </p>}
    {answer.sentenceTranslationVi && <div className="rounded-lg bg-canvas p-3">
      <h3 className="font-semibold">{answer.explanationSource === 'assisted' ? 'Bản dịch tham khảo' : 'Bản dịch'}</h3>
      <p className="mt-1 whitespace-pre-line">{answer.sentenceTranslationVi}</p>
    </div>}
    {answer.documentEvidence ? <ul className="space-y-1">{Object.entries(answer.documentEvidence).map(([id, excerpts]) =>
      <li key={id}><strong>Dẫn chứng · Tài liệu {id}</strong> <span lang="en">{excerpts.join(' … ')}</span></li>)}</ul>
      : answer.evidence && <p><strong>Dẫn chứng</strong> <span lang="en">{answer.evidence}</span></p>}
    <div className="space-y-2 border-l-2 border-brand pl-3">
      <p><strong>Mẹo nhận biết</strong> {answer.recognitionTipVi}</p>
      {answer.contrastVi && <p><strong>Ví dụ đối chiếu</strong> {answer.contrastVi}</p>}
    </div>
    {!!answer.transcript?.length && <details><summary className="min-h-10 py-2 font-semibold text-brand">Kịch bản nghe</summary>
      <ul lang="en" className="space-y-1">{answer.transcript.map((line, i) => <li key={i}>{line.speaker}. {line.text}</li>)}</ul>
    </details>}
    {!q.roleTask && <details><summary className="min-h-10 py-2 font-semibold text-brand">Phân tích từng lựa chọn</summary>
      <ul className="space-y-2 text-sm">{q.options.map(o => <li key={o.id}><strong>{o.id}.</strong> {answer.rationale[o.id]}</li>)}</ul>
    </details>}
    <details><summary className="min-h-10 py-2 font-semibold text-brand">Quy tắc và cách nhận biết</summary>
      <p>{answer.ruleVi}</p>
      <div className="mt-2 flex flex-wrap gap-3">{q.nodeIds.map((id, i) => <Link key={id} className="text-brand underline" to={`/learn/${id}`}>Mở mục lý thuyết {i + 1}</Link>)}</div>
    </details>
  </section>;
}
