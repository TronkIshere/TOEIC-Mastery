import { answerPackId, isReviewDrill } from './common/review';
import { useLoading } from './common/loading';
import { useCallback, useEffect, useRef, useState } from 'react';
import { Link, useNavigate, useRouteParams } from './common/navigation';
import { useLiveQuery } from 'dexie-react-hooks';
import { ArrowLeft, ArrowRight, Flag, Timer } from 'lucide-react';
import { assetUrl, authoring, loadSessionAnswers, loadExamAnswers, validateAnswer } from './content';
import type { Answer, Stimulus } from './content';
import { changeAttempt, db, evaluate, isAnswered, isTest, remaining } from './storage';
import type { Attempt, Grade } from './storage';
import { listeningSessions } from './listening';
import { readingStart } from './common/exam-format';
import { card, Confirm, Empty, ErrorNotice, inputStyle, PageHeader, primary, secondary } from './common/ui';
import { modeLabels } from './common/mode-labels';
import { Explanation, Passage, QuestionVisual } from './common/explanation';

function studyClock(initial: Attempt) {
  const wall = Math.max(initial.updatedAt, Date.now());
  const monotonic = performance.now();
  return () => Math.floor(Math.max(Date.now(), wall + performance.now() - monotonic));
}

function ListeningClip({ stimulus, test, used, onPlay }: {
  stimulus: Stimulus; test: boolean; used: boolean; onPlay: () => Promise<boolean>;
}) {
  const player = useRef<HTMLAudioElement>(null);
  const [error, setError] = useState<unknown>();
  const [played, setPlayed] = useState(false);
  const [speed, setSpeed] = useState(1);
  return <div className="mb-4 space-y-2">
    <audio ref={player} src={assetUrl(stimulus.audio!)} controls={!test} preload="metadata" className={test ? 'hidden' : 'max-w-full'} />
    {test ? <button className={secondary} disabled={played || used} onClick={() => {
      if (played || used) return;
      setPlayed(true);
      const audio = player.current!;
      void audio.play().then(async () => {
        if (!await onPlay()) audio.pause();
      }, cause => { setError(cause); setPlayed(false); });
    }}>{used || played ? 'Đã mở bản ghi' : 'Nghe một lần'}</button> : <label className="flex max-w-56 items-center gap-2 whitespace-nowrap text-sm">Tốc độ
      <select className={inputStyle} value={speed} onChange={e => {
        const rate = Number(e.target.value);
        setSpeed(rate);
        if (player.current) player.current.playbackRate = rate;
      }}><option value={0.75}>0,75×</option><option value={1}>1×</option><option value={1.25}>1,25×</option></select>
    </label>}
    {error ? <ErrorNotice error={error} /> : null}
  </div>;
}

