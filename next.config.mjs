const basePath = (process.env.SITE_BASE_PATH ?? '').replace(/\/$/, '');
const authoring = process.env.NEXT_PUBLIC_AUTHORING === 'true';

/** @type {import('next').NextConfig} */
export default {
  output: 'export',
  distDir: authoring ? 'dist-authoring' : 'dist',
  basePath,
  trailingSlash: true,
  reactStrictMode: true,
  images: { unoptimized: true },
  experimental: { cpus: 2 },
  env: {
    NEXT_PUBLIC_BASE_PATH: basePath,
    NEXT_PUBLIC_SITE_URL: (process.env.SITE_URL ?? 'https://tronkishere.github.io/TOEIC-Mastery').replace(/\/$/, ''),
  },
};
