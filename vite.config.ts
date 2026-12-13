import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// base: './' — GitHub Pages 의 하위 경로(/couples_budget/)와
// dist/index.html 을 파일로 직접 열 때 모두 자산 경로가 맞도록 상대 경로로 빌드한다.
export default defineConfig({
  base: './',
  plugins: [react()],
  build: {
    outDir: 'dist',
    sourcemap: false,
    target: 'es2020',
  },
  server: {
    port: 5173,
    open: false,
  },
});