function Player({ attempt }: { attempt: Attempt }) {
  const navigate = useNavigate();
  const q = attempt.questions[attempt.index];
  const count = attempt.questions.length;
  const deadline = attempt.deadline;
  const clock = useRef(studyClock(attempt));
  const [seconds, setSeconds] = useState(() => deadline === undefined ? 0 : Math.ceil(remaining(deadline, Date.now(), clock.current()) / 1000));
  const [busy, setBusy] = useState(false);
  const pending = useRef(false);
  const auto = useRef(false);
  const [error, setError] = useState<unknown>();
  const [dialog, setDialog] = useState<'submit' | 'abandon'>();
  const [listeningAt, setListeningAt] = useState(0);
  const [volume, setVolume] = useState(100);
  const listening = attempt.exam?.section === 'listening';
  const media = attempt.exam ? listeningSessions.get(attempt.id) : undefined;
  const boundary = attempt.exam ? readingStart(attempt.questions) : 0;
  const minIndex = attempt.exam?.section === 'reading' ? boundary : 0;
  const maxIndex = listening ? boundary : count;
  const [backward, setBackward] = useState(false);
  const [feedback, setFeedback] = useState<number>();
  const [retry, setRetry] = useState<Grade>();
  const test = isTest(attempt.mode);
  const selected = attempt.selections[q.id];
  const answered = isAnswered(attempt, q.id);
  const evaluation = test ? undefined : retry ?? attempt.results[q.id];
  const act = useCallback(async (change: Parameters<typeof changeAttempt>[2]) => {
    if (pending.current) return false;
    pending.current = true;
    setBusy(true);
    setError(undefined);
    try {
      if (change.type === 'move') setBackward(change.index < attempt.index);
      const saved = await changeAttempt(attempt.id, attempt.sequence, change, clock.current());
      if (change.type === 'check') setFeedback(saved.sequence);
      else if (change.type === 'move' || change.type === 'select' || change.type === 'select-span') setFeedback(undefined);
      if (change.type === 'move' || change.type === 'select' || change.type === 'select-span') setRetry(undefined);
      if (change.type === 'check' && attempt.results[change.questionId]) {
        const current = attempt.selections[change.questionId] ?? null;
        setRetry(evaluate(q, change.answer, current, attempt.spanSelections[change.questionId]));
      }
      if (saved.status === 'completed') navigate(`/results/?id=${saved.id}`, { replace: true });
      if (saved.status === 'abandoned') navigate(attempt.exam ? '/mocks' : '/tests', { replace: true });
      return true;
    } catch (cause) { setError(cause); return false; } finally {
      pending.current = false;
      setBusy(false);
    }
  }, [attempt, navigate, q]);

  const submit = useCallback(async () => {
    if (pending.current) return;
    setBusy(true);
    pending.current = true;
    try {
      const unansweredKeys = attempt.questions.filter(item => !attempt.results[item.id]);
      const keys = attempt.exam
        ? [await loadExamAnswers(attempt.version, attempt.exam.id, unansweredKeys)]
        : await Promise.all([...new Set(unansweredKeys.map(answerPackId))].map(skill => loadSessionAnswers(attempt.version, skill, unansweredKeys.filter(item => answerPackId(item) === skill))));
      const answers = Object.assign({}, ...keys) as Record<string, Answer>;
      pending.current = false;
      await act({ type: 'submit', answers });
    } catch (cause) { setError(cause); } finally {
      pending.current = false;
      setBusy(false);
    }
  }, [act, attempt]);
  const check = useCallback(async () => {
    if (!answered || test || pending.current) return;
    pending.current = true;
    setBusy(true);
    try {
      const key = attempt.results[q.id]?.answer ?? (await loadSessionAnswers(attempt.version, answerPackId(q), [q]))[q.id];
      pending.current = false;
      await act({ type: 'check', questionId: q.id, answer: validateAnswer(q, key) });
    } catch (cause) { setError(cause); } finally { pending.current = false; setBusy(false); }
  }, [act, answered, attempt.results, attempt.version, q, test]);
  const current = useRef({ act, attempt });
  current.current = { act, attempt };
  useEffect(() => {
    if (!media) return;
    if (!listening) return;
    let lastCue = '';
    const sync = () => {
      const now = Math.floor(media.audio.currentTime * 1000);
      setListeningAt(now);
      const cue = media.cues.find(item => item.startMs <= now && now < item.endMs);
      if (!cue || cue.questionId === lastCue || pending.current) return;
      const index = current.current.attempt.questions.findIndex(item => item.id === cue.questionId);
      if (index >= 0) {
        lastCue = cue.questionId;
        void current.current.act({ type: 'move', index });
      }
    };
    let terminal = false;
    const stop = (type: 'interrupt' | 'begin-reading') => {
      if (terminal) return;
      if (pending.current) { window.setTimeout(() => stop(type), 100); return; }
      terminal = true;
      void current.current.act({ type });
    };
    const ended = () => stop(Math.abs(media.listeningMs - media.audio.currentTime * 1000) <= 1000 ? 'begin-reading' : 'interrupt');
    const failed = () => stop('interrupt');
    const paused = () => { if (!media.audio.ended) failed(); };
    const seeking = () => failed();
    const rate = () => { if (media.audio.playbackRate !== 1) failed(); };
    const events: [string, () => void][] = [
      ['timeupdate', sync], ['ended', ended], ['error', failed], ['stalled', failed],
      ['pause', paused], ['seeking', seeking], ['ratechange', rate],
    ];
    for (const [event, listener] of events) media.audio.addEventListener(event, listener);
    sync();
    if (media.audio.ended) ended();
    else if (media.audio.paused) failed();
    return () => {
      for (const [event, listener] of events) media.audio.removeEventListener(event, listener);
    };
  }, [listening, media]);
  useEffect(() => {
    if (!media) return;
    if (media.cleanup !== undefined) window.clearTimeout(media.cleanup);
    const id = attempt.id;
    return () => {
      media.cleanup = window.setTimeout(() => {
        media.dispose();
        listeningSessions.delete(id);
      }, 0);
    };
  }, [attempt.id, media]);

  useEffect(() => {
    if (deadline === undefined) return;
    const tick = () => {
      const left = Math.ceil(remaining(deadline, Date.now(), clock.current()) / 1000);
      setSeconds(left);
      if (!left && !auto.current && !pending.current) {
        auto.current = true;
        setDialog(undefined);
        void submit();
      }
    };
    tick();
    const id = window.setInterval(tick, 250);
    document.addEventListener('visibilitychange', tick);
    return () => { window.clearInterval(id); document.removeEventListener('visibilitychange', tick); };
  }, [deadline, submit]);

  const expired = deadline !== undefined && seconds <= 0;
  useEffect(() => {
    const listener = (event: KeyboardEvent) => {
      if (event.altKey || event.ctrlKey || event.metaKey || event.shiftKey || event.repeat || busy || expired || dialog
          || (event.target instanceof HTMLElement && event.target.closest('input, button, a, textarea, select, summary, [contenteditable]'))) return;
      const key = event.key.toUpperCase();
      const choice = q.options.find(o => o.id === key) ?? (/^[1-4]$/.test(key) ? q.options[Number(key) - 1] : undefined);
      if (choice && !q.roleTask) { event.preventDefault(); void act({ type: 'select', questionId: q.id, optionId: choice.id }); }
      if (key === 'ENTER' && !test && answered) { event.preventDefault(); void check(); }
      if (key === 'ARROWLEFT' && attempt.index > minIndex) { event.preventDefault(); void act({ type: 'move', index: attempt.index - 1 }); }
      if (key === 'ARROWRIGHT' && attempt.index + 1 < maxIndex) { event.preventDefault(); void act({ type: 'move', index: attempt.index + 1 }); }
    };
    document.addEventListener('keydown', listener);
    return () => document.removeEventListener('keydown', listener);
  }, [act, answered, attempt.index, busy, check, dialog, expired, maxIndex, minIndex, q, test]);
  const timeLabel = `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;
  const guarded = busy || expired;
  const stimulus = q.stimulusId ? attempt.stimuli[q.stimulusId] : undefined;
  // Study clips contain the dialogue or description only. Mock recordings also read out the options.
  const hideText = Boolean(listening || isReviewDrill(q.id) || (q.type === 'toeic-mcq' && stimulus?.audio) || stimulus?.objects || (q.status !== 'study' && stimulus?.audio)) && (q.part ?? 5) < 3;
  const unanswered = attempt.questions.filter(item => !isAnswered(attempt, item.id)).length;
  if (listening && !media) return <Empty title="Bản ghi thi không còn chạy trong thẻ này">
    <p>Mở lại thẻ đang phát bản ghi. Sau khi tải lại hoặc đóng thẻ, bạn có thể lưu phiên ở trạng thái gián đoạn.</p>
    <button className={`${secondary} mt-3`} disabled={busy} onClick={() => void act({ type: 'interrupt' })}>Đánh dấu phiên gián đoạn</button>
    {error ? <ErrorNotice error={error} /> : null}
  </Empty>;
  return <>
    <PageHeader title={modeLabels[attempt.mode] ?? 'Ôn tập'} description={`Câu ${attempt.index + 1} / ${count}`}>
      <div className="flex flex-wrap items-center gap-3">
        {listening && media && <>
          <span className="text-sm text-muted">Listening · {Math.min(100, Math.floor(100 * listeningAt / media.listeningMs))}% bản ghi</span>
          <label className="flex min-h-11 items-center gap-2 text-sm">Âm lượng
            <input type="range" min={0} max={100} value={volume} onChange={e => {
              const v = Number(e.target.value);
              setVolume(v);
              media.audio.volume = v / 100;
            }} />
          </label>
        </>}
        {deadline !== undefined && <span role="timer" aria-label="Thời gian còn lại" className={`inline-flex items-center gap-2 font-semibold tabular-nums ${seconds <= 60 ? 'text-warn' : ''}`}><Timer size={18} aria-hidden="true" />{timeLabel}</span>}
        <span role="status" className="text-sm text-muted">{busy ? 'Đang xử lý…' : error ? 'Cần thử lại' : 'Đã lưu'}</span>
        {!listening && <button className={primary} disabled={busy} onClick={() => expired ? void submit() : setDialog('submit')}>Nộp bài</button>}
      </div>
    </PageHeader>
    {error ? <div className="mb-4"><ErrorNotice error={error} /></div> : null}
    <div className={`grid min-w-0 gap-4 ${stimulus?.documents?.length ? 'xl:grid-cols-2' : ''}`}>
      <Passage stimulus={stimulus} answer={evaluation?.answer} />
      <div className="min-w-0 space-y-4">
        <section className={`${card} p-5 sm:p-6`}>
          {stimulus?.audio && !attempt.exam && <ListeningClip key={stimulus.id} stimulus={stimulus} test={test}
            used={attempt.playedStimuli.includes(stimulus.id)} onPlay={() => act({ type: 'start-clip', stimulusId: stimulus.id })} />}
          <QuestionVisual stimulus={stimulus} source={stimulus?.visual ? media?.urls[stimulus.visual] : undefined}
            photoLabel={test && q.part === 1 ? `Ảnh cho câu ${attempt.index + 1}` : undefined} />
          <fieldset key={q.id} disabled={guarded} className={`min-w-0 ${!test ? 'slide' : ''}`}
            style={{ '--start': backward ? '-12px' : '12px' } as React.CSSProperties}>
            <legend className="mb-4 max-w-full break-words text-lg leading-relaxed font-semibold" lang={hideText || q.type === 'lexical-recall' ? 'vi' : 'en'}>
              {hideText ? `Câu ${attempt.index + 1}` : q.stem}
            </legend>
            {!q.roleTask && q.targetSpan && <p className="mb-4 w-fit rounded-md bg-tint px-2 py-1 font-semibold" lang="en">{q.targetSpan}</p>}
            {q.task === 'order' && q.roleTask && <p className="mb-3 rounded-md bg-canvas p-3" lang="en" aria-live="polite">
              {q.roleTask.roles.map(role => q.roleTask!.spans.find(s => attempt.spanSelections[q.id]?.[s.id] === role.id)?.text ?? '…').join(' ')}
            </p>}
            {q.roleTask ? <div className="grid gap-3 sm:grid-cols-2">{q.roleTask.spans.map(span => <label key={span.id}
              className="rounded-lg bg-tint p-3 text-sm font-semibold"><span lang="en">{span.text}</span>
              <select className={`${inputStyle} mt-1`}
                value={attempt.spanSelections[q.id]?.[span.id] ?? ''}
                onChange={event => void act({ type: 'select-span', questionId: q.id, spanId: span.id, role: event.target.value })}>
                <option disabled value="">{q.task === 'order' ? 'Chọn vị trí' : 'Chọn vai trò'}</option>
                {q.roleTask!.roles.map(role => <option value={role.id} key={role.id}>{role.text}</option>)}
              </select>
            </label>)}</div> : <div className="grid gap-2">
              {q.options.map(option => <label key={option.id}
                className={`answer flex min-h-12 min-w-0 items-center gap-3 rounded-lg border px-3 py-2.5 ${selected === option.id ? 'border-brand bg-tint' : 'border-line hover:bg-canvas'}`}>
                <input type="radio" name={`option-${q.id}`} checked={selected === option.id}
                  onChange={() => void act({ type: 'select', questionId: q.id, optionId: option.id })}
                  className="size-4 shrink-0 accent-brand-solid" />
                <span className="shrink-0 text-sm font-bold">{option.id}.</span>
                {!hideText && <span className="min-w-0 break-words">{option.text}</span>}
              </label>)}
            </div>}
          </fieldset>
          <div className="mt-4 flex flex-wrap gap-2">
            {!test && <button className={primary} disabled={guarded || !answered} onClick={() => void check()}>{attempt.results[q.id] ? 'Thử lại' : 'Kiểm tra'}</button>}
            <button className={`flag ${secondary}`} disabled={guarded} aria-pressed={attempt.flags.includes(q.id)} onClick={() => void act({ type: 'flag', questionId: q.id })}>
              <Flag size={16} aria-hidden="true" fill={attempt.flags.includes(q.id) ? 'currentColor' : 'none'} /> Đánh dấu
            </button>
          </div>
        </section>
        {evaluation && <div key={feedback ?? q.id}
          className={feedback && !evaluation.correct ? 'wrong rounded-xl ring-1 ring-bad' : ''}>
          <Explanation q={q} grade={evaluation} feedback={!!feedback} />
        </div>}
      </div>
    </div>
    <div className="mt-4 flex flex-wrap items-center justify-between gap-2">
      <button className={secondary} disabled={guarded || attempt.index === minIndex} onClick={() => void act({ type: 'move', index: attempt.index - 1 })}><ArrowLeft size={16} aria-hidden="true" />Câu trước</button>
      <button className={secondary} disabled={guarded || attempt.index + 1 === maxIndex} onClick={() => void act({ type: 'move', index: attempt.index + 1 })}>Câu tiếp<ArrowRight size={16} aria-hidden="true" /></button>
    </div>
    <section className={`sheet ${card} mt-4 p-4`} aria-label="Phiếu trả lời">
      <h2 className="mb-3 font-semibold">Phiếu trả lời</h2>
      <div className="flex flex-wrap gap-2">{attempt.questions.slice(minIndex, maxIndex).map((item, offset) => {
        const i = offset + minIndex;
        return <button key={item.id}
        className={`min-h-11 min-w-11 rounded-lg border border-line p-2 text-sm font-semibold ${attempt.index === i ? 'bg-brand-solid text-white' : isAnswered(attempt, item.id) ? 'bg-tint text-brand' : ''}`}
        aria-current={attempt.index === i ? 'step' : undefined}
        aria-label={`Câu ${i + 1}, ${isAnswered(attempt, item.id) ? 'đã trả lời' : 'bỏ trống'}${attempt.flags.includes(item.id) ? ', đánh dấu' : ''}`}
        disabled={guarded} onClick={() => void act({ type: 'move', index: i })}>{i + 1}{attempt.flags.includes(item.id) ? ' ⚑' : ''}</button>;
      })}</div>
      <button className="mt-3 min-h-11 text-sm font-semibold text-bad hover:underline" disabled={busy} onClick={() => setDialog('abandon')}>Hủy phiên</button>
    </section>
    {dialog && <Confirm title={dialog === 'submit' ? 'Nộp bài' : 'Hủy phiên học'}
      confirm={dialog === 'submit' ? 'Xác nhận nộp' : 'Xác nhận hủy'} onClose={() => setDialog(undefined)} onConfirm={() => {
        setDialog(undefined);
        if (dialog === 'submit') void submit();
        else void act({ type: 'abandon' });
      }}>{dialog === 'submit' ? `Còn ${unanswered} câu chưa trả lời.` : 'Phiên sẽ kết thúc và không được tính là một bài đã nộp.'}</Confirm>}
  </>;
}

export function Session() {
  const { sessionId } = useRouteParams();
  const attempt = useLiveQuery(() => db.attempts.get(sessionId ?? '').then(a => a ?? null), [sessionId]);
  useLoading(attempt === undefined);
  if (attempt === undefined) return null;
  if (!attempt || (!authoring && attempt.draft) || attempt.status === 'abandoned') return <Empty title="Không tìm thấy phiên đang hoạt động"><Link className={secondary} to="/practice">Về luyện tập</Link></Empty>;
  if (attempt.status === 'interrupted') return <Empty title="Phiên thi bị gián đoạn"><Link className={secondary} to="/mocks">Về thư viện đề</Link></Empty>;
  if (attempt.status === 'completed') return <Empty title="Phiên đã nộp"><Link className={primary} to={`/results/?id=${attempt.id}`}>Mở kết quả</Link></Empty>;
  return <Player key={attempt.id} attempt={attempt} />;
}
