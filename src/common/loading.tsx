import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react';
import { useRouter } from 'next/router';

export const PageLoading = createContext(false);
const LoadingContext = createContext<(() => () => void) | null>(null);

export function useLoading(pending: boolean) {
  const begin = useContext(LoadingContext);
  useEffect(() => {
    if (pending) return begin?.();
  }, [pending, begin]);
}

export function LoadingProvider({ initial, children }: { initial: boolean; children: ReactNode }) {
  const { events } = useRouter();
  const [pending, setPending] = useState(0);
  const [navigating, setNavigating] = useState(false);
  const begin = useCallback(() => {
    setPending(count => count + 1);
    return () => setPending(count => count - 1);
  }, []);

  useEffect(() => {
    let current: string | undefined;
    let started = 0;
    let timer: number | undefined;
    function start(url: string, { shallow }: { shallow: boolean }) {
      if (shallow) return;
      window.clearTimeout(timer);
      current = url;
      started = performance.now();
      setNavigating(true);
    }
    function finish(url: string) {
      if (url !== current) return;
      current = undefined;
      // Keep cached navigations visible briefly without delaying the destination.
      timer = window.setTimeout(() => setNavigating(false), Math.max(0, 220 - (performance.now() - started)));
    }
    const fail = (_error: unknown, url: string) => finish(url);
    events.on('routeChangeStart', start);
    events.on('routeChangeComplete', finish);
    events.on('routeChangeError', fail);
    return () => {
      window.clearTimeout(timer);
      events.off('routeChangeStart', start);
      events.off('routeChangeComplete', finish);
      events.off('routeChangeError', fail);
    };
  }, [events]);

  const loading = initial || navigating || pending > 0;
  return <LoadingContext.Provider value={begin}>
    {loading && <div role="status"
      className="page-loader pointer-events-none fixed inset-0 z-50 grid place-items-center bg-navy/10">
      <div className="grid size-20 place-items-center rounded-full border border-line bg-panel shadow-lg">
        <span aria-hidden="true" className="size-12 rounded-full border-[5px] border-line border-r-brand border-t-brand motion-safe:animate-spin" />
        <span className="sr-only">Đang tải…</span>
      </div>
    </div>}
    <PageLoading.Provider value={loading}>{children}</PageLoading.Provider>
  </LoadingContext.Provider>;
}
