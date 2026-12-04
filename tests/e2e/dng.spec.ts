import { _electron as electron, expect, test } from '@playwright/test';
import { mkdtemp, rm, mkdir } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';

test('DNG displays a decoded preview and native comparison with RAW provenance', async () => {
  test.setTimeout(120000);
  const file = process.env.ME_TEST_DNG;
  test.skip(!file, 'Set ME_TEST_DNG to a real local DNG; no private photo is bundled.');
  const directory = await mkdtemp(path.join(os.tmpdir(), 'me-dng-test-'));
  const env: Record<string, string> = Object.fromEntries(
    Object.entries(process.env).filter((entry): entry is [string, string] => entry[1] !== undefined),
  );
  env.ME_USER_DATA = directory;
  delete env.ELECTRON_RUN_AS_NODE;
  const app = await electron.launch({ args: ['.'], env });
  try {
    const page = await app.firstWindow();
    await app.evaluate(({ dialog }, file) => {
      dialog.showOpenDialog = async () => ({ canceled: false, filePaths: [file!] });
    }, file);
    await page.getByRole('button', { name: /Importar archivos/ }).click();
    await expect(page.locator('img.media-image')).toBeVisible();
    await expect
      .poll(() => page.locator('img.media-image').evaluate((img: HTMLImageElement) => img.naturalWidth))
      .toBeGreaterThan(0);
    await expect(page.getByText('VISTA PREVIA RAW · RGB8 · MÁX. 1600 PX')).toBeVisible();
    await page.getByRole('button', { name: 'Comparar', exact: true }).click();
    const snapshot = await page.evaluate(() => window.engineer.snapshot());
    expect(snapshot.assets[0].kind).toBe('image');
    const id = snapshot.assets[0].id;
    await page.getByLabel('Referencia A', { exact: true }).selectOption(id);
    await page.getByLabel('Candidato B', { exact: true }).selectOption(id);
    await page.getByRole('button', { name: 'Calcular métricas', exact: true }).click();
    await expect(page.getByTestId('comparison-mse')).toHaveText(/^0(?:[.,]0+)?$/, { timeout: 60000 });
    await expect(page.getByTestId('comparison-psnr')).toContainText('∞');
    await expect(page.getByText(/RAW revelado por FFmpeg/).first()).toBeVisible();
    await mkdir('artifacts', { recursive: true });
    await page.screenshot({ path: 'artifacts/dng-laboratory.png' });
  } finally {
    await app.close();
    await rm(directory, { recursive: true, force: true });
  }
});
