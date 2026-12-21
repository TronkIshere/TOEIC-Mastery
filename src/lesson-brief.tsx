import type { LessonGuide } from './content';
import { card } from './common/ui';

export type LessonBrief = {
  nodeId: string;
  heading: string;
  pattern?: string;
  usage: string;
  cue: string;
  examples: LessonGuide['examples'];
};

export function ExamplePair({ examples }: Pick<LessonBrief, 'examples'>) {
  return <section id="lesson-examples" tabIndex={-1} className="scroll-mt-24">
    <div className="mb-3 flex flex-wrap items-center gap-2">
      <h2 className="text-lg font-semibold">Ví dụ đối chiếu</h2>
      <span className="rounded-full bg-tint px-2 py-1 text-xs font-semibold text-brand">Anh–Việt</span>
    </div>
    <ol className="grid gap-3 sm:grid-cols-2">
      {examples.map(example => <li key={example.en} className="rounded-lg bg-canvas p-3">
        <p className="font-medium" lang="en">{example.en}</p>
        <p className="mt-1 text-muted">{example.vi}</p>
      </li>)}
    </ol>
  </section>;
}

export function LessonBriefCard({ brief }: { brief: LessonBrief }) {
  return <div className={`${card} mb-4 space-y-5 p-5 sm:p-6`}>
    {brief.pattern && <section id="lesson-pattern" className="scroll-mt-24" tabIndex={-1}>
      <h2 className="mb-2 text-lg font-semibold">{brief.heading}</h2>
      <p className="rounded-xl bg-tint px-4 py-3 font-bold leading-relaxed text-brand">{brief.pattern}</p>
      {brief.heading === 'Công thức' && <details className="mt-2 text-sm text-muted">
        <summary className="cursor-pointer font-medium text-brand">Giải thích ký hiệu</summary>
        <p className="mt-2">S là chủ ngữ, V là động từ, O là tân ngữ, C là bổ ngữ, A là trạng ngữ. IO và DO lần lượt là tân ngữ gián tiếp và trực tiếp.</p>
        <p className="mt-1">N là danh từ, Adj là tính từ, Adv là trạng từ. V1 là dạng gốc, V2 là dạng quá khứ, V3 là quá khứ phân từ. Ø nghĩa là không dùng từ ở vị trí đó.</p>
      </details>}
    </section>}
    <section id="lesson-usage" tabIndex={-1} className="scroll-mt-24">
      <h2 className="mb-1 text-lg font-semibold">Cách dùng</h2>
      <p className="max-w-prose leading-relaxed">{brief.usage}</p>
    </section>
    <section id="lesson-cues" tabIndex={-1} className="scroll-mt-24 border-l-4 border-good pl-3">
      <h2 className="mb-1 text-lg font-semibold text-good">Dấu hiệu nhận biết</h2>
      <p className="max-w-prose leading-relaxed">{brief.cue}</p>
    </section>
    <ExamplePair examples={brief.examples} />
  </div>;
}
