import { Component, useEffect, useMemo, useState } from 'react';
import type { ReactNode } from 'react';
import { LessonUrls, Link, useNavigate } from './common/navigation';
import {
  Activity, BookOpen, Bookmark, ChartNoAxesCombined, ClipboardCheck, GraduationCap, Headphones,
  House, LibraryBig, ListChecks, Menu, Network, Search, Settings, X,
} from 'lucide-react';
import { useLiveQuery } from 'dexie-react-hooks';
import { useRouter } from 'next/router';
import { assetUrl, loadCatalog, loadNodes } from './content';
import type { Catalog, Node } from './content';
import { db } from './storage';
import { AchievementNotice } from './achievement-notice';
import { ErrorNotice, inputStyle, primary, useResource } from './common/ui';


const nav = [
  { label: 'Trang chủ', to: '/', Icon: House },
  { label: 'Học theo chương', to: '/learn', Icon: BookOpen },
  { label: 'Phân tích cấu trúc', to: '/structure', Icon: Network },
  { label: 'Luyện tập', to: '/practice', Icon: ListChecks },
  { label: 'Kiểm tra', to: '/tests', Icon: ClipboardCheck },
  { label: 'Từ vựng', to: '/vocabulary', Icon: LibraryBig },
  { label: 'Luyện nghe', to: '/skills/listening', Icon: Headphones },
  { label: 'Luyện đọc', to: '/skills/reading', Icon: BookOpen },
  { label: 'Thi thử', to: '/mocks', Icon: GraduationCap },
  { label: 'Sổ lỗi', to: '/review', Icon: Bookmark },
  { label: 'Thống kê', to: '/progress', Icon: ChartNoAxesCombined },
  { label: 'Nguồn', to: '/sources', Icon: LibraryBig },
  { label: 'Cài đặt', to: '/settings', Icon: Settings },
];

function isModuleLoadError(error: Error) {
  return /ChunkLoadError|Loading chunk|dynamically imported module|dynamic import|importing a module script|module script failed|unable to preload css/i
    .test(error.message);
}

function refreshApp() {
  const url = new URL(window.location.href);
  url.searchParams.set('_refresh', String(Date.now()));
  window.location.replace(url);
}

class Boundary extends Component<{ children: ReactNode }, { error?: Error }> {
  state: { error?: Error } = {};
  static getDerivedStateFromError(error: Error) { return { error }; }
  componentDidCatch(error: Error) {
    const lastRefresh = Number(new URL(window.location.href).searchParams.get('_refresh'));
    const exam = /\/exam\/?$/.test(window.location.pathname);
    if (isModuleLoadError(error) && navigator.onLine && !exam && Date.now() - lastRefresh > 60_000) {
      refreshApp();
    }
  }
  render() {
    const error = this.state.error;
    const moduleError = error && isModuleLoadError(error);
    return error
      ? <div className="space-y-4"><ErrorNotice
        error={moduleError ? new Error('Không tải được màn hình. Tải lại ứng dụng để mở phiên bản mới nhất.') : error}
        retry={moduleError ? refreshApp : () => this.setState({ error: undefined })} />
        <Link className={primary} to="/">Về trang chủ</Link></div>
      : this.props.children;
  }
}

