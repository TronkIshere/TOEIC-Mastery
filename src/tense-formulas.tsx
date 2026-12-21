import { card } from './common/ui';
import { formNames, type Forms, type Tense } from './tense-patterns';

function Patterns({ forms }: { forms: Forms }) {
  return <dl className="divide-y divide-line">
    {forms.map(([pattern, en, vi], i) => <div key={pattern} className="grid gap-2 py-3 lg:grid-cols-[8rem_1fr]">
      <dt className="font-semibold">{formNames[i]}</dt>
      <dd className="min-w-0">
        <strong className="inline-block rounded-lg bg-tint px-3 py-1.5 text-brand">{pattern}</strong>
        <p lang="en" className="mt-2">{en}</p>
        <p className="mt-0.5 text-sm text-muted">{vi}</p>
      </dd>
    </div>)}
  </dl>;
}

export function TenseFormulas({ tense }: { tense: Tense }) {
  return <section id="lesson-formulas" tabIndex={-1} aria-labelledby="formula-heading" className={`${card} mb-4 scroll-mt-24 p-5 sm:p-6`}>
    <h2 id="formula-heading" className="text-lg font-bold">Công thức câu</h2>
    <p className="mt-1 text-sm text-muted">S là chủ ngữ. V là động từ nguyên mẫu không có to. V2 là dạng quá khứ, V3 là quá khứ phân từ. V-ing là dạng động từ thêm đuôi -ing. Câu nghi vấn dưới đây là câu hỏi có/không.</p>
    {tense.be && <h3 className="mt-4 font-bold">Động từ thường</h3>}
    <Patterns forms={tense.forms} />
    {tense.be && <><h3 className="mt-2 font-bold">Động từ be</h3><Patterns forms={tense.be} /></>}
    <p className="mt-2 border-l-4 border-brand pl-3 text-sm leading-relaxed">{tense.note}</p>
  </section>;
}
