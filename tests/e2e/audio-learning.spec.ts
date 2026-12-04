import { _electron as electron, expect, test } from '@playwright/test';
import { mkdir, mkdtemp, rm } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';

test('audio lesson makes aliasing audible and exposes sample quantization visually', async () => {
  const directory = await mkdtemp(path.join(os.tmpdir(), 'me-audio-learning-'));
  const env: Record<string, string> = Object.fromEntries(
    Object.entries(process.env).filter((entry): entry is [string, string] => entry[1] !== undefined),
  );
  env.ME_USER_DATA = path.join(directory, 'profile');
  delete env.ELECTRON_RUN_AS_NODE;
  delete env.ME_DEV_URL;
  const app = await electron.launch({ args: ['.'], env });
  try {
    const page = await app.firstWindow();
    await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0].setContentSize(1100, 720));
    const errors: string[] = [];
    page.on('pageerror', (error) => errors.push(error.message));
    await page.getByRole('button', { name: 'Aprender', exact: true }).click();
    await page.getByRole('button', { name: 'Audio', exact: true }).click();
    const lesson = page.getByRole('region', { name: 'Aprender audio', exact: true });
    await expect(lesson).toBeVisible();
    await expect(lesson.getByRole('img', { name: '3 kHz antes y después del muestreo' })).toBeVisible();
    await expect(lesson).toContainText(/3[.\s]?000 Hz/);
    const sampled = await lesson
      .getByRole('img', { name: '3 kHz antes y después del muestreo' })
      .locator('path.audio-output-path')
      .getAttribute('d');
    expect(sampled).toMatch(/H .* V /);
    await expect(lesson).toContainText(/Frecuencia principal medida: 1[.\s]?000 Hz/);
    await mkdir('artifacts', { recursive: true });
    await page.screenshot({ path: 'artifacts/audio-aliasing-desktop.png' });
    await lesson.getByRole('button', { name: 'Oír resultado', exact: true }).click();
    await expect(lesson.getByRole('button', { name: 'Detener', exact: true })).toBeVisible();
    await lesson.getByRole('button', { name: 'Detener', exact: true }).click();
    const sampleRate = lesson.getByRole('combobox', { name: 'Frecuencia de muestreo', exact: true });
    await sampleRate.selectOption('8000');
    await expect(lesson).toContainText(/Frecuencia principal medida: 3[.\s]?000 Hz/);
    await expect(lesson.locator('.audio-frequency-flow')).toContainText(/8[.\s]?000 muestras\/s/);
    await sampleRate.selectOption('4000');
    await lesson.getByRole('button', { name: 'Bits por muestra', exact: true }).click();
    await expect(lesson.getByRole('button', { name: 'Detener', exact: true })).toHaveCount(0);
    await expect(lesson.getByRole('img', { name: 'Onda reconstruida' })).toBeVisible();
    const slider = lesson.getByRole('slider', { name: 'Bits por muestra', exact: true });
    const lowSnr = Number.parseFloat(
      (await lesson.locator('.audio-metrics strong').nth(1).innerText()).replace(',', '.'),
    );
    await slider.press('Home');
    await expect(lesson.locator('.audio-bit-control output')).toContainText('4 niveles');
    await expect(lesson.getByTestId('audio-lost-samples')).toContainText('misma salida');
    await expect(lesson.getByTestId('audio-lost-samples')).toBeInViewport();
    await expect(lesson.getByRole('img', { name: 'Onda reconstruida' })).toBeInViewport({ ratio: 0.95 });
    await page.screenshot({ path: 'artifacts/audio-quantization-desktop.png' });
    const lowError = await lesson.locator('.audio-metrics strong').first().innerText();
    await slider.press('End');
    for (let step = 0; step < 4; step++) await slider.press('ArrowLeft');
    await expect(slider).toHaveValue('12');
    const highSnr = Number.parseFloat(
      (await lesson.locator('.audio-metrics strong').nth(1).innerText()).replace(',', '.'),
    );
    expect(highSnr).toBeGreaterThan(lowSnr);
    expect(Number(lowError.replace(',', '.'))).toBeGreaterThan(
      Number((await lesson.locator('.audio-metrics strong').first().innerText()).replace(',', '.')),
    );
    await lesson.getByRole('button', { name: 'Oír error ×2', exact: true }).click();
    await expect(lesson.getByRole('button', { name: 'Detener', exact: true })).toBeVisible();
    await page.getByRole('button', { name: 'Cuantización', exact: true }).click();
    await page.getByRole('button', { name: 'Audio', exact: true }).click();
    await expect(lesson.getByRole('button', { name: 'Detener', exact: true })).toHaveCount(0);
    expect(errors).toEqual([]);
  } finally {
    await app.close();
    await rm(directory, { recursive: true, force: true });
  }
});
