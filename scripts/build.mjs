import { build } from 'esbuild';
import { build as buildUI } from 'vite';
export const buildMain = () =>
  build({
    entryPoints: ['src/main/index.ts', 'src/preload/index.ts'],
    outdir: 'dist',
    outbase: 'src',
    bundle: true,
    platform: 'node',
    format: 'cjs',
    outExtension: { '.js': '.cjs' },
    external: ['electron'],
    sourcemap: true,
  });
await buildMain();
await buildUI();
