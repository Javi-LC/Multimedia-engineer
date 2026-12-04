import { _electron as electron, expect, test } from '@playwright/test';
import { mkdtemp, mkdir, rename, rm } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { discoverTools, localToolDirectories } from '../../src/main/capabilities/registry';
import { runProcess } from '../../src/main/execution/process';

test('waveforms appear for long recordings, large WAVs and after switching assets', async () => {
  const registry = await discoverTools(await localToolDirectories(process.cwd()));
  const ffmpeg = registry.tools.find((tool) => tool.id === 'ffmpeg')?.path;
  test.skip(!ffmpeg, 'FFmpeg is required');
  const directory = await mkdtemp(path.join(os.tmpdir(), 'me-long-waveform-'));
  const long = path.join(directory, 'long-recording.flac'),
    large = path.join(directory, 'large-recording.wav');
  await runProcess(ffmpeg!, [
    '-v',
    'error',
    '-f',
    'lavfi',
    '-i',
    'sine=frequency=440:sample_rate=8000:duration=306',
    '-c:a',
    'flac',
    long,
  ]);
  await runProcess(ffmpeg!, [
    '-v',
    'error',
    '-f',
    'lavfi',
    '-i',
    'sine=frequency=220:sample_rate=192000:duration=65',
    '-ac',
    '2',
    '-c:a',
    'pcm_s16le',
    large,
  ]);
  const env: Record<string, string> = Object.fromEntries(
    Object.entries(process.env).filter((entry): entry is [string, string] => entry[1] !== undefined),
  );
  env.ME_USER_DATA = path.join(directory, 'profile');
  delete env.ELECTRON_RUN_AS_NODE;
  const app = await electron.launch({ args: ['.'], env });
  const page = await app.firstWindow();
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  try {
    await app.evaluate(
      ({ dialog }, files) => {
        dialog.showOpenDialog = async () => ({ canceled: false, filePaths: files });
      },
      [large, long],
    );
    await page.getByRole('button', { name: /Importar archivos/ }).click();
    await expect(page.getByText(/Envolvente min\/max calculada/)).toBeVisible({ timeout: 15000 });
    await expect(page.locator('.time-ruler')).toContainText('306.00 s');
    const waveform = page.getByLabel('Forma de onda calculada del audio', { exact: true });
    await expect
      .poll(() =>
        waveform.evaluate((canvas: HTMLCanvasElement) => {
          const pixels = canvas.getContext('2d')!.getImageData(0, 0, canvas.width, canvas.height).data;
          let colored = 0;
          for (let i = 3; i < pixels.length; i += 4) if (pixels[i]) colored++;
          return colored;
        }),
      )
      .toBeGreaterThan(1000);
    await page.getByTestId('asset-row').filter({ hasText: 'large-recording.wav' }).click();
    await expect(page.getByText(/Envolvente min\/max calculada/)).toBeVisible({ timeout: 15000 });
    await expect(page.locator('.time-ruler')).toContainText('65.00 s');
    for (let i = 0; i < 3; i++) {
      await page.getByTestId('asset-row').filter({ hasText: 'long-recording.flac' }).click();
      await page.getByTestId('asset-row').filter({ hasText: 'large-recording.wav' }).click();
    }
    await expect(page.getByText(/Envolvente min\/max calculada/)).toBeVisible();
    const previousWidth = await waveform.evaluate((canvas: HTMLCanvasElement) => canvas.width);
    await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0].setContentSize(1200, 760));
    await expect
      .poll(() => waveform.evaluate((canvas: HTMLCanvasElement) => canvas.width))
      .not.toBe(previousWidth);
    await rename(long, `${long}.moved`);
    await page.getByTestId('asset-row').filter({ hasText: 'long-recording.flac' }).click();
    await expect(page.getByText('No se pudo calcular la forma de onda', { exact: true })).toBeVisible();
    await rename(`${long}.moved`, long);
    await page.getByRole('button', { name: 'Reintentar', exact: true }).click();
    await expect(page.getByText(/Envolvente min\/max calculada/)).toBeVisible();
    await page.reload();
    await expect(page.getByText(/Envolvente min\/max calculada/)).toBeVisible({ timeout: 15000 });
    await mkdir('artifacts', { recursive: true });
    await page.screenshot({ path: 'artifacts/long-audio-waveform.png' });
    expect(errors).toEqual([]);
  } finally {
    await app.close();
    await rm(directory, { recursive: true, force: true });
  }
});
