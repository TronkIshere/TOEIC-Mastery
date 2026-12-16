import { lazy, Suspense, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { useLiveQuery } from 'dexie-react-hooks';
import { authoring } from './content';
import type { Catalog } from './content';
import { loadLearningHistory } from './learning-stats';
import { clearProgress, db, exportBackup, mergeBackup, parseBackup } from './storage';
import type { Backup, Review as ReviewRow, Settings } from './storage';
import { card, Confirm, Empty, ErrorNotice, inputStyle, PageHeader, primary, secondary } from './ui';

const Explanation = lazy(() => import('./practice').then(m => ({ default: m.Explanation })));

function ReviewItem({ row }: { row: ReviewRow }) {
  const [notes, setNotes] = useState(row.notes);
  const [status, setStatus] = useState('');
  const [error, setError] = useState<unknown>();
  const [reviewing, setReviewing] = useState(false);
  const snapshot = useLiveQuery(async () => {
    if (!reviewing) return;
    const attempt = await db.attempts.get(row.attemptId);
    const question = attempt?.questions.find(q => q.id === row.questionId);
    const grade = attempt?.results[row.questionId];
    return question && grade ? { question, grade } : null;
  }, [reviewing, row.attemptId, row.questionId]);
  async function update() {
    try {
      setError(undefined);
      setStatus('Đang lưu…');
      const changed = await db.reviews.update(row.id, { notes, updatedAt: Date.now() });
      if (!changed) throw new Error('Mục này đã được chuyển hoặc xóa.');
      setStatus('Đã lưu ghi chú.');
    } catch (cause) { setError(cause); setStatus(''); }
  }
  return <article className={`${card} space-y-2 p-4`}>
    <h2 className="font-bold">{row.errorCode ?? row.skill}</h2>
    <p className="text-sm text-muted">{row.wrongCount} lần sai · Ôn từ {new Date(row.dueAt).toLocaleDateString('vi-VN')}{row.draft ? ' · Nháp' : ''}</p>
    <div className="flex flex-wrap gap-2">
      <button className={secondary} aria-expanded={reviewing} onClick={() => setReviewing(v => !v)}>{reviewing ? 'Ẩn lời giải' : 'Xem lời giải'}</button>
      <Link className={secondary} to={`/${row.skill.startsWith('structure-') ? 'structure' : 'practice'}?skill=${row.skill}`}>Luyện cùng chủ đề</Link>
    </div>
    {reviewing && (snapshot === null ? <p className="text-sm text-muted">Không tìm thấy bản ghi lời giải.</p>
      : snapshot ? <Suspense fallback={<p role="status">Đang mở lời giải…</p>}>
        <Explanation q={snapshot.question} grade={snapshot.grade} />
      </Suspense> : <p role="status">Đang mở lời giải…</p>)}
    <label className="block text-sm font-semibold">Ghi chú
      <textarea className={`${inputStyle} mt-1 resize-y`} rows={2} maxLength={4000} value={notes} onChange={e => { setNotes(e.target.value); setStatus(''); }} />
    </label>
    <button className={secondary} disabled={notes === row.notes} onClick={() => void update()}>Lưu ghi chú</button>
    {status && <p role="status" className="text-sm text-muted">{status}</p>}
    {error ? <ErrorNotice error={error} /> : null}
  </article>;
}

export function Review() {
  const [params] = useSearchParams();
  const [due, setDue] = useState(false);
  const [repeated, setRepeated] = useState(false);
  const rows = useLiveQuery(() => db.reviews.orderBy('dueAt').toArray());
  const skill = params.get('skill');
  const entries = rows?.filter(r => (authoring || !r.draft) && (!due || r.dueAt <= Date.now())
    && (!repeated || r.wrongCount >= 2) && (!skill || r.skill === skill));
  const dueAt = rows?.filter(r => (authoring || !r.draft) && r.dueAt <= Date.now()).length;
  return <>
    <PageHeader title="Sổ lỗi" description={dueAt === undefined ? undefined : `${dueAt} mục đến hạn ôn.`} />
    <div className={`${card} mb-4 flex flex-wrap gap-4 px-4 py-2`}>
      <label className="flex min-h-11 items-center gap-2 text-sm"><input type="checkbox" checked={due} onChange={e => setDue(e.target.checked)} /> Đến hạn</label>
      <label className="flex min-h-11 items-center gap-2 text-sm"><input type="checkbox" checked={repeated} onChange={e => setRepeated(e.target.checked)} /> Sai từ 2 lần</label>
      {skill && <Link className="inline-flex min-h-11 items-center text-sm text-brand hover:underline" to="/review">Xóa bộ lọc chủ đề</Link>}
    </div>
    {entries === undefined ? <p role="status">Đang tải sổ lỗi…</p> : !entries.length
      ? <Empty title="Không có lỗi phù hợp"><Link to="/practice" className={primary}>Mở luyện tập</Link></Empty>
      : <div className="grid gap-3 lg:grid-cols-2">{entries.map(row => <ReviewItem key={row.id} row={row} />)}</div>}
  </>;
}

export function Progress({ catalog }: { catalog: Catalog }) {
  const study = catalog.status === 'study';
  const history = useLiveQuery(() => loadLearningHistory(study ? 'study' : 'published'), [study]);
  const lessons = useLiveQuery(() => db.lessons.toArray());
  const finished = history?.attempts.filter(a => a.status === 'completed' && (authoring || !a.draft)) ?? [];
  const first = history?.first;
  const accuracy = first && first.total >= 20 ? `${Math.round(100 * first.correct / first.total)}%` : 'Chưa đủ mẫu';
  const skillTitles = new Map(catalog.skills.map(skill => [skill.id, skill.title]));
  return <>
    <PageHeader title="Thống kê học tập" description="Tiến độ dựa trên các phiên được lưu trên thiết bị này." />
    <div className="mb-5 grid gap-3 sm:grid-cols-3">
      {[
        ['Bài đã đánh dấu học xong', String(lessons?.filter(l => l.completed).length ?? 0)],
        ['Độ chính xác lần đầu', accuracy], ['Phiên đã nộp', String(finished.length)],
      ].map(([label, value]) => <div className={`${card} p-4`} key={label}>
        <p className="text-sm text-muted">{label}</p><p className="mt-2 text-xl font-bold">{value}</p></div>)}
    </div>
    {history && history.skills.length > 0 && <div className={`${card} mb-5 overflow-x-auto`} tabIndex={0}>
      <table className="w-full border-collapse text-left text-sm">
        <caption className="px-4 pt-4 pb-2 text-left text-lg font-bold">
          {study ? 'Kết quả tự học theo kỹ năng' : 'Mức độ nắm vững theo kỹ năng'}
        </caption>
        <thead className="bg-tint"><tr>{['Kỹ năng', 'Đúng lần đầu', 'Đúng trên câu độc lập', 'Nhóm câu đã làm', 'Đánh giá']
          .map(label => <th key={label} scope="col" className="p-3">{label}</th>)}</tr></thead>
        <tbody className="divide-y divide-line">{history.skills.map(skill => <tr key={skill.id}>
          <th scope="row" className="p-3 font-medium">{skillTitles.get(skill.id) ?? skill.id}</th>
          <td className="p-3">{skill.first.correct}/{skill.first.total}</td>
          <td className="p-3">{skill.unseen.total ? `${skill.unseen.correct}/${skill.unseen.total}` : 'Chưa có mẫu'}</td>
          <td className="p-3">{skill.families}</td>
          <td className="p-3">{skill.status}</td>
        </tr>)}</tbody>
      </table>
    </div>}
    {history === undefined ? <p role="status">Đang mở lịch sử…</p> : !finished.length
      ? <Empty title="Chưa có bài đã nộp" />
      : <div className={`${card} overflow-x-auto`} tabIndex={0}>
        <table className="w-full border-collapse text-left text-sm">
          <caption className="px-4 pt-4 pb-2 text-left text-lg font-bold">Lịch sử buổi học</caption>
          <thead className="bg-tint"><tr>{['Ngày nộp', 'Đúng', 'Nội dung', 'Lời giải'].map(t => <th scope="col" className="p-3" key={t}>{t}</th>)}</tr></thead>
          <tbody className="divide-y divide-line">{finished.map(a =>
            <tr key={a.id}>
              <td className="p-3">{new Date(a.submittedAt ?? a.updatedAt).toLocaleString('vi-VN')}</td>
              <td className="p-3">{Object.values(a.results).filter(g => g.correct).length}/{a.questions.length}</td>
              <td className="p-3">{a.draft ? 'Nháp' : a.questions[0]?.status === 'study' ? 'Tự học' : 'Đã phát hành'}</td>
              <td className="p-3"><Link className="font-medium text-brand underline" to={`/results/${a.id}`}>Mở kết quả</Link></td>
            </tr>)}</tbody>
        </table>
      </div>}
  </>;
}

export function Sources({ catalog }: { catalog: Catalog }) {
  const resources = [
    ['IIBC · Định dạng Listening & Reading', 'https://www.iibc-global.org/english/toeic/test/lr/about/format.html'],
    ['ETS · Tài nguyên luyện thi', 'https://www.ets.org/toeic/test-takers/prepare.html'],
    ['Cambridge · Quá khứ đơn và hiện tại hoàn thành', 'https://dictionary.cambridge.org/grammar/british-grammar/past-simple-or-present-perfect'],
    ['British Council · Mẫu mệnh đề và động từ', 'https://learnenglish.britishcouncil.org/free-resources/grammar/english-grammar-reference/clause-structure-verb-patterns'],
  ];
  return <>
    <PageHeader title="Nguồn và tình trạng nội dung" description="English 900 Study Lab là dự án học tập độc lập, không liên kết với ETS." />
    <section className={`${card} mb-4 space-y-3 p-5`}>
      <h2 className="text-xl font-bold">Giáo trình gốc</h2>
      <p>Tài liệu Word cung cấp mã chương, lý thuyết và ví dụ. Các ghi chú biên tập được lưu riêng để đối chiếu với bản gốc.</p>
      {(catalog.skills.length > 0 || catalog.mocks.length > 0) && <p className="text-sm text-muted">Phiên bản nội dung {catalog.version} · {catalog.skills.reduce((sum, s) => sum + s.approved, 0)} câu đã duyệt · {catalog.mocks.filter(e => e.ready).length} đề sẵn sàng</p>}
    </section>
    <section className={`${card} mb-4 space-y-3 p-5`}>
      <h2 className="text-xl font-bold">Cách tự học với bài mẫu</h2>
      <ol className="list-decimal space-y-2 pl-6">
        <li>Làm một cụm câu mẫu trước khi xem đáp án và ghi lại thời gian làm.</li>
        <li>Với câu nghe sai, ghi từ hoặc âm đã nghe nhầm. Với câu đọc sai, tìm câu trong bài làm bằng chứng rồi so lại với lựa chọn.</li>
        <li>Ở buổi sau, thử lại dạng câu bị sai bằng một cụm mới để kiểm tra xem lỗi còn lặp lại không.</li>
      </ol>
    </section>
    <section className={`${card} p-5`}><h2 className="text-xl font-bold">Tài liệu đối chiếu</h2>
      <ul className="mt-4 space-y-2">{resources.map(([title, href]) =>
        <li key={href}><a className="inline-flex min-h-11 items-center font-medium text-brand underline" href={href}>{title}</a></li>)}</ul>
    </section>
  </>;
}

export function Preferences() {
  const settings = useLiveQuery(() => db.settings.get('settings'));
  const [backup, setBackup] = useState<Backup>();
  const [reset, setReset] = useState(false);
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState('');
  const [error, setError] = useState<unknown>();
  const [storage, setStorage] = useState('');

  async function run(action: () => Promise<void>) {
    setBusy(true);
    setError(undefined);
    setStatus('');
    try { await action(); } catch (cause) { setError(cause); } finally { setBusy(false); }
  }
  function save(change: Partial<Settings>) {
    void run(async () => {
      await db.transaction('rw', db.settings, async () => {
        const previous = await db.settings.get('settings');
        await db.settings.put({ id: 'settings', theme: 'light', font: 'normal', reading: 'sans',
          ...previous, ...change, updatedAt: Date.now() });
      });
      setStatus('Đã lưu cài đặt.');
    });
  }
  return <>
    <PageHeader title="Cài đặt" description="Tùy chỉnh cách đọc và quản lý dữ liệu học trên thiết bị." />
    <div className="max-w-3xl space-y-4">
      {error ? <ErrorNotice error={error} /> : null}
      {status && <p role="status" className="text-good">{status}</p>}
      <section className={`${card} grid gap-3 p-5 sm:grid-cols-3`}>
        <h2 className="text-xl font-bold sm:col-span-3">Hiển thị</h2>
        <label className="text-sm font-semibold">Giao diện
          <select className={`${inputStyle} mt-1`} disabled={busy} value={settings?.theme ?? 'light'}
            onChange={e => save({ theme: e.target.value as Settings['theme'] })}><option value="light">Sáng</option><option value="dark">Tối</option></select>
        </label>
        <label className="text-sm font-semibold">Cỡ chữ
          <select className={`${inputStyle} mt-1`} disabled={busy} value={settings?.font ?? 'normal'}
            onChange={e => save({ font: e.target.value as Settings['font'] })}><option value="normal">Tiêu chuẩn</option><option value="large">Lớn</option></select>
        </label>
        <label className="text-sm font-semibold">Chữ trong bài đọc
          <select className={`${inputStyle} mt-1`} disabled={busy} value={settings?.reading ?? 'sans'}
            onChange={e => save({ reading: e.target.value as Settings['reading'] })}><option value="sans">Không chân</option><option value="serif">Có chân</option></select>
        </label>
      </section>
      <section className={`${card} space-y-3 p-5`}>
        <h2 className="text-xl font-bold">Sao lưu tiến độ</h2>
        <p className="text-sm text-muted">Tệp JSON chứa lượt làm bài, ghi chú và cài đặt. Trình duyệt đọc tệp ngay trên thiết bị.</p>
        <button className={primary} disabled={busy} onClick={() => void run(async () => {
          const data = await exportBackup();
          const url = URL.createObjectURL(new Blob([JSON.stringify(data)], { type: 'application/json' }));
          const anchor = document.createElement('a');
          anchor.href = url;
          anchor.download = `progress-backup-${new Date().toISOString().slice(0, 10)}.json`;
          anchor.click();
          setTimeout(() => URL.revokeObjectURL(url), 5000);
          setStatus('Đã tạo bản sao lưu.');
        })}>Xuất bản sao lưu</button>
        <label className="block text-sm font-semibold">Chọn bản sao để nhập
          <input type="file" accept="application/json,.json" className={`${inputStyle} mt-1 file:mr-2 file:font-semibold`} disabled={busy}
            onChange={event => {
              const file = event.currentTarget.files?.[0];
              event.currentTarget.value = '';
              setBackup(undefined);
              if (file) void run(async () => {
                if (file.size > 30_000_000) throw new Error('Bản sao lưu vượt quá 30 MB.');
                setBackup(await parseBackup(await file.text()));
              });
            }} />
        </label>
        {backup && <div className="space-y-3 rounded-lg bg-tint p-4">
          <p>{backup.attempts.length} phiên, {backup.reviews.length} lỗi, {backup.lessons.length} bài học và {backup.lexemes.length} thẻ từ.</p>
          <button className={primary} disabled={busy} onClick={() => void run(async () => {
            const result = await mergeBackup(backup);
            setBackup(undefined);
            setStatus(`Đã nhập ${result.added} mục. ${result.conflicts} phiên xung đột giữ bản trên thiết bị.`);
          })}>Hợp nhất bản sao lưu</button>
        </div>}
      </section>
      <section className={`${card} space-y-3 p-5`}>
        <h2 className="text-xl font-bold">Lưu trữ trên thiết bị</h2>
        <div className="flex flex-wrap gap-2">
          <button className={secondary} disabled={busy} onClick={() => void run(async () => {
            const estimate = await navigator.storage.estimate();
            setStorage(`Đã dùng khoảng ${Math.ceil((estimate.usage ?? 0) / 1048576)} MB.`);
          })}>Kiểm tra dung lượng</button>
          <button className={secondary} disabled={busy} onClick={() => void run(async () => {
            setStorage(await navigator.storage.persist() ? 'Trình duyệt đã cấp lưu trữ lâu dài.' : 'Trình duyệt chưa cấp lưu trữ lâu dài.');
          })}>Xin lưu trữ lâu dài</button>
          <button className={`${secondary} text-bad`} disabled={busy} onClick={() => setReset(true)}>Xóa dữ liệu học</button>
        </div>
        {storage && <p role="status" className="text-sm text-muted">{storage}</p>}
      </section>
    </div>
    {reset && <Confirm title="Xóa toàn bộ dữ liệu học?" confirm="Xác nhận xóa" onClose={() => setReset(false)}
      onConfirm={() => { setReset(false); void run(async () => { await clearProgress(); setStatus('Đã xóa dữ liệu học.'); }); }}>
      Thao tác này xóa lịch sử, bài đã học, sổ lỗi, lịch ôn và cài đặt. Hãy xuất bản sao nếu muốn lưu dữ liệu.
    </Confirm>}
  </>;
}
