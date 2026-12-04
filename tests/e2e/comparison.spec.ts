import { _electron as electron, expect, test } from '@playwright/test';
import { createHash } from 'node:crypto';
import { mkdtemp, mkdir, readFile, rm } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { discoverTools, localToolDirectories } from '../../src/main/capabilities/registry';
import { runProcess } from '../../src/main/execution/process';
import type { ComparisonReport } from '../../src/shared/comparison';

test('image laboratory measures real decoded pixels, displays differences and exports provenance', async () => {
  test.setTimeout(90000);
  const registry = await discoverTools(await localToolDirectories(process.cwd()));
  const ffmpeg = registry.tools.find((tool) => tool.id === 'ffmpeg' && tool.available)?.path;
  const ffprobe = registry.tools.find((tool) => tool.id === 'ffprobe' && tool.available)?.path;
  test.skip(!ffmpeg || !ffprobe, 'FFmpeg and FFprobe are required for image comparison');
  for (const encoder of ['png', 'mjpeg', 'rawvideo']) {
    test.skip(
      !registry.encoders.some((item) => item.id === encoder),
      `FFmpeg encoder ${encoder} is required`,
    );
  }
  const directory = await mkdtemp(path.join(os.tmpdir(), 'me-image-lab-'));
  const reference = path.join(directory, 'Referencia — patrón.png');
  const candidate = path.join(directory, 'Candidato — JPEG.jpg');
  const differentSize = path.join(directory, 'Otra resolución.png');
  const output = path.join(directory, 'informe.json');
  let app: Awaited<ReturnType<typeof electron.launch>> | undefined;
  try {
    await runProcess(ffmpeg!, [
      '-v',
      'error',
      '-f',
      'lavfi',
      '-i',
      'testsrc=size=96x64:rate=1',
      '-frames:v',
      '1',
      '-update',
      '1',
      reference,
    ]);
    await runProcess(ffmpeg!, [
      '-v',
      'error',
      '-i',
      reference,
      '-frames:v',
      '1',
      '-q:v',
      '12',
      '-pix_fmt',
      'yuvj420p',
      '-update',
      '1',
      candidate,
    ]);
    await runProcess(ffmpeg!, [
      '-v',
      'error',
      '-f',
      'lavfi',
      '-i',
      'testsrc=size=80x64:rate=1',
      '-frames:v',
      '1',
      '-update',
      '1',
      differentSize,
    ]);
    const env: Record<string, string> = Object.fromEntries(
      Object.entries(process.env).filter((entry): entry is [string, string] => entry[1] !== undefined),
    );
    env.ME_USER_DATA = path.join(directory, 'profile');
    delete env.ELECTRON_RUN_AS_NODE;
    delete env.ME_DEV_URL;
    app = await electron.launch({ args: ['.'], env });
    const page = await app.firstWindow();
    const errors: string[] = [];
    page.on('pageerror', (error) => errors.push(error.message));
    await app.evaluate(
      ({ dialog }, files) => {
        dialog.showOpenDialog = async () => ({ canceled: false, filePaths: files });
      },
      [reference, candidate, differentSize],
    );
    await page.getByRole('button', { name: /Importar archivos/ }).click();
    await expect(page.getByTestId('asset-row')).toHaveCount(3);
    await page.getByRole('button', { name: 'Comparar', exact: true }).click();
    const snapshot = await page.evaluate(() => window.engineer.snapshot());
    const referenceId = snapshot.assets.find((asset) => asset.name === path.basename(reference))!.id;
    const candidateId = snapshot.assets.find((asset) => asset.name === path.basename(candidate))!.id;
    const differentSizeId = snapshot.assets.find((asset) => asset.name === path.basename(differentSize))!.id;
    await page.getByLabel('Referencia A', { exact: true }).selectOption(referenceId);
    await page.getByLabel('Candidato B', { exact: true }).selectOption(referenceId);
    await page.getByRole('button', { name: 'Calcular métricas', exact: true }).click();
    await expect(page.getByTestId('comparison-mse')).toHaveText(/^0(?:[.,]0+)?$/);
    await expect(page.getByTestId('comparison-psnr')).toContainText('∞');
    await page.getByLabel('Candidato B', { exact: true }).selectOption(candidateId);
    await expect(page.getByTestId('comparison-mse')).toHaveCount(0);
    await page.getByRole('button', { name: 'Calcular métricas', exact: true }).click();
    await expect(page.getByTestId('comparison-mse')).toBeVisible();
    await expect(page.getByTestId('comparison-psnr')).not.toContainText('∞');
    await page.getByLabel('Escala de vista', { exact: true }).selectOption('2');
    await expect
      .poll(() =>
        page.getByTestId('comparison-canvas').evaluate((element) => element.getBoundingClientRect().width),
      )
      .toBe(192);
    await page.getByLabel('Escala de vista', { exact: true }).selectOption('fit');
    await page.getByRole('button', { name: 'Diferencias', exact: true }).click();
    await page.getByLabel('Ganancia de diferencia', { exact: true }).selectOption('16');
    await expect
      .poll(() =>
        page.getByTestId('comparison-canvas').evaluate((canvas: HTMLCanvasElement) => {
          const pixels = canvas.getContext('2d')!.getImageData(0, 0, canvas.width, canvas.height).data;
          let changed = 0;
          for (let index = 0; index < pixels.length; index += 4) {
            if (pixels[index] || pixels[index + 1] || pixels[index + 2]) changed++;
          }
          return changed;
        }),
      )
      .toBeGreaterThan(100);
    await expect(page.getByTestId('comparison-mse')).toBeInViewport();
    await mkdir('artifacts', { recursive: true });
    await page.screenshot({ path: 'artifacts/image-comparison-desktop.png' });
    await app.evaluate(({ dialog }, file) => {
      dialog.showSaveDialog = async () => ({ canceled: false, filePath: file });
    }, output);
    await page.getByRole('button', { name: 'Exportar informe', exact: true }).click();
    await expect
      .poll(async () => {
        try {
          return JSON.parse(await readFile(output, 'utf8')).schemaVersion;
        } catch {
          return undefined;
        }
      })
      .toBe(1);
    const report = JSON.parse(await readFile(output, 'utf8')) as ComparisonReport;
    expect(report.method.domain).toBe('rgb24');
    expect(report.method.peak).toBe(255);
    expect(report.metrics.totalPixels).toBe(96 * 64);
    expect(report.metrics.mse).toBeGreaterThan(0);
    expect(report.metrics.psnrDb).toBeGreaterThan(0);
    expect(report.metrics.changedPixels).toBeGreaterThan(0);
    expect(report.metrics.channels.map((channel) => channel.channel)).toEqual(['R', 'G', 'B']);
    expect(report.reference.sha256).toBe(
      createHash('sha256')
        .update(await readFile(reference))
        .digest('hex'),
    );
    expect(report.candidate.sha256).toBe(
      createHash('sha256')
        .update(await readFile(candidate))
        .digest('hex'),
    );
    expect(report.engine.version).toMatch(/^ffmpeg version/);
    expect(report.method.commands).toHaveLength(2);
    expect(report).not.toHaveProperty('preview');
    const savedReport = await readFile(output, 'utf8');
    await page.getByRole('button', { name: 'Exportar informe', exact: true }).click();
    await expect(page.getByRole('alert')).toContainText('El destino ya existe');
    expect(await readFile(output, 'utf8')).toBe(savedReport);
    await app.evaluate(({ dialog }) => {
      dialog.showSaveDialog = async () => ({ canceled: true, filePath: '' });
    });
    await page.getByRole('button', { name: 'Exportar informe', exact: true }).click();
    await expect(page.getByTestId('comparison-status')).toContainText('Exportación cancelada');
    await page.getByLabel('Candidato B', { exact: true }).selectOption(differentSizeId);
    await expect(page.getByTestId('comparison-mse')).toHaveCount(0);
    await page.getByRole('button', { name: 'Calcular métricas', exact: true }).click();
    await expect(page.getByRole('alert')).toContainText(/dimensiones|resolución|tamaño/i);
    await expect(page.getByTestId('comparison-mse')).toHaveCount(0);
    expect(errors).toEqual([]);
  } finally {
    await app?.close();
    await rm(directory, { recursive: true, force: true });
  }
});
