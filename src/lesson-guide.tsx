import { useState } from 'react';
import { tenseFormula } from './tense-patterns';
import { Link } from './common/navigation';
import { assetUrl } from './content';
import type { LessonGuide, Node } from './content';
import { card, DataTable } from './common/ui';

export function focusLessonSection(id: string) {
  const section = document.getElementById(id);
  section?.focus({ preventScroll: true });
  section?.scrollIntoView({ block: 'start' });
}

export function StudyContents({ guide, node, nodes, onSource }: {
  guide: LessonGuide; node: Node; nodes: Node[]; onSource: () => void;
}) {
  return <aside className={`${card} p-4 2xl:sticky 2xl:top-24`} aria-label="Mục nhanh và tham chiếu">
    <nav aria-label="Mục học" className="flex flex-wrap gap-2 text-sm 2xl:flex-col 2xl:items-start">
      {[
        ['lesson-goal', 'Mục tiêu'],
        ...(tenseFormula(node.code) ? [['lesson-formulas', 'Công thức câu']] : []),
        ...(guide.sourceBlockId !== 'lesson-examples' ? [['lesson-theory', 'Lý thuyết']] : []),
        ['lesson-examples', 'Ví dụ đối chiếu'], ['lesson-trap', 'Phân tích lỗi'],
        ...(guide.audio ? [['lesson-audio', 'Nghe minh họa']] : []),
      ].map(([id, label]) => <button key={id} type="button" className="cursor-pointer rounded px-1 py-1 text-brand hover:underline"
        onClick={() => focusLessonSection(id)}>{label}</button>)}
    </nav>
    <div className="mt-3 border-t border-line pt-3 text-sm">
      <h2 className="font-semibold">{guide.status === 'study' ? 'Tham chiếu giáo trình' : 'Tham chiếu Word'}</h2>
      <button type="button" className="mt-1 cursor-pointer text-left text-brand underline"
        onClick={onSource}>{guide.status === 'study' ? 'Mục' : 'Nguồn Word'} · {node.code ?? node.title}</button>
      {guide.related.map(id => {
        const related = nodes.find(item => item.id === id);
        return related && <Link key={id} className="mt-2 block text-brand hover:underline" to={`/learn/${id}`}>{related.title}</Link>;
      })}
    </div>
  </aside>;
}

function Demonstration({ audio }: { audio: NonNullable<LessonGuide['audio']> }) {
  const [failed, setFailed] = useState(false);
  return <section id="lesson-audio" tabIndex={-1} className="scroll-mt-24 space-y-2">
    <h2 className="text-lg font-semibold">Nghe minh họa</h2>
    {audio.table && <DataTable caption={audio.table.title} headers={audio.table.headers} rows={audio.table.rows} showCaption />}
    <audio className="w-full max-w-md" controls preload="none" aria-label="Phát audio minh họa" src={assetUrl(audio.path)}
      onError={() => setFailed(true)} onCanPlay={() => setFailed(false)} />
    {failed && <p role="alert">Không tải được bản nghe. Bạn có thể đọc lời thoại bên dưới.</p>}
    <details className="rounded-lg border border-line p-3">
      <summary className="cursor-pointer font-medium">Lời thoại và bản dịch</summary>
      <ol className="mt-2 space-y-3">
        {audio.transcript.map((line, index) => <li key={index}>
          <p><strong>{line.speaker}</strong> <span lang="en">{line.en}</span></p>
          <p className="text-muted">{line.vi}</p>
        </li>)}
      </ol>
    </details>
    {audio.path.startsWith('study/audio/') && <p className="text-xs text-muted">
      Giọng tổng hợp Piper LibriTTS-R. Nguồn dữ liệu giọng{' '}
      <a href="https://www.openslr.org/141/" className="text-brand underline">LibriTTS-R (CC BY 4.0)</a>.
    </p>}
  </section>;
}

export function StudyExamples({ guide }: { guide: LessonGuide }) {
  return <div className={`${card} mt-4 min-w-0 space-y-6 p-5 sm:p-6`}>
    {guide.audio && <Demonstration audio={guide.audio} />}
    <section id="lesson-examples" tabIndex={-1} className="scroll-mt-24">
      <h2 className="mb-3 text-lg font-semibold">Ví dụ đối chiếu</h2>
      <ol className="grid gap-3 sm:grid-cols-2">
        {guide.examples.map(example => <li key={example.en} className="rounded-lg bg-canvas p-3">
          <p className="font-medium" lang="en">{example.en}</p>
          <p className="mt-1 text-muted">{example.vi}</p>
        </li>)}
      </ol>
    </section>
    <section id="lesson-trap" tabIndex={-1} className="scroll-mt-24">
      <h2 className="mb-2 text-lg font-semibold">Phân tích lỗi</h2>
      <p className="rounded-lg border border-line p-3 font-medium">{guide.trap.text}</p>
      <p className="mt-2 max-w-prose">{guide.trap.why}</p>
    </section>
  </div>;
}
