import { useLoading } from './loading';
import { Fragment, useEffect, useId, useRef, useState } from 'react';
import type { ReactNode } from 'react';
import { Link } from './navigation';
import { ArrowRight, CircleAlert } from 'lucide-react';

export const primary = 'inline-flex min-h-11 items-center justify-center gap-2 rounded-lg bg-brand-solid px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-brand-hover disabled:cursor-not-allowed disabled:opacity-50';
export const secondary = 'inline-flex min-h-11 items-center justify-center gap-2 rounded-lg border border-line bg-panel px-4 py-2.5 text-sm font-semibold text-ink transition hover:border-brand hover:text-brand disabled:cursor-not-allowed disabled:opacity-50';
export const inputStyle = 'min-h-11 w-full rounded-lg border border-line bg-panel px-3 py-2 text-ink placeholder:text-muted';
export const card = 'rounded-xl border border-line bg-panel';

export function DataTable({ caption, headers, rows, showCaption, lang, rowDetails }: {
  caption: string; headers: string[]; rows: string[][]; showCaption?: boolean; lang?: string;
  rowDetails?: (row: string[]) => ReactNode;
}) {
  const [openRow, setOpenRow] = useState('');
  const tableId = useId();
  return <div className="max-w-full overflow-x-auto rounded-lg border border-line" tabIndex={0}>
    <table className="w-full border-collapse text-left text-sm" lang={lang}>
      <caption className={showCaption ? 'p-3 text-left font-semibold' : 'sr-only'}>{caption}</caption>
      <thead className="bg-tint"><tr>{headers.map((cell, i) => <th scope="col" className="min-w-32 p-3" key={i}>{cell}</th>)}</tr></thead>
      <tbody className="divide-y divide-line">{rows.map((row, i) => {
        const rowKey = JSON.stringify(row);
        const shown = openRow === rowKey;
        return <Fragment key={i}>
          <tr>{row.map((cell, j) => <td key={j} className="p-3 align-top break-words">
            {rowDetails && j === 0 ? <button type="button" className="cursor-pointer text-left text-brand underline"
              aria-expanded={shown} aria-controls={shown ? `${tableId}-${i}` : undefined}
              onClick={() => setOpenRow(shown ? '' : rowKey)}>{cell === '—' ? `Họ từ ${row[1]}` : cell}</button> : cell}
          </td>)}</tr>
          {rowDetails && shown && <tr id={`${tableId}-${i}`}><td colSpan={headers.length} className="bg-tint p-3">{rowDetails(row)}</td></tr>}
        </Fragment>;
      })}</tbody>
    </table>
  </div>;
}

export function PageHeader({ title, description, children }: { title: string; description?: string; children?: ReactNode }) {
  return <header className="mb-7 flex flex-wrap items-end justify-between gap-4">
    <div><h1 className="text-3xl font-bold tracking-tight sm:text-4xl">{title}</h1>
      {description && <p className="mt-2 max-w-prose text-muted">{description}</p>}</div>
    {children}
  </header>;
}

export function Empty({ title, children }: { title: string; children?: ReactNode }) {
  return <section className={`${card} border-dashed p-6 sm:p-8`}>
    <h2 className="font-semibold">{title}</h2><div className="mt-2 text-sm text-muted">{children}</div>
  </section>;
}

export function ErrorNotice({ error, retry }: { error: unknown; retry?: () => void }) {
  return <div role="alert" className="flex flex-wrap items-center gap-3 rounded-lg border border-bad/30 bg-bad/5 p-4 text-sm text-bad">
    <CircleAlert size={18} aria-hidden="true" />
    <span>{error instanceof Error ? error.message : 'Không thể thực hiện thao tác.'}</span>
    {retry && <button className={secondary} onClick={retry}>Thử lại</button>}
  </div>;
}

export function TextLink({ to, children }: { to: string; children: ReactNode }) {
  return <Link className="inline-flex min-h-11 items-center gap-2 font-semibold text-brand hover:underline" to={to}>
    {children}<ArrowRight size={15} aria-hidden="true" />
  </Link>;
}

export function Confirm({ title, children, confirm, onConfirm, onClose }: {
  title: string; children: ReactNode; confirm: string; onConfirm: () => void; onClose: () => void;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const dialog = ref.current!;
    dialog.showModal();
    return () => dialog.close();
  }, []);
  return <dialog ref={ref} aria-labelledby="confirm-title" onCancel={onClose}
    className="m-auto w-[min(32rem,calc(100%-2rem))] rounded-xl border border-line bg-panel p-6 text-ink backdrop:bg-ink/45">
    <h2 id="confirm-title" className="text-xl font-bold">{title}</h2>
    <div className="mt-2 text-muted">{children}</div>
    <div className="mt-6 flex flex-wrap justify-end gap-2">
      <button autoFocus className={secondary} onClick={onClose}>Quay lại</button>
      <button className={primary} onClick={onConfirm}>{confirm}</button>
    </div>
  </dialog>;
}

export function useResource<T>(key: string, load: () => Promise<T>) {
  const [request, setRequest] = useState(0);
  const [state, setState] = useState<{ token: string; value?: T; error?: unknown }>({ token: '' });
  const loader = useRef(load);
  loader.current = load;
  const token = `${key}:${request}`;
  useLoading(state.token !== token);
  useEffect(() => {
    let active = true;
    loader.current().then(value => {
      if (active) setState({ token, value });
    }, error => {
      if (active) setState({ token, error });
    });
    return () => { active = false; };
  }, [token]);
  return { ...(state.token === token ? state : {}), retry: () => setRequest(n => n + 1) };
}
