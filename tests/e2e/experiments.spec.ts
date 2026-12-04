import { _electron as electron, expect, test } from '@playwright/test';
import { createHash } from 'node:crypto';
import { mkdtemp, mkdir, readFile, readdir, rm, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { discoverTools, localToolDirectories } from '../../src/main/capabilities/registry';
import { runProcess } from '../../src/main/execution/process';
import type { ExperimentReport } from '../../src/shared/experiments';

test('rate-distortion experiment runs real configurations, plots measured points and exports auditable data', async () => {
  test.setTimeout(120000);
  const registry = await discoverTools(await localToolDirectories(process.cwd()));
  const ffmpeg = registry.tools.find((tool) => tool.id === 'ffmpeg' && tool.available)?.path;
  const ffprobe = registry.tools.find((tool) => tool.id === 'ffprobe' && tool.available)?.path;
  test.skip(!ffmpeg || !ffprobe, 'FFmpeg and FFprobe are required for experimental image analysis');
  for (const encoder of ['png', 'mjpeg', 'rawvideo'])
    test.skip(!registry.encoders.some((row) => row.id === encoder), `Missing encoder ${encoder}`);
  const directory = await mkdtemp(path.join(os.tmpdir(), 'me-experiment-ui-'));
  const reference = path.join(directory, 'Referencia académica — RGB.png');
  const outputJson = path.join(directory, 'resultados.json');
  const outputCsv = path.join(directory, 'resultados.csv');
  let app: Awaited<ReturnType<typeof electron.launch>> | undefined;
  try {
    // Analytical opaque RGB pattern: gradients and chroma edges, no licensed media.
    const rgb = Buffer.alloc(256 * 160 * 3);
    for (let y = 0; y < 160; y++)
      for (let x = 0; x < 256; x++) {
        const offset = (y * 256 + x) * 3;
        rgb[offset] = x;
        rgb[offset + 1] = Math.floor((y * 255) / 159);
        rgb[offset + 2] = (Math.floor(x / 8) + Math.floor(y / 8)) % 2 ? 220 : 30;
      }
    const ppm = path.join(directory, 'fuente.ppm');
    await writeFile(ppm, Buffer.concat([Buffer.from('P6\n256 160\n255\n'), rgb]));
    await runProcess(ffmpeg!, ['-v', 'error', '-i', ppm, '-frames:v', '1', '-update', '1', reference]);
    const env = Object.fromEntries(
      Object.entries(process.env).filter((entry): entry is [string, string] => entry[1] !== undefined),
    );
    env.ME_USER_DATA = path.join(directory, 'profile');
    delete env.ELECTRON_RUN_AS_NODE;
    delete env.ME_DEV_URL;
    app = await electron.launch({ args: ['.'], env });
    const page = await app.firstWindow();
    const errors: string[] = [];
    page.on('pageerror', (error) => errors.push(error.message));
    await app.evaluate(({ dialog }, file) => {
      dialog.showOpenDialog = async () => ({ canceled: false, filePaths: [file] });
    }, reference);
    await page.getByRole('button', { name: /Importar archivos/ }).click();
    await expect(page.getByTestId('asset-row')).toHaveCount(1);
    await page.getByRole('button', { name: 'Tasa–distorsión', exact: true }).click();
    const lab = page.getByRole('region', { name: 'Laboratorio de tasa–distorsión', exact: true });
    await expect(lab).toBeVisible();
    await expect(page.getByRole('button', { name: /^Caso \d+:/ })).toHaveCount(0);
    await page.getByLabel('Valores de PNG · compresión sin pérdidas', { exact: true }).fill('0,9');
    await page.getByLabel('Valores de JPEG · compresión con pérdidas', { exact: true }).fill('3,25');
    // Reject invalid experimental points before a native destination is requested.
    await page.getByLabel('Valores de JPEG · compresión con pérdidas', { exact: true }).fill('3,3');
    await expect(page.getByRole('button', { name: 'Ejecutar barrido…', exact: true })).toBeDisabled();
    await page.getByLabel('Valores de JPEG · compresión con pérdidas', { exact: true }).fill('3,25');
    await app.evaluate(({ dialog }) => {
      dialog.showOpenDialog = async () => ({ canceled: true, filePaths: [] });
    });
    await page.getByRole('button', { name: 'Ejecutar barrido…', exact: true }).click();
    await expect
      .poll(() => page.evaluate(async () => (await window.engineer.snapshot()).experiments.length))
      .toBe(0);
    await app.evaluate(({ dialog }, folder) => {
      dialog.showOpenDialog = async () => ({ canceled: false, filePaths: [folder] });
    }, directory);
    await page.getByRole('button', { name: 'Ejecutar barrido…', exact: true }).click();
    await expect
      .poll(() => page.evaluate(async () => (await window.engineer.snapshot()).experiments[0]?.state), {
        timeout: 30000,
      })
      .toBe('completed');
    const snapshot = await page.evaluate(() => window.engineer.snapshot());
    const report = snapshot.experiments[0];
    expect(report.cases).toHaveLength(4);
    expect(report.cases.every((row) => row.state === 'completed')).toBe(true);
    expect(snapshot.assets).toHaveLength(5);
    expect(
      report.cases.filter((row) => row.operationId === 'image-png').map((row) => row.comparison!.metrics.mse),
    ).toEqual([0, 0]);
    expect(
      report.cases
        .filter((row) => row.operationId === 'image-jpeg')
        .every((row) => row.comparison!.metrics.mse > 0),
    ).toBe(true);
    expect(report.cases.every((row) => row.encodeMs! > 0)).toBe(true);
    expect(report.referenceIdentity?.sha256).toBe(
      createHash('sha256')
        .update(await readFile(reference))
        .digest('hex'),
    );
    await expect(page.getByRole('button', { name: 'Configurar barrido', exact: true })).toHaveAttribute(
      'aria-expanded',
      'false',
    );
    const mseChart = page.getByRole('group', { name: 'Gráfico de bits por píxel frente a MSE', exact: true });
    await expect(mseChart.getByRole('button')).toHaveCount(4);
    // Check that plotted ordinates match the measured values, including native zero-error cases.
    const positions = await mseChart.getByRole('button').evaluateAll((points) =>
      points.map((point) => ({
        x: Number(point.getAttribute('cx')),
        y: Number(point.getAttribute('cy')),
      })),
    );
    const maxX =
      Math.max(1, ...report.cases.map((row) => row.comparison!.storage.candidateBitsPerPixel)) * 1.1;
    const maxY = Math.max(1, ...report.cases.map((row) => row.comparison!.metrics.mse)) * 1.1;
    for (const [index, position] of positions.entries()) {
      expect(position.x).toBeCloseTo(
        68 + (report.cases[index].comparison!.storage.candidateBitsPerPixel / maxX) * 560,
        5,
      );
      expect(position.y).toBeCloseTo(16 + (1 - report.cases[index].comparison!.metrics.mse / maxY) * 193, 5);
    }
    await page.getByLabel('Escala del tamaño', { exact: true }).selectOption('log');
    const logPositions = await mseChart
      .getByRole('button')
      .evaluateAll((points) =>
        points.map((point) => ({ x: Number(point.getAttribute('cx')), y: Number(point.getAttribute('cy')) })),
      );
    const minX = Math.min(...report.cases.map((row) => row.comparison!.storage.candidateBitsPerPixel)) / 1.1;
    for (const [index, position] of logPositions.entries()) {
      const fraction =
        (Math.log10(report.cases[index].comparison!.storage.candidateBitsPerPixel) - Math.log10(minX)) /
        (Math.log10(maxX) - Math.log10(minX));
      expect(position.x).toBeCloseTo(68 + fraction * 560, 5);
      expect(position.y).toBe(positions[index].y);
    }
    await mseChart.getByRole('button', { name: /^Caso 4:/ }).focus();
    await page.keyboard.press('Enter');
    await expect(page.getByTestId('experiment-case-detail')).toContainText('Caso 4');
    await expect(page.getByRole('img', { name: 'Imagen del caso seleccionado' })).toBeVisible();
    await page.getByLabel('Métrica del gráfico', { exact: true }).selectOption('psnr');
    await expect(
      page
        .getByRole('group', { name: 'Gráfico de bits por píxel frente a PSNR', exact: true })
        .getByRole('button'),
    ).toHaveCount(2);
    await expect(page.getByTestId('experiment-infinity')).toContainText('caso 1, caso 2');
    await page.getByLabel('Métrica del gráfico', { exact: true }).selectOption('mse');
    await mseChart.scrollIntoViewIfNeeded();
    await mkdir('artifacts', { recursive: true });
    await page.screenshot({ path: 'artifacts/rate-distortion-desktop.png' });
    await app.evaluate(({ dialog }, file) => {
      dialog.showSaveDialog = async () => ({ canceled: false, filePath: file });
    }, outputJson);
    await page.getByText('Tabla de resultados y exportación', { exact: true }).click();
    await page.getByRole('button', { name: 'Exportar JSON', exact: true }).click();
    await expect
      .poll(async () => {
        try {
          return JSON.parse(await readFile(outputJson, 'utf8')).id;
        } catch {
          return '';
        }
      })
      .toBe(report.id);
    const exported = JSON.parse(await readFile(outputJson, 'utf8')) as ExperimentReport;
    expect(exported.cases).toEqual(report.cases);
    expect(JSON.stringify(exported)).not.toContain('referenceRgb');
    const originalExport = await readFile(outputJson, 'utf8');
    await page.getByRole('button', { name: 'Exportar JSON', exact: true }).click();
    await expect(page.getByRole('alert')).toContainText('El destino ya existe');
    expect(await readFile(outputJson, 'utf8')).toBe(originalExport);
    await app.evaluate(({ dialog }, file) => {
      dialog.showSaveDialog = async () => ({ canceled: false, filePath: file });
    }, outputCsv);
    await page.getByRole('button', { name: 'Exportar CSV', exact: true }).click();
    await expect
      .poll(async () => {
        try {
          return (await readFile(outputCsv, 'utf8')).includes(report.id);
        } catch {
          return false;
        }
      })
      .toBe(true);
    const csv = await readFile(outputCsv, 'utf8');
    expect(csv).toContain('Infinity');
    expect(csv).toContain(report.referenceIdentity!.sha256);
    const savedNames = await readdir(report.directory);
    expect(savedNames.filter((name) => /\.(png|jpg)$/.test(name))).toHaveLength(4);
    const savedReport = JSON.parse(
      await readFile(path.join(report.directory, 'report.json'), 'utf8'),
    ) as ExperimentReport;
    expect(savedReport.state).toBe('completed');
    expect(savedReport.cases).toEqual(report.cases);
    // A concrete candidate opens the existing visual instrument with the exact measured pair.
    await page.getByRole('button', { name: 'Seleccionar caso 4', exact: true }).click();
    await page.getByRole('button', { name: 'Comparar A/B', exact: true }).click();
    await expect(page.getByLabel('Referencia A', { exact: true })).toHaveValue(report.referenceId);
    await expect(page.getByLabel('Candidato B', { exact: true })).toHaveValue(
      report.cases[3].comparison!.candidate.assetId,
    );
    await expect(page.getByTestId('comparison-mse')).toBeVisible();
    await expect(page.getByTestId('comparison-psnr')).not.toContainText('∞');
    await expect(page.getByTestId('roi-coordinates')).toHaveCount(0);
    await page.getByTestId('comparison-canvas').click();
    await expect(page.getByTestId('roi-coordinates')).toBeVisible();
    await page.getByRole('button', { name: 'Tasa–distorsión', exact: true }).click();
    await expect(page.getByRole('button', { name: 'Seleccionar caso 4', exact: true })).toBeVisible();
    await expect(page.getByTestId('experiment-case-detail')).toContainText('Caso 4');
    await expect(page.getByLabel('Escala del tamaño', { exact: true })).toHaveValue('log');
    await expect(page.getByLabel('Valores de JPEG · compresión con pérdidas', { exact: true })).toHaveValue(
      '3,25',
    );
    await page.getByRole('button', { name: 'Configurar barrido', exact: true }).click();
    // A new running queue can be cancelled through the UI; completed earlier experiments survive.
    await page.getByLabel('Incluir PNG · compresión sin pérdidas', { exact: true }).uncheck();
    await page
      .getByLabel('Valores de JPEG · compresión con pérdidas', { exact: true })
      .fill(Array.from({ length: 24 }, (_, i) => i + 2).join(','));
    await page.getByRole('button', { name: 'Ejecutar barrido…', exact: true }).click();
    await page.getByRole('button', { name: 'Cancelar experimento', exact: true }).click();
    await expect
      .poll(() => page.evaluate(async () => (await window.engineer.snapshot()).experiments.at(-1)?.state))
      .toBe('cancelled');
    const cancelled = (await page.evaluate(() => window.engineer.snapshot())).experiments.at(-1)!;
    expect(cancelled.cases.some((row) => row.state === 'cancelled')).toBe(true);
    expect(cancelled.cases.every((row) => row.state === 'completed' || !row.comparison)).toBe(true);
    expect(JSON.parse(await readFile(path.join(report.directory, 'report.json'), 'utf8')).state).toBe(
      'completed',
    );
    expect(errors).toEqual([]);
  } finally {
    await app?.close();
    await rm(directory, { recursive: true, force: true });
  }
});

test('the JPEG lesson opens a real PNG/JPEG sweep with the exact source shown in the lesson', async () => {
  const registry = await discoverTools(await localToolDirectories(process.cwd()));
  const ffmpeg = registry.tools.find((tool) => tool.id === 'ffmpeg' && tool.available)?.path;
  const ffprobe = registry.tools.find((tool) => tool.id === 'ffprobe' && tool.available)?.path;
  test.skip(!ffmpeg || !ffprobe, 'FFmpeg and FFprobe are required for a real image experiment');
  for (const id of ['png', 'mjpeg', 'rawvideo'])
    test.skip(!registry.encoders.some((encoder) => encoder.id === id), `Missing encoder ${id}`);
  const directory = await mkdtemp(path.join(os.tmpdir(), 'me-lesson-experiment-'));
  const env = Object.fromEntries(
    Object.entries(process.env).filter((entry): entry is [string, string] => entry[1] !== undefined),
  );
  env.ME_USER_DATA = path.join(directory, 'profile');
  delete env.ELECTRON_RUN_AS_NODE;
  delete env.ME_DEV_URL;
  let app: Awaited<ReturnType<typeof electron.launch>> | undefined;
  try {
    app = await electron.launch({ args: ['.'], env });
    const page = await app.firstWindow();
    await page.getByRole('button', { name: 'Aprender', exact: true }).click();
    await page.getByRole('button', { name: 'JPEG por bloques', exact: true }).click();
    await page.getByLabel('Ejemplo JPEG', { exact: true }).selectOption('texture');
    const lessonRgb = await page.getByTestId('jpeg-original').evaluate((canvas: HTMLCanvasElement) => {
      const pixels = canvas.getContext('2d')!.getImageData(0, 0, canvas.width, canvas.height).data;
      return Array.from(pixels.filter((_, index) => index % 4 !== 3));
    });
    const prepare = page.getByRole('button', { name: 'Probar PNG y JPEG reales', exact: true });
    await prepare.click();
    const referencePicker = page.getByLabel('Referencia del experimento', { exact: true });
    await expect(referencePicker).toBeVisible();
    const first = (await page.evaluate(() => window.engineer.snapshot())).assets[0];
    await expect(referencePicker).toHaveValue(first.id);
    expect(first.name).toBe('JPEG didáctico — Textura fina.png');
    await mkdir('artifacts', { recursive: true });
    await page.screenshot({ path: 'artifacts/jpeg-lesson-sweep.png' });
    const raw = path.join(directory, 'reference.rgb');
    await runProcess(ffmpeg!, [
      '-v',
      'error',
      '-i',
      first.path,
      '-frames:v',
      '1',
      '-pix_fmt',
      'rgb24',
      '-f',
      'rawvideo',
      raw,
    ]);
    expect(await readFile(raw)).toEqual(Buffer.from(lessonRgb));

    await page.getByRole('button', { name: 'Aprender', exact: true }).click();
    await prepare.click();
    await expect(referencePicker).toBeVisible();
    await expect(referencePicker).toHaveValue(first.id);
    expect((await page.evaluate(() => window.engineer.snapshot())).assets).toHaveLength(1);
    await expect(page.getByLabel('Valores de PNG · compresión sin pérdidas', { exact: true })).toHaveValue(
      '0, 9',
    );
    await expect(page.getByLabel('Valores de JPEG · compresión con pérdidas', { exact: true })).toHaveValue(
      '3, 25',
    );
    await app.evaluate(({ dialog }, folder) => {
      dialog.showOpenDialog = async () => ({ canceled: false, filePaths: [folder] });
    }, directory);
    await page.getByRole('button', { name: 'Ejecutar barrido…', exact: true }).click();
    await expect
      .poll(() => page.evaluate(async () => (await window.engineer.snapshot()).experiments.at(-1)?.state))
      .toBe('completed');
    const report = (await page.evaluate(() => window.engineer.snapshot())).experiments.at(-1)!;
    expect(report.referenceId).toBe(first.id);
    expect(report.cases.map((item) => item.operationId)).toEqual([
      'image-png',
      'image-png',
      'image-jpeg',
      'image-jpeg',
    ]);
    expect(report.cases.slice(0, 2).map((item) => item.comparison?.metrics.mse)).toEqual([0, 0]);
    expect(report.cases.at(-1)?.comparison?.metrics.mse).toBeGreaterThan(0);
  } finally {
    await app?.close();
    await rm(directory, { recursive: true, force: true });
  }
});
