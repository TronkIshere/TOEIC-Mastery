import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

export default defineConfig(({ mode }) => ({
  plugins: [react(), tailwindcss()],
  base: process.env.VITE_BASE_PATH || '/',
  publicDir: mode === 'authoring' ? '.authoring' : 'public',
  define: { __AUTHORING__: mode === 'authoring' },
  server: { fs: { deny: ['.env', '.env.*', '**/.git/**', '**/question-book/**', '**/content/source/**', '**/content/questions/**', '**/content/stimuli/**', '**/content/exams/**', '**/content/editorial/**'] } },
}));
