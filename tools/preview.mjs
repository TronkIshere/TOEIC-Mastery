import { createServer } from 'node:http';
import sirv from 'sirv';

const dir = process.argv.includes('--authoring') ? 'dist-authoring' : 'dist';
const serve = sirv(dir, { dev: true });
const base = (process.env.SITE_BASE_PATH ?? '/').replace(/\/$/, '');
const port = Number(process.env.TOEIC_E2E_PORT ?? 4173);
createServer((request, response) => {
  const url = new URL(request.url, 'http://localhost');
  if (url.pathname === base || url.pathname.startsWith(base + '/')) {
    const relative = url.pathname.slice(base.length) || '/';
    request.url = relative + (relative.endsWith('/') ? 'index.html' : '') + url.search;
    return serve(request, response);
  }
  response.writeHead(404).end();
}).listen(port, 'localhost', () => console.log(`http://localhost:${port}${base}/`));
