import { defineConfig } from 'vitest/config';
import react from '@vitejs/plugin-react';
import { viteSingleFile } from 'vite-plugin-singlefile';

export default defineConfig(({ mode }) => ({
  plugins: [react(), ...(mode === 'single' ? [viteSingleFile()] : [])],
  build: {
    outDir: mode === 'single' ? 'dist-single' : 'dist',
    // Vite's preload polyfill calls fetch(); the app must contain no network calls.
    modulePreload: { polyfill: false },
    chunkSizeWarningLimit: 8000,
  },
  test: { include: ['src/**/*.test.{ts,tsx}'] },
}));