function AppShell({ storageError, loading, children }: { storageError: string; loading: boolean; children: ReactNode }) {
  const [menu, setMenu] = useState(false);
  const [search, setSearch] = useState('');
  const router = useRouter();
  const pathname = router.asPath.split(/[?#]/)[0].replace(/\/$/, '') || '/';
  const navigate = useNavigate();
  const exam = pathname === '/exam';
  const settings = useLiveQuery(() => db.settings.get('settings').then(row => row ?? null).catch(() => null));
  useEffect(() => {
    document.documentElement.dataset.motion = settings === undefined || settings?.motion === false || exam ? 'off' : 'on';
    document.documentElement.dataset.theme = settings?.theme ?? 'light';
    document.documentElement.dataset.font = settings?.font ?? 'normal';
    document.documentElement.dataset.reading = settings?.reading ?? 'sans';
  }, [settings, exam]);
  useEffect(() => {
    document.getElementById('page')?.focus({ preventScroll: true });
    window.scrollTo(0, 0);
  }, [pathname]);
  return <>
    <a href="#page" onClick={event => { event.preventDefault(); document.getElementById('page')?.focus(); }}
      className="sr-only z-50 rounded bg-panel p-3 focus:not-sr-only focus:absolute focus:top-2 focus:left-2">Đến nội dung chính</a>
    <header className="border-b border-line bg-panel">
      <div className="mx-auto flex min-h-17 max-w-[100rem] flex-wrap items-center gap-3 px-4 py-2 md:px-6">
        <Link to="/" aria-label="English 900 Study Lab" className="flex min-h-11 items-center gap-2.5 rounded-lg whitespace-nowrap" onClick={() => setMenu(false)}>
          <img src={assetUrl('english-900.svg')} alt="" width="40" height="40" className="size-10" />
          <span className="text-lg leading-none font-extrabold tracking-[-0.04em]">
            English <span className="text-brand">900</span>
            <span className="mt-1 block text-[0.625rem] font-bold tracking-[0.27em] text-muted uppercase">Study Lab</span>
          </span>
        </Link>
        {loading && <div role="status" className="startup-loader flex items-center gap-2 whitespace-nowrap text-sm font-semibold text-brand max-lg:ml-auto lg:order-last">
          <span aria-hidden="true" className="size-6 rounded-full border-[3px] border-line border-t-brand border-r-brand motion-safe:animate-spin" />
          <span className="sr-only min-[380px]:not-sr-only">Đang tải…</span>
        </div>}
        {!exam && <><button className="ml-auto inline-flex size-11 items-center justify-center rounded-lg border border-line lg:hidden"
          aria-label={menu ? 'Đóng điều hướng' : 'Mở điều hướng'} aria-controls="main-nav" aria-expanded={menu}
          onClick={() => setMenu(value => !value)}>{menu ? <X size={20} /> : <Menu size={20} />}</button>
        <form className="relative w-full lg:ml-6 lg:w-88" role="search" onSubmit={e => {
          e.preventDefault();
          setMenu(false);
          navigate(`/learn?q=${encodeURIComponent(search)}`);
        }}>
          <Search className="pointer-events-none absolute top-3.5 left-3 text-muted" size={16} aria-hidden="true" />
          <input aria-label="Tìm bài học" type="search" className={`${inputStyle} bg-canvas pl-9 text-sm`}
            placeholder="Tìm chương, quy tắc, kỹ năng" value={search} onChange={event => setSearch(event.target.value)} />
        </form></>}
        <span className="ml-auto hidden items-center gap-2 text-xs font-medium text-muted lg:flex">
          <Activity size={15} aria-hidden="true" />{storageError ? 'Lưu trữ gặp lỗi' : 'Lưu trên thiết bị'}
        </span>
      </div>
    </header>
    <div className={`mx-auto max-w-[100rem] ${exam ? '' : 'lg:grid lg:grid-cols-[15rem_minmax(0,1fr)]'}`}>
      {!exam && <aside className={`${menu ? 'block' : 'hidden'} border-b border-line bg-panel lg:block lg:border-r lg:border-b-0`}
        onKeyDown={event => { if (event.key === 'Escape') setMenu(false); }}>
        <nav id="main-nav" aria-label="Điều hướng chính" className="grid gap-0.5 p-3 sm:grid-cols-2 lg:sticky lg:top-0 lg:grid-cols-1 lg:p-4">
          {nav.map(({ to, label, Icon }) => {
            const isActive = pathname === to || pathname.startsWith(`${to}/`);
            return <Link key={to} to={to} aria-current={isActive ? 'page' : undefined} onClick={() => setMenu(false)}
              className={`flex min-h-11 items-center gap-3 rounded-lg px-3 text-sm font-medium ${isActive
                ? 'bg-tint font-semibold text-brand' : 'text-muted hover:bg-canvas hover:text-ink'}`}>
              <Icon size={17} aria-hidden="true" />{label}
          </Link>;
          })}
        </nav>
      </aside>}
      <main id="page" tabIndex={-1} className="min-h-[80vh] min-w-0 px-4 py-7 outline-none md:px-7 xl:px-10">
        {storageError && <div className="mb-4"><ErrorNotice error={new Error(storageError)} /></div>}
        <Boundary key={pathname}>{children}</Boundary>
      </main>
    </div>
  </>;
}

export type StudyProps = { catalog: Catalog; nodes: Node[] };

export function App({ children, preview }: {
  children: (data: StudyProps) => ReactNode; preview: ReactNode;
}) {
  const [storageError, setStorageError] = useState('');
  useEffect(() => {
    let cancelled = false;
    db.open().catch(() => {
      if (!cancelled) setStorageError('Không mở được IndexedDB. Bạn có thể đọc nội dung. Các thao tác ghi tiến độ cần quyền lưu trữ.');
    });
    return () => { cancelled = true; };
  }, []);
  const content = useResource('catalog', async (): Promise<StudyProps> => {
    const catalog = await loadCatalog();
    return { catalog, nodes: catalog.version === 'unreleased' ? [] : await loadNodes(catalog.version) };
  });
  const lessonUrls = useMemo(() => new Map(content.value?.nodes.map(node =>
    [`/learn/${node.id}`, `/learn/${node.code || node.id}/`])), [content.value]);
  return <>
    {content.value?.catalog.status === 'study' && <AchievementNotice {...content.value} />}
    <AppShell storageError={storageError} loading={!content.value && !content.error}>
      {content.error ? <ErrorNotice error={content.error} retry={content.retry} />
        : content.value ? <LessonUrls.Provider value={lessonUrls}>{children(content.value)}</LessonUrls.Provider> : preview}
    </AppShell>
  </>;
}
