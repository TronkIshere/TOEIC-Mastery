import { Component, lazy, Suspense, useEffect, useState } from 'react';
import type { ReactNode } from 'react';
import { Link, NavLink, Outlet, Route, Routes, useLocation, useNavigate } from 'react-router-dom';
import {
  Activity, BookOpen, Bookmark, ChartNoAxesCombined, ClipboardCheck, GraduationCap, Headphones,
  House, LibraryBig, ListChecks, Menu, Network, Search, Settings, X,
} from 'lucide-react';
import { useLiveQuery } from 'dexie-react-hooks';
import { loadCatalog, loadNodes } from './content';
import type { Catalog, Node } from './content';
import { db } from './storage';
import { Empty, ErrorNotice, inputStyle, primary, useResource } from './common/ui';
import { Dashboard } from './dashboard';

const Learn = lazy(() => import('./learn').then(m => ({ default: m.Learn })));
const Vocabulary = lazy(() => import('./vocabulary'));
const VocabularyQuiz = lazy(() => import('./vocabulary-quiz-page'));
const Setup = lazy(() => import('./practice').then(m => ({ default: m.Setup })));
const Session = lazy(() => import('./practice').then(m => ({ default: m.Session })));
const Results = lazy(() => import('./practice').then(m => ({ default: m.Results })));
const Mocks = lazy(() => import('./mocks').then(m => ({ default: m.Mocks })));
const MockSetup = lazy(() => import('./mocks').then(m => ({ default: m.MockSetup })));
const Review = lazy(() => import('./progress').then(m => ({ default: m.Review })));
const Progress = lazy(() => import('./progress').then(m => ({ default: m.Progress })));
const Sources = lazy(() => import('./progress').then(m => ({ default: m.Sources })));
const Preferences = lazy(() => import('./progress').then(m => ({ default: m.Preferences })));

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
  return /dynamically imported module|dynamic import|importing a module script|module script failed|unable to preload css/i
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
    const exam = window.location.hash.startsWith('#/exam/');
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

function AppShell({ storageError }: { storageError: string }) {
  const [menu, setMenu] = useState(false);
  const [search, setSearch] = useState('');
  const location = useLocation();
  const navigate = useNavigate();
  const exam = location.pathname.startsWith('/exam/');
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
  }, [location.pathname]);
  return <>
    <a href="#page" onClick={event => { event.preventDefault(); document.getElementById('page')?.focus(); }}
      className="sr-only z-50 rounded bg-panel p-3 focus:not-sr-only focus:absolute focus:top-2 focus:left-2">Đến nội dung chính</a>
    <header className="border-b border-line bg-panel">
      <div className="mx-auto flex min-h-17 max-w-[100rem] flex-wrap items-center gap-3 px-4 py-2 md:px-6">
        <Link to="/" className="flex min-h-11 items-center gap-2.5 whitespace-nowrap text-base font-bold tracking-tight" onClick={() => setMenu(false)}>
          <span className="grid size-9 place-items-center rounded-lg bg-brand-solid text-white"><BookOpen size={19} aria-hidden="true" /></span>
          English 900 Study Lab
        </Link>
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
          {nav.map(({ to, label, Icon }) => <NavLink key={to} to={to} end={to === '/'} onClick={() => setMenu(false)}
            className={({ isActive }) => `flex min-h-11 items-center gap-3 rounded-lg px-3 text-sm font-medium ${isActive
              ? 'bg-tint font-semibold text-brand' : 'text-muted hover:bg-canvas hover:text-ink'}`}>
            <Icon size={17} aria-hidden="true" />{label}
          </NavLink>)}
        </nav>
      </aside>}
      <main id="page" tabIndex={-1} className="min-h-[80vh] min-w-0 px-4 py-7 outline-none md:px-7 xl:px-10">
        {storageError && <div className="mb-4"><ErrorNotice error={new Error(storageError)} /></div>}
        <Boundary key={location.pathname}><Suspense fallback={<p role="status">Đang tải màn hình…</p>}><Outlet /></Suspense></Boundary>
      </main>
    </div>
  </>;
}

export function App() {
  const [storageError, setStorageError] = useState('');
  useEffect(() => {
    let cancelled = false;
    db.open().catch(() => {
      if (!cancelled) setStorageError('Không mở được IndexedDB. Bạn có thể đọc nội dung. Các thao tác ghi tiến độ cần quyền lưu trữ.');
    });
    return () => { cancelled = true; };
  }, []);
  const content = useResource('catalog', async (): Promise<{ catalog: Catalog; nodes: Node[] }> => {
    const catalog = await loadCatalog();
    return { catalog, nodes: catalog.version === 'unreleased' ? [] : await loadNodes(catalog.version) };
  });
  if (content.error) return <div className="p-6"><ErrorNotice error={content.error} retry={content.retry} /></div>;
  if (!content.value) return <p className="p-6" role="status">Đang tải giáo trình…</p>;
  const { catalog, nodes } = content.value;
  return <Routes><Route element={<AppShell storageError={storageError} />}>
    <Route index element={<Dashboard catalog={catalog} nodes={nodes} />} />
    <Route path="learn" element={<Learn catalog={catalog} nodes={nodes} />} />
    <Route path="learn/:nodeId" element={<Learn catalog={catalog} nodes={nodes} />} />
    <Route path="structure" element={<Setup catalog={catalog} area="structure" nodes={nodes} />} />
    <Route path="practice" element={<Setup catalog={catalog} area="practice" nodes={nodes} />} />
    <Route path="tests" element={<Setup catalog={catalog} area="tests" nodes={nodes} />} />
    <Route path="skills/listening" element={<Setup catalog={catalog} area="listening" nodes={nodes} />} />
    <Route path="skills/reading" element={<Setup catalog={catalog} area="reading" nodes={nodes} />} />
    <Route path="session/:sessionId" element={<Session />} />
    <Route path="results/:attemptId" element={<Results />} />
    <Route path="vocabulary" element={<Vocabulary catalog={catalog} nodes={nodes} />} />
    <Route path="vocabulary/quiz" element={<VocabularyQuiz catalog={catalog} />} />
    <Route path="mocks" element={<Mocks catalog={catalog} />} />
    <Route path="mocks/:examId/setup" element={<MockSetup catalog={catalog} />} />
    <Route path="exam/:sessionId" element={<Session />} />
    <Route path="review" element={<Review />} />
    <Route path="progress" element={<Progress catalog={catalog} />} />
    <Route path="sources" element={<Sources catalog={catalog} />} />
    <Route path="settings" element={<Preferences />} />
    <Route path="*" element={<Empty title="Không tìm thấy trang"><Link to="/" className={primary}>Về trang chủ</Link></Empty>} />
  </Route></Routes>;
}
