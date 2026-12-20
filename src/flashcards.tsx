import { useRef, useState } from 'react';
import { ArrowLeft, ArrowRight, RotateCw, Square, Volume2 } from 'lucide-react';
import { card, primary, secondary } from './common/ui';
import type { Sense } from './content';
import { vocabularyTerm } from './vocabulary-quiz';
import { useVocabularyTts } from './vocabulary-tts';

export function AudioIcon({ playing }: { playing: boolean }) {
  return playing ? <span className="flex items-center gap-1" aria-hidden="true">
    <Square size={12} fill="currentColor" /><span className="sound-bars"><i /><i /><i /></span>
  </span> : <Volume2 size={21} aria-hidden="true" />;
}

export function Flashcards({ words, known, remember, position, navigate, tts }: {
  words: Sense[]; known: boolean; remember: (known: boolean) => void;
  position: number; navigate: (index: number) => void; tts: ReturnType<typeof useVocabularyTts>;
}) {
  const word = words[position];
  const [revealed, setRevealed] = useState<string>();
  const [back, setBack] = useState(false);
  const touch = useRef<{ x: number; y: number } | null>(null);
  const flipped = revealed === word.id;
  const term = vocabularyTerm(word);
  const playing = tts.playing === word.id;
  function move(step: number) {
    const next = position + step;
    if (next < 0 || next >= words.length) return;
    setRevealed(undefined);
    setBack(step < 0);
    navigate(next);
  }
  return <section aria-label="Lật thẻ từ vựng" className={`${card} mx-auto max-w-2xl p-4 sm:p-6`}>
    <div className="mb-4 flex items-center justify-between gap-2">
      <p className="text-sm font-semibold text-muted" aria-live="polite">Thẻ {position + 1} / {words.length}</p>
      <button className={secondary} aria-pressed={playing}
        onClick={() => tts.toggle({ id: word.id, text: word.spokenText ?? word.term, audio: word.audio })}>
        <AudioIcon playing={playing} />{playing ? 'Dừng đọc' : 'Nghe phát âm'}
      </button>
    </div>
    <button className="block w-full touch-pan-y rounded-2xl [perspective:1000px]"
      onClick={() => setRevealed(flipped ? undefined : word.id)}
      onTouchStart={e => { const p = e.touches[0]; touch.current = { x: p.clientX, y: p.clientY }; }}
      onTouchEnd={e => {
        if (!touch.current) return;
        const dx = e.changedTouches[0].clientX - touch.current.x;
        const dy = e.changedTouches[0].clientY - touch.current.y;
        touch.current = null;
        if (Math.abs(dx) > 55 && Math.abs(dx) > 1.5 * Math.abs(dy)) move(dx < 0 ? 1 : -1);
      }}>
      <span key={word.id} className="slide block" style={{ '--start': back ? '-16px' : '16px' } as React.CSSProperties}>
        <span className={`flip-inner [overflow-wrap:anywhere] ${flipped ? 'flipped' : ''}`}>
          <span aria-hidden={flipped} className="flex min-h-64 flex-col items-center justify-center gap-4 rounded-2xl border border-brand/20 bg-tint p-6">
            <span className="text-sm font-semibold text-muted">{word.partOfSpeech}</span>
            <strong className="text-3xl text-brand" lang="en">{term}</strong>
            {word.ipa && <span className="text-muted">{word.ipa}</span>}
            <span className="flex items-center gap-2 text-sm font-semibold text-brand"><RotateCw size={16} />Lật xem nghĩa</span>
          </span>
          <span aria-hidden={!flipped} className="flex min-h-64 flex-col items-center justify-center gap-4 rounded-2xl border border-good/30 bg-good/5 p-6">
            <strong className="text-2xl text-good">{word.meaningVi}</strong>
            {word.example && <span lang="en">{word.example}</span>}
            <span className="flex items-center gap-2 text-sm font-semibold text-muted"><RotateCw size={16} />Lật về mặt trước</span>
          </span>
        </span>
      </span>
    </button>
    <div className="mt-4 flex flex-wrap items-center justify-between gap-2">
      <button aria-label="Thẻ trước" className={secondary} disabled={!position} onClick={() => move(-1)}><ArrowLeft size={18} /></button>
      <button className={known ? secondary : primary} aria-pressed={known} onClick={() => remember(!known)}>
        {known ? 'Bỏ dấu đã thuộc' : 'Đã thuộc'}
      </button>
      <button aria-label="Thẻ tiếp" className={secondary} disabled={position + 1 === words.length} onClick={() => move(1)}><ArrowRight size={18} /></button>
    </div>
  </section>;
}
