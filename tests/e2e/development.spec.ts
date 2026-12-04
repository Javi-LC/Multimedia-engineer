import { _electron as electron, expect, test } from '@playwright/test';
import { createServer } from 'vite';
import { mkdtemp, rm } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';

test('Vite development renderer starts with the isolated preload', async () => {
  const directory = await mkdtemp(path.join(os.tmpdir(), 'me-dev-'));
  const server = await createServer({
    server: { host: '127.0.0.1', port: 5173, strictPort: true },
    optimizeDeps: { force: true },
  });
  await server.listen();
  const env: Record<string, string> = Object.fromEntries(
    Object.entries(process.env).filter((entry): entry is [string, string] => entry[1] !== undefined),
  );
  env.ME_DEV_URL = 'http://127.0.0.1:5173';
  env.ME_USER_DATA = directory;
  delete env.ELECTRON_RUN_AS_NODE;
  const app = await electron.launch({ args: ['.'], env });
  try {
    const page = await app.firstWindow();
    await expect(page.getByRole('heading', { name: 'Visor multimedia', exact: true })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Motores y capacidades', exact: true })).toBeVisible();
    expect(await page.evaluate(() => typeof window.engineer.snapshot)).toBe('function');
  } finally {
    await app.close();
    await server.close();
    await rm(directory, { recursive: true, force: true });
  }
});
