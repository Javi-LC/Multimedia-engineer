import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
export default defineConfig({
  root: 'src/renderer',
  base: './',
  plugins: [react()],
  // Shared validation lives outside the renderer root; discover it before the first window loads.
  optimizeDeps: { include: ['zod'] },
  build: { outDir: '../../dist/renderer', emptyOutDir: true },
});
