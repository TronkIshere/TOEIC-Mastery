import { cpSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const authoring = process.env.NEXT_PUBLIC_AUTHORING === 'true';
const dir = authoring ? 'dist-authoring' : 'dist';
if (authoring) {
  const { version } = JSON.parse(readFileSync('.authoring/content/manifest.json', 'utf8'));
  if (!/^authoring-[a-f0-9]+$/.test(version)) throw new Error('Expected a local authoring build');
  for (const path of ['content/manifest.json', `content/releases/${version}`, 'media']) {
    cpSync(join('.authoring', path), join(dir, path), { recursive: true });
  }
} else {
  const canonical = new Set();
  for (const file of readdirSync(dir, { recursive: true })) {
    if (!file.endsWith('index.html')) continue;
    const html = readFileSync(join(dir, file), 'utf8');
    const url = html.match(/<link rel="canonical" href="([^"]+)"/)?.[1];
    if (url) canonical.add(url);
  }
  if (!canonical.size) throw new Error('No canonical pages were exported');
  const entries = [...canonical].sort().map(url => `  <url><loc>${url}</loc></url>`);
  writeFileSync(join(dir, 'sitemap.xml'), [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">',
    ...entries, '</urlset>', '',
  ].join('\n'));
  console.log(`Exported ${entries.length} canonical pages`);
}
writeFileSync(join(dir, '.nojekyll'), '');
