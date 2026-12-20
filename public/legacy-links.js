// Old bookmarks used the fragment as the entire route, including its filters.
(() => {
  const base = new URL('.', document.currentScript.src);
  const redirect = () => {
    if (!/^#\/(?!\/)/.test(location.hash)) return;
    const target = new URL(location.hash.slice(2) || './', base);
    if (target.origin !== base.origin || !target.pathname.startsWith(base.pathname)) return;
    const path = target.pathname.slice(base.pathname.length).replace(/\/$/, '');
    const session = /^(session|results|exam)\/([\w-]+)$/.exec(path);
    if (session) target.searchParams.set('id', session[2]);
    target.pathname = base.pathname + (session ? session[1] + '/' : path ? path + '/' : '');
    location.replace(target.href);
  };
  // A stale entry page may refer to scripts removed by a newer deployment.
  window.addEventListener('error', event => {
    const script = event.target;
    if (!(script instanceof HTMLScriptElement) || !script.src.startsWith(base.href + '_next/static/chunks/')) return;
    const url = new URL(location.href);
    if (url.pathname.startsWith(base.pathname + 'exam/') || !navigator.onLine || url.searchParams.has('_refresh')) return;
    url.searchParams.set('_refresh', String(Date.now()));
    location.replace(url.href);
  }, true);
  redirect();
  window.addEventListener('hashchange', redirect);
})();
