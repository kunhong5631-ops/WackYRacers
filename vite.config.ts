import { createHash } from 'node:crypto';
import { readFileSync, readdirSync } from 'node:fs';
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

/** Changes whenever any racer portrait changes, so browsers never keep showing the old ones. */
function portraitVersion() {
  const dir = new URL('./public/portraits/', import.meta.url);
  const hash = createHash('sha256');
  for (const file of readdirSync(dir).sort()) hash.update(file).update(readFileSync(new URL(file, dir)));
  return hash.digest('hex').slice(0, 10);
}

export default defineConfig({
  plugins: [react(), tailwindcss()],
  define: { __PORTRAIT_VERSION__: JSON.stringify(portraitVersion()) },
  build: { outDir: 'dist/public', emptyOutDir: true },
  server: {
    port: 5173,
    proxy: { '/socket.io': { target: 'http://localhost:3001', ws: true } },
  },
});
