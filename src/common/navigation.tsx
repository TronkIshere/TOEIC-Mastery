import NextLink from 'next/link';
import { useRouter } from 'next/router';
import { createContext, useCallback, useContext, useMemo, type ComponentProps } from 'react';

export const LessonUrls = createContext<ReadonlyMap<string, string>>(new Map());

type LinkProps = Omit<ComponentProps<typeof NextLink>, 'href'> & { to: string };

export function Link({ to, ...props }: LinkProps) {
  const lessons = useContext(LessonUrls);
  return <NextLink href={lessons.get(to) ?? to} prefetch={false} {...props} />;
}

export function useNavigate() {
  const router = useRouter();
  return useCallback((url: string, options?: { replace?: boolean }) => {
    if (options?.replace) void router.replace(url);
    else void router.push(url);
  }, [router]);
}

export function useRouteParams() {
  const { query } = useRouter();
  const single = (value?: string | string[]) => typeof value === 'string' ? value : undefined;
  const id = single(query.id);
  return { nodeId: single(query.nodeId), examId: single(query.examId), sessionId: id, attemptId: id };
}

export function useSearchParams() {
  const router = useRouter();
  const [path, ...parts] = router.asPath.split('#')[0].split('?');
  const query = parts.join('?');
  const params = useMemo(() => new URLSearchParams(query), [query]);
  function update(next: URLSearchParams | Record<string, string>, options?: { replace?: boolean }) {
    const search = new URLSearchParams(next).toString();
    const url = search ? `${path}?${search}` : path;
    const settings = { shallow: true, scroll: false };
    if (options?.replace) void router.replace(url, undefined, settings);
    else void router.push(url, undefined, settings);
  }
  return [params, update] as const;
}
