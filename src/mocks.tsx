import { examSize, listeningSize, readingMinutes } from './common/exam-format';
import { useLoading } from './common/loading';
import { useEffect, useRef, useState } from 'react';
import { Link, useNavigate, useRouteParams } from './common/navigation';
import { ClipboardList, LockKeyhole } from 'lucide-react';
import { assetUrl, authoring, canTakeMock, catalogTotals, loadExam } from './content';
import type { Catalog, ExamPack } from './content';
import { listeningSessions, loadListening } from './listening';
import type { ListeningMedia } from './listening';
import { changeAttempt, createAttempt } from './storage';
import { card, Empty, ErrorNotice, PageHeader, primary, secondary, TextLink, useResource } from './common/ui';

const mockCheckpoints = [
  ['Listening', `${listeningSize} câu, khoảng 45 phút theo bản ghi đã đối chiếu.`],
  ['Reading', `${examSize - listeningSize} câu, ${readingMinutes} phút.`],
  ['Tài nguyên', 'Ảnh Part 1, đồ họa, bản ghi âm, kịch bản và quyền phân phối.'],
  ['Kiểm định nội dung', 'Câu hỏi, lời giải và nhóm câu độc lập giữa các đề.'],
];

export function Mocks({ catalog }: { catalog: Catalog }) {
  const { mocks: ready } = catalogTotals(catalog);
  return <>
    <PageHeader title="Thư viện đề thi thử" description={ready ? `${ready} đề có thể làm bài${authoring ? ' nội bộ' : ''}.`
      : catalog.status === 'study' ? 'Xem các đề đã biên soạn và trạng thái mở thi.' : undefined} />
    {!catalog.mocks.length ? <Empty title="Đề thi thử đang được kiểm định">
      <p>TOEIC Listening &amp; Reading gồm {listeningSize} câu nghe và {examSize - listeningSize} câu đọc. Xem định dạng và bài mẫu để làm quen với từng Part.</p>
      <TextLink to="/sources">Xem bài mẫu và cấu trúc đề</TextLink>
    </Empty>
      : <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-4">{catalog.mocks.map(mock => {
        const playable = canTakeMock(mock, catalog.status);
        return <article className={`${card} p-5`} key={mock.id}>
          <ClipboardList className="text-brand" size={22} aria-hidden="true" />
          <h2 className="mt-3 text-lg font-bold">Đề {String(mock.number).padStart(2, '0')}</h2>
          <p className={`mt-1 flex items-center gap-2 text-sm ${playable ? 'text-good' : 'text-warn'}`}>
            {!playable && <LockKeyhole size={15} aria-hidden="true" />}{playable ? (authoring ? 'Làm thử nội bộ' : catalog.status === 'study' ? 'Đề luyện có giờ' : 'Sẵn sàng') : 'Chờ kiểm định'}
          </p>
          {catalog.status === 'study' && <p className="mt-2 text-sm text-muted">Đã biên soạn {mock.candidateRecords} câu</p>}
          <Link className={`${secondary} mt-4`} to={`/mocks/${mock.id}/setup`}>{playable ? 'Chuẩn bị thi' : 'Xem trạng thái'}</Link>
        </article>;
      })}</div>}
  </>;
}

export function MockSetup({ catalog }: { catalog: Catalog }) {
  const { examId } = useRouteParams();
  const mock = catalog.mocks.find(entry => entry.id === examId);
  if (!mock) return <Empty title="Không tìm thấy đề"><Link className={secondary} to="/mocks">Về thư viện đề</Link></Empty>;
  if (canTakeMock(mock, catalog.status)) return <ReadyMock key={mock.id} id={mock.id} version={catalog.version} study={catalog.status === 'study'} />;
  return <>
    <PageHeader title={`Đề thi thử ${String(mock.number).padStart(2, '0')}`} description="Phiên thi sẽ mở khi nội dung, tài nguyên và tính độc lập được xác nhận." />
    <section className={`${card} max-w-3xl space-y-4 p-5`}>
      <p className="flex items-center gap-2 font-semibold text-warn"><LockKeyhole size={17} aria-hidden="true" />
        {catalog.status === 'study' ? `Đã biên soạn ${mock.candidateRecords} câu · chờ kiểm định` : 'Chưa sẵn sàng'}</p>
      <dl className="divide-y divide-line">{mockCheckpoints.map(([label, value]) => <div key={label} className="py-3">
        <dt className="font-semibold">{label}</dt><dd className="mt-1 text-sm text-muted">{value}</dd></div>)}</dl>
      <div className="flex flex-wrap gap-2">
        <Link className={secondary} to="/mocks">Về thư viện đề</Link>
        {catalog.status === 'study' && <>
          <Link className={secondary} to="/skills/listening">Mở bài luyện nghe</Link>
          <Link className={secondary} to="/skills/reading">Mở bài luyện đọc</Link>
        </>}
      </div>
    </section>
  </>;
}

