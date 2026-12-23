import { readFileSync } from 'node:fs';
import { defineConfig } from 'vitest/config';
import type { Plugin } from 'vite';
import react from '@vitejs/plugin-react';
import { viteSingleFile } from 'vite-plugin-singlefile';

/** The offline copy is one file that people download, so it gets a real name. */
const nameSingleFile: Plugin = {
  name: 'name-single-file', enforce: 'post',
  generateBundle(_, bundle) { bundle['index.html'].fileName = 'OpenSentence.html'; },
};

/** The bundler drops license comments, but the libraries' licenses require the notices to travel with every copy. */
const LICENSES = ['react/LICENSE', 'react-dom/LICENSE', 'scheduler/LICENSE', 'idb-keyval/LICENCE'];
const licenseNotices: Plugin = {
  name: 'license-notices', apply: 'build',
  transformIndexHtml: { order: 'post', handler: html => {
    const notices = LICENSES.map(f => `${f.split('/')[0]}\n\n${readFileSync(`node_modules/${f}`, 'utf8').trim()}`).join('\n\n\n').replaceAll('--', '- -');
    return html.replace('</body>', () => `</body>\n<!-- OpenSentence includes these libraries.\n\n${notices}\n-->`);
  } },
};

export default defineConfig(({ mode }) => ({
  plugins: [react(), licenseNotices, ...(mode === 'single' ? [viteSingleFile(), nameSingleFile] : [])],
  // public/ holds only the Netlify headers.
  publicDir: mode === 'single' ? false : 'public',
  build: {
    outDir: mode === 'single' ? 'dist-single' : 'dist',
    // Vite's preload polyfill calls fetch(); the app must contain no network calls.
    modulePreload: { polyfill: false },
    chunkSizeWarningLimit: 8000,
  },
  test: { include: ['src/**/*.test.{ts,tsx}'] },
}));
