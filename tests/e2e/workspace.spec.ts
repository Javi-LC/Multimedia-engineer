import { _electron as electron, test, expect } from '@playwright/test';
import { mkdtemp, rm, mkdir, readFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { createWave } from '../helpers/media';

test('desktop boots, imports through native dialog, inspects and persists its layout', async () => {
  const directory = await mkdtemp(path.join(os.tmpdir(), 'me-desktop-'));
  const fixture = await createWave(directory);
  const env: Record<string, string> = Object.fromEntries(
    Object.entries(process.env).filter((entry): entry is [string, string] => entry[1] !== undefined),
  );
  env.ME_USER_DATA = path.join(directory, 'profile');
  delete env.ELECTRON_RUN_AS_NODE;
  let app = await electron.launch({ args: ['.'], env });
  const page = await app.firstWindow();
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  page.on('console', (message) => {
    if (message.type() === 'error') console.log('Renderer:', message.text());
  });
  try {
    await expect(page.getByRole('heading', { name: 'Visor multimedia', exact: true })).toBeVisible();
    await expect(page.getByText('EXPLORADOR', { exact: true })).toBeVisible();
    await expect(page.locator('.inspector')).toBeVisible();
    await expect(
      page.evaluate(() => ({
        node: typeof (window as unknown as { require?: unknown }).require,
        ipc: typeof window.engineer.importFiles,
      })),
    ).resolves.toEqual({ node: 'undefined', ipc: 'function' });
    await app.evaluate(({ dialog }, file) => {
      dialog.showOpenDialog = async () => ({ canceled: false, filePaths: [file] });
    }, fixture);
    await page.getByRole('button', { name: /Importar archivos/ }).click();
    await expect(page.getByTestId('asset-row')).toHaveCount(1);
    await expect(page.locator('.inspector')).toContainText('Señal estéreo');
    await expect(page.getByText(/Envolvente min\/max calculada/)).toBeVisible();
    await expect
      .poll(() => page.locator('audio').evaluate((element: HTMLAudioElement) => element.duration))
      .toBe(3);
    const output = path.join(directory, 'resultado de interfaz.flac');
    await app.evaluate(({ dialog }, file) => {
      dialog.showSaveDialog = async () => ({ canceled: false, filePath: file });
    }, output);
    await page.getByRole('button', { name: 'Procesamiento', exact: true }).click();
    await expect(page.getByLabel('Operación', { exact: true })).toHaveValue('audio-flac');
    await page.getByLabel('Compresión', { exact: true }).fill('8');
    await expect(page.locator('.command-preview')).toContainText('-compression_level 8');
    await page.getByRole('button', { name: 'Procesar…', exact: true }).click();
    await expect(page.getByText('COMPLETADA', { exact: true })).toBeVisible();
    await expect(page.getByTestId('asset-row')).toHaveCount(2);
    expect((await readFile(output)).subarray(0, 4).toString()).toBe('fLaC');
    await mkdir('artifacts', { recursive: true });
    await page.screenshot({ path: 'artifacts/processing-desktop.png' });
    await page.getByRole('button', { name: 'Propiedades', exact: true }).click();
    const firstDivider = page.locator('[role="separator"][aria-orientation="vertical"]').first();
    await firstDivider.focus();
    await page.keyboard.press('ArrowRight');
    await expect.poll(() => page.evaluate(() => localStorage.getItem('me-columns'))).not.toBeNull();
    const savedLayout = await page.evaluate(() => localStorage.getItem('me-columns'));
    await page.getByRole('button', { name: 'Motores y capacidades', exact: true }).click();
    await expect(page.getByRole('button', { name: 'Configurar carpeta' })).toBeVisible();
    await page.getByRole('button', { name: 'Inspección', exact: true }).click();
    await mkdir('artifacts', { recursive: true });
    await page.screenshot({ path: 'artifacts/phase1-desktop.png' });
    expect(errors).toEqual([]);
    const metadata = path.join(directory, 'metadata.json');
    await app.evaluate(({ dialog }, file) => {
      dialog.showSaveDialog = async () => ({ canceled: false, filePath: file });
    }, metadata);
    await page.getByRole('button', { name: 'Exportar metadatos', exact: true }).click();
    await expect
      .poll(async () => {
        try {
          return JSON.parse(await readFile(metadata, 'utf8')).asset.probe.streams[0].sample_rate;
        } catch {
          return undefined;
        }
      })
      .toBe('48000');
    await app.close();
    app = await electron.launch({ args: ['.'], env });
    const restored = await app.firstWindow();
    await expect(restored.getByTestId('asset-row')).toHaveCount(2);
    expect(await restored.evaluate(() => localStorage.getItem('me-columns'))).toBe(savedLayout);
  } finally {
    await app.close();
    await rm(directory, { recursive: true, force: true });
  }
});