function ReadyMock({ id, version, study }: { id: string; version: string; study: boolean }) {
  const data = useResource(id, () => loadExam(version, id));
  if (data.error) return <ErrorNotice error={data.error} retry={data.retry} />;
  if (!data.value) return null;
  if (data.value.id !== id) return <ErrorNotice error={new Error('Mã nội dung không khớp đề đã chọn.')} />;
  return <Preflight exam={data.value} version={version} study={study} />;
}

function Preflight({ exam, version, study }: { exam: ExamPack; version: string; study: boolean }) {
  const navigate = useNavigate();
  const prepared = useRef<ListeningMedia | null>(null);
  const mounted = useRef(true);
  const [ready, setReady] = useState(false);
  const [tested, setTested] = useState(false);
  const [busy, setBusy] = useState(false);
  useLoading(busy);
  const [error, setError] = useState<unknown>();
  useEffect(() => {
    mounted.current = true;
    return () => { mounted.current = false; prepared.current?.dispose(); };
  }, []);
  async function verify() {
    setBusy(true);
    setError(undefined);
    try {
      const media = await loadListening(exam);
      if (!mounted.current) { media.dispose(); return; }
      prepared.current = media;
      setReady(true);
    } catch (cause) { setError(cause); } finally { setBusy(false); }
  }
  async function begin() {
    const media = prepared.current;
    if (!media || !tested) return;
    setBusy(true);
    setError(undefined);
    try {
      media.sample.pause();
      await media.audio.play();
      const attempt = await createAttempt({ version, draft: authoring, mode: 'full-mock', minutes: 0,
        examId: exam.id, questions: exam.questions, stimuli: exam.stimuli });
      if (!mounted.current) {
        await changeAttempt(attempt.id, attempt.sequence, { type: 'interrupt' });
        return;
      }
      prepared.current = null;
      listeningSessions.set(attempt.id, media);
      navigate(`/exam/?id=${attempt.id}`, { replace: true });
    } catch (cause) {
      media.audio.pause();
      media.audio.currentTime = 0;
      setError(cause);
    } finally { setBusy(false); }
  }
  return <>
    <PageHeader title={`Chuẩn bị thi ${exam.id}`} description={`${authoring ? 'Bản làm thử nội bộ. ' : study ? 'Đề luyện mô phỏng. ' : ''}Listening chạy liên tục. Reading có ${readingMinutes} phút kể từ lúc chuyển phần.`} />
    <section className={`${card} max-w-2xl space-y-4 p-5`}>
      <h2 className="text-lg font-bold">Kiểm tra tài nguyên và âm lượng</h2>
      <p className="text-sm text-muted">Tải tệp của đề và xác minh mã kiểm tra trước khi bắt đầu. Rời hoặc tải lại màn hình trong phần Listening sẽ đánh dấu phiên bị gián đoạn.</p>
      {study && <p className="text-sm text-muted">Audio tổng hợp và ảnh tạo bằng AI. <a className="underline" href={assetUrl('study/mocks/credits.txt')}>Nguồn và giấy phép tư liệu</a></p>}
      <div className="flex flex-wrap gap-2">
        <button className={secondary} disabled={ready || busy} onClick={() => void verify()}>{ready ? 'Đã xác minh tệp' : busy ? 'Đang chuẩn bị…' : 'Kiểm tra tài nguyên'}</button>
        <button className={secondary} disabled={!ready || busy} onClick={() => {
          const media = prepared.current;
          if (!media) return;
          media.sample.currentTime = 0;
          void media.sample.play().then(() => setTested(true), setError);
        }}>Phát mẫu âm lượng</button>
        <button className={primary} disabled={!tested || busy} onClick={() => void begin()}>Bắt đầu thi</button>
      </div>
      {error ? <ErrorNotice error={error} /> : null}
    </section>
  </>;
}
