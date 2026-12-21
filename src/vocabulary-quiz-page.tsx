import { useLoading } from './common/loading';
import { useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { Link } from './common/navigation';
import { ScoreMedal } from './common/motion';
import { Shuffle } from 'lucide-react';
import { loadVocab } from './content';
import type { Catalog, Sense } from './content';
import { db, isMastered, recordLexeme, saveVocabularyQuiz } from './storage';
import { card, Empty, ErrorNotice, inputStyle, PageHeader, primary, secondary, TextLink, useResource } from './common/ui';
import { makeQuiz, vocabularyTerm } from './vocabulary-quiz';
import type { QuizItem } from './vocabulary-quiz';

export default function VocabularyQuiz({ catalog }: { catalog: Catalog }) {
  const states = useLiveQuery(() => db.lexemes.toArray());
  useLoading(states === undefined);
  const bank = useResource(catalog.version, async () =>
    (await Promise.all(catalog.vocabNodes.map(id => loadVocab(catalog.version, id)))).flat());
  const [items, setItems] = useState<QuizItem[]>([]);
  const [limit, setLimit] = useState(10);
  const [index, setIndex] = useState(0);
  const [backward, setBackward] = useState(false);
  function move(delta: number) {
    setBackward(delta < 0);
    setIndex(index + delta);
  }
  const [answers, setAnswers] = useState<Record<string, string>>({});
  const [finished, setFinished] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<unknown>();
  const marked = new Set(states?.filter(isMastered).map(row => row.id));
  const known = bank.value?.filter(word => marked.has(word.id)) ?? [];
  const current = items[index];
  const wrong = items.filter(({ word }) => answers[word.id] !== word.meaningVi);
  const sizes = [10, 20, 50].filter(size => size < known.length);
  const size = sizes.includes(limit) ? limit : known.length;

  function start(words: Sense[], count: number) {
    setItems(makeQuiz(words, bank.value ?? [], count));
    setAnswers({});
    setIndex(0);
    setFinished(false);
    setError(undefined);
    window.scrollTo(0, 0);
  }

  async function submit() {
    setSaving(true);
    setError(undefined);
    try {
      await saveVocabularyQuiz(items.map(({ word }) => ({ id: word.id, correct: answers[word.id] === word.meaningVi })));
      setFinished(true);
      window.scrollTo(0, 0);
    } catch (e) {
      setError(e);
    } finally {
      setSaving(false);
    }
  }

  return <div className="mx-auto max-w-2xl [overflow-wrap:anywhere]">
    <PageHeader title="Kiểm tra từ đã thuộc">
      <TextLink to="/vocabulary">Về kho từ vựng</TextLink>
    </PageHeader>
    {error ? <ErrorNotice error={error} /> : null}
    {bank.error ? <ErrorNotice error={bank.error} retry={bank.retry} /> : !bank.value || !states ? null
      : finished ? <>
        <div className="mb-3"><ScoreMedal correct={items.length - wrong.length} total={items.length} /></div>
        <section className={`${card} grid gap-4 p-5`}>
          <h2 className="text-xl font-bold" role="status">Đúng {items.length - wrong.length}/{items.length} câu</h2>
          <p>{wrong.length ? 'Xem lại những từ trả lời sai bên dưới. Chọn Cần ôn để bỏ dấu đã thuộc.' : 'Bạn đã trả lời đúng tất cả các từ trong lượt này.'}</p>
          <div className="flex flex-wrap gap-3">
            {!!known.length && <button className={primary} onClick={() => start(known, size)}><Shuffle size={18} />Trộn lại</button>}
            <Link to="/" className={secondary}>Xem tiến độ</Link>
          </div>
        </section>
        {wrong.map(({ word }) => <article key={word.id} className={`${card} mt-3 p-4`}>
          <h3 lang="en" className="text-lg font-bold">{vocabularyTerm(word)}</h3>
          <p className="my-1 text-bad">Bạn chọn {answers[word.id]}</p>
          <p className="font-semibold text-good">Nghĩa đúng · {word.meaningVi}</p>
          {word.example && <p className="mt-2 text-sm text-muted">{word.example}</p>}
          {marked.has(word.id) ? <button className={`${secondary} mt-3`}
            onClick={() => recordLexeme(word.id, false).catch(setError)}>Cần ôn</button>
            : <p className="mt-2 text-sm">Đã chuyển sang cần ôn</p>}
        </article>)}
      </> : current ? <section className={`${card} grid gap-5 p-5`}>
        <div className="text-sm text-muted" aria-live="polite">Câu {index + 1} / {items.length}</div>
        <fieldset key={current.word.id} disabled={saving} className="slide min-w-0"
          style={{ '--start': backward ? '-12px' : '12px' } as React.CSSProperties}>
          <legend className="mb-4 w-full">
            <span className="block text-sm text-muted">Chọn nghĩa tiếng Việt</span>
            <span lang="en" className="block text-2xl font-bold text-brand">{vocabularyTerm(current.word)}</span>
            {current.word.partOfSpeech && <span className="text-sm text-muted">{current.word.partOfSpeech}</span>}
          </legend>
          {current.choices.map(choice => <label key={choice}
            className="answer mb-2 flex cursor-pointer items-center gap-3 rounded-lg border border-line px-4 py-3 hover:border-brand has-checked:border-brand has-checked:bg-tint">
            <input type="radio" name="meaning" className="size-4 shrink-0 accent-brand-solid"
              checked={answers[current.word.id] === choice}
              onChange={() => setAnswers({ ...answers, [current.word.id]: choice })} />
            {choice}
          </label>)}
        </fieldset>
        <div className="flex justify-between gap-2">
          <button className={secondary} disabled={!index || saving} onClick={() => move(-1)}>Câu trước</button>
          <button className={primary} disabled={!answers[current.word.id] || saving}
            onClick={() => index + 1 === items.length ? void submit() : move(1)}>
            {index + 1 === items.length ? 'Nộp bài' : 'Câu tiếp'}
          </button>
        </div>
      </section> : !known.length ? <Empty title="Chưa có từ đã thuộc">
        Tích ô <strong>Đã thuộc</strong> trên thẻ từ để thêm vào bài kiểm tra.
        <div><TextLink to="/vocabulary">Chọn từ trong kho</TextLink></div>
      </Empty> : <section className={`${card} grid gap-5 p-5`}>
        <h2 className="text-xl font-bold">{known.length.toLocaleString('vi-VN')} từ đã thuộc</h2>
        <p>Trộn từ đã đánh dấu trong tất cả chủ đề. Mỗi từ xuất hiện một lần trong lượt kiểm tra. Bạn sẽ thấy điểm và từ cần ôn sau khi nộp.</p>
        <label className="text-sm font-semibold">Số từ kiểm tra
          <select className={`${inputStyle} mt-1`} value={size} onChange={e => setLimit(Number(e.target.value))}>
            {sizes.map(n => <option key={n} value={n}>{n} từ</option>)}
            <option value={known.length}>Tất cả ({known.length})</option>
          </select>
        </label>
        <button className={primary} onClick={() => start(known, size)}><Shuffle size={18} />Trộn và bắt đầu</button>
      </section>}
  </div>;
}
