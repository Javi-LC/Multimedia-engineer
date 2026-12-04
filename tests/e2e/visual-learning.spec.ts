import { _electron as electron, expect, test } from '@playwright/test';
import { mkdtemp, mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import path from 'node:path';
import os from 'node:os';
import { discoverTools, localToolDirectories } from '../../src/main/capabilities/registry';
import { runProcess } from '../../src/main/execution/process';

function environment(directory: string) {
  const env = Object.fromEntries(
    Object.entries(process.env).filter((entry): entry is [string, string] => entry[1] !== undefined),
  );
  env.ME_USER_DATA = path.join(directory, 'profile');
  delete env.ELECTRON_RUN_AS_NODE;
  delete env.ME_DEV_URL;
  return env;
}

test('visual quantization lesson links generated images, sample explanations and actual RGB8 errors', async () => {
  const directory = await mkdtemp(path.join(os.tmpdir(), 'me-academy-'));
  const app = await electron.launch({ args: ['.'], env: environment(directory) });
  try {
    const page = await app.firstWindow();
    const errors: string[] = [];
    page.on('pageerror', (error) => errors.push(error.message));
    await page.getByRole('button', { name: 'Aprender', exact: true }).click();
    const lesson = page.getByRole('region', { name: 'Academy de cuantización', exact: true });
    await expect(lesson).toBeVisible();
    await expect(page.locator('.explorer')).toBeHidden();
    const panels = page.getByRole('button', { name: 'Paneles', exact: true });
    await panels.click();
    await expect(page.locator('.explorer')).toBeVisible();
    await panels.click();
    await expect(page.locator('.explorer')).toBeHidden();
    await lesson.getByText('Práctica guiada', { exact: true }).click();
    await page
      .getByLabel('Mi predicción', { exact: true })
      .fill('Menos niveles producirán bandas, sin cambiar las dimensiones.');
    const bits = page.getByLabel('Bits por canal', { exact: true });
    await bits.focus();
    await bits.press('Home');
    await expect(page.getByTestId('academy-levels')).toHaveText('2');
    const readRamp = (testId: string) =>
      page.getByTestId(testId).evaluate((canvas: HTMLCanvasElement) => {
        const values = canvas.getContext('2d')!.getImageData(0, 0, canvas.width, 1).data;
        return Array.from({ length: canvas.width }, (_, x) => [...values.slice(x * 4, x * 4 + 4)]);
      });
    const source = await readRamp('academy-original');
    const quantized = await readRamp('academy-quantized');
    for (let x = 0; x < 256; x++) {
      expect(source[x]).toEqual([x, x, x, 255]);
      const value = x < 128 ? 0 : 255;
      expect(quantized[x]).toEqual([value, value, value, 255]);
    }
    expect(
      Number((await page.getByTestId('academy-mse').innerText()).replaceAll('.', '').replace(',', '.')),
    ).toBe(5397.5);
    await expect(page.getByTestId('academy-sample-detail')).toContainText('255');
    const previousMse = await page.getByTestId('academy-mse').innerText();
    await lesson.getByText('Mapa de error', { exact: true }).click();
    await page.getByLabel('Ganancia del error', { exact: true }).selectOption('1');
    const difference = await readRamp('academy-error');
    for (let x = 0; x < 256; x++) {
      const error = Math.abs(source[x][0] - quantized[x][0]);
      expect(difference[x]).toEqual([error, error, error, 255]);
    }
    await expect(page.getByTestId('academy-mse')).toHaveText(previousMse);
    await bits.focus();
    await bits.press('End');
    await expect(page.getByTestId('academy-levels')).toHaveText('256');
    await expect(page.getByTestId('academy-mse')).toHaveText('0');
    await expect(page.getByTestId('academy-psnr')).toContainText('∞');
    expect(await readRamp('academy-quantized')).toEqual(source);
    expect(
      (await readRamp('academy-error')).every((pixel) => pixel.slice(0, 3).every((value) => value === 0)),
    ).toBe(true);
    await bits.focus();
    await bits.press('Home');
    await bits.press('ArrowRight');
    await expect(page.getByTestId('academy-levels')).toHaveText('4');
    const readFullRamp = (testId: string) =>
      page.getByTestId(testId).evaluate((canvas: HTMLCanvasElement) => {
        const image = canvas.getContext('2d')!.getImageData(0, 0, canvas.width, canvas.height);
        return { width: canvas.width, height: canvas.height, pixels: Array.from(image.data) };
      });
    const plainQuantized = await readFullRamp('academy-quantized');
    const baselineMse = Number(
      (await page.getByTestId('academy-mse').innerText()).replaceAll('.', '').replace(',', '.'),
    );
    await page.getByRole('button', { name: 'Con dithering', exact: true }).click();
    const dithered = await readFullRamp('academy-quantized');
    const originalFull = await readFullRamp('academy-original');
    expect(dithered.pixels).not.toEqual(plainQuantized.pixels);
    const colorAt = (canvas: typeof dithered, x: number, y: number) => {
      const offset = (y * canvas.width + x) * 4;
      return canvas.pixels.slice(offset, offset + 4);
    };
    expect(colorAt(dithered, 43, 0)).not.toEqual(colorAt(dithered, 43, 1));
    const palette = new Set<number>();
    for (let offset = 0; offset < dithered.pixels.length; offset += 4) palette.add(dithered.pixels[offset]);
    expect(palette.size).toBe(4);
    const ditheredMse =
      dithered.pixels.reduce((sum, value, offset) => {
        if (offset % 4 === 3) return sum;
        const error = value - originalFull.pixels[offset];
        return sum + error * error;
      }, 0) /
      (dithered.width * dithered.height * 3);
    expect(
      Number((await page.getByTestId('academy-mse').innerText()).replaceAll('.', '').replace(',', '.')),
    ).toBeCloseTo(ditheredMse, 3);
    const quantizedCanvas = page.getByTestId('academy-quantized');
    const quantizedBox = (await quantizedCanvas.boundingBox())!;
    await quantizedCanvas.click({
      position: {
        x: (quantizedBox.width * 43.5) / dithered.width,
        y: (quantizedBox.height * 20.5) / dithered.height,
      },
    });
    await expect(page.getByTestId('academy-sample-detail')).toContainText('Píxel (43, 20)');
    await expect(page.locator('.academy-transfer figcaption')).toContainText('fila 20');
    await page.getByRole('button', { name: 'Sin dithering', exact: true }).click();
    expect(await readFullRamp('academy-quantized')).toEqual(plainQuantized);
    expect(
      Number((await page.getByTestId('academy-mse').innerText()).replaceAll('.', '').replace(',', '.')),
    ).toBe(baselineMse);
    await page.getByLabel('Muestra seleccionada', { exact: true }).focus();
    await page.getByLabel('Muestra seleccionada', { exact: true }).press('Home');
    await page.getByLabel('Muestra seleccionada', { exact: true }).press('ArrowRight');
    await expect(page.getByTestId('academy-sample-detail')).toContainText('Píxel (1, 20)');
    // SVG click mapping must survive viewBox letterboxing at wide desktop sizes.
    const chart = page.getByRole('img', {
      name: 'Perfil de cuantización: original y escalones reconstruidos',
      exact: true,
    });
    await chart.scrollIntoViewIfNeeded();
    const target = await chart.evaluate((svg: SVGSVGElement) => {
      const point = new DOMPoint(48 + (128 / 255) * 560, 90).matrixTransform(svg.getScreenCTM()!);
      return { x: point.x, y: point.y };
    });
    await page.mouse.click(target.x, target.y);
    await expect(page.getByLabel('Muestra seleccionada', { exact: true })).toHaveValue('128');
    await expect(page.getByTestId('academy-sample-detail')).toContainText('170');
    await page.getByRole('button', { name: '3 / Explicar', exact: true }).click();
    await page
      .getByLabel('Mi conclusión', { exact: true })
      .fill('Las bandas agrupan valores distintos en un mismo nivel.');
    await page.getByRole('button', { name: '1 / Predecir', exact: true }).click();
    await expect(page.getByLabel('Mi predicción', { exact: true })).toHaveValue(
      'Menos niveles producirán bandas, sin cambiar las dimensiones.',
    );
    await page.getByRole('button', { name: '2 / Observar', exact: true }).click();
    await page.getByRole('button', { name: 'Inspección', exact: true }).click();
    await expect(lesson).toBeHidden();
    await page.getByRole('button', { name: 'Aprender', exact: true }).click();
    await expect(bits).toHaveValue('2');
    await expect(page.getByLabel('Muestra seleccionada', { exact: true })).toHaveValue('128');
    await page.getByRole('button', { name: '3 / Explicar', exact: true }).click();
    await expect(page.getByLabel('Mi conclusión', { exact: true })).toHaveValue(
      'Las bandas agrupan valores distintos en un mismo nivel.',
    );
    await page.getByRole('button', { name: '2 / Observar', exact: true }).click();
    await mkdir('artifacts', { recursive: true });
    await page.getByTestId('academy-quantized').scrollIntoViewIfNeeded();
    await page.screenshot({ path: 'artifacts/quantization-academy-desktop.png' });
    await page.getByTestId('academy-sample-detail').scrollIntoViewIfNeeded();
    await page.screenshot({ path: 'artifacts/quantization-academy-detail-desktop.png' });
    expect(errors).toEqual([]);
  } finally {
    await app.close();
    await rm(directory, { recursive: true, force: true });
  }
});

test('native microscope finds a detail omitted from the overview and exports the measured region', async () => {
  test.setTimeout(90000);
  const registry = await discoverTools(await localToolDirectories(process.cwd()));
  const ffmpeg = registry.tools.find((tool) => tool.id === 'ffmpeg' && tool.available)?.path;
  const ffprobe = registry.tools.find((tool) => tool.id === 'ffprobe' && tool.available)?.path;
  test.skip(!ffmpeg || !ffprobe, 'FFmpeg/FFprobe are required for native-pixel analysis');
  for (const id of ['png', 'rawvideo'])
    test.skip(!registry.encoders.some((row) => row.id === id), `Missing ${id}`);
  const directory = await mkdtemp(path.join(os.tmpdir(), 'me-microscope-'));
  let app: Awaited<ReturnType<typeof electron.launch>> | undefined;
  try {
    const reference = path.join(directory, 'Referencia nativa.png');
    const candidate = path.join(directory, 'Un píxel distinto.png');
    const source = Buffer.alloc(1024 * 32 * 3);
    for (let y = 0; y < 32; y++)
      for (let x = 0; x < 1024; x++) source.set([x % 256, y, (x + y) % 256], (y * 1024 + x) * 3);
    const changed = Buffer.from(source);
    changed.set([255, 0, 0], (4 * 1024 + 1) * 3);
    for (const [name, pixels] of [
      [reference, source],
      [candidate, changed],
    ] as const) {
      const ppm = `${name}.ppm`;
      await writeFile(ppm, Buffer.concat([Buffer.from('P6\n1024 32\n255\n'), pixels]));
      await runProcess(ffmpeg!, ['-v', 'error', '-i', ppm, '-frames:v', '1', '-update', '1', name]);
    }
    app = await electron.launch({ args: ['.'], env: environment(directory) });
    const page = await app.firstWindow();
    const errors: string[] = [];
    page.on('pageerror', (error) => errors.push(error.message));
    await app.evaluate(
      ({ dialog }, files) => {
        dialog.showOpenDialog = async () => ({ canceled: false, filePaths: files });
      },
      [reference, candidate],
    );
    await page.getByRole('button', { name: /Importar archivos/ }).click();
    await expect(page.getByTestId('asset-row')).toHaveCount(2);
    await page.getByRole('button', { name: 'Comparar', exact: true }).click();
    await page.getByRole('button', { name: 'Calcular métricas', exact: true }).click();
    await expect(page.getByTestId('comparison-mse')).toBeVisible();
    await page.getByRole('button', { name: 'Microscopio', exact: true }).click();
    const microscope = page.getByRole('region', { name: 'Microscopio de píxeles nativos', exact: true });
    await expect(microscope.getByTestId('roi-mse')).toHaveText('0');
    await page.getByLabel('Centro X', { exact: true }).fill('1');
    await page.getByLabel('Centro Y', { exact: true }).fill('4');
    await expect(page.getByTestId('roi-coordinates')).toHaveText('x=0, y=0 · 16 × 16 píxeles');
    await expect(page.getByTestId('pixel-values')).toContainText('Píxel (1, 4)');
    await expect(page.getByTestId('pixel-values')).toContainText('A RGB: 1, 4, 5');
    await expect(page.getByTestId('pixel-values')).toContainText('B RGB: 255, 0, 0');
    await expect(page.getByTestId('pixel-values')).toContainText('+254, -4, -5');
    await expect(page.getByTestId('roi-mse')).not.toHaveText('0');
    const readPixel = (id: string, x: number, y: number) =>
      page
        .getByTestId(id)
        .evaluate(
          (canvas: HTMLCanvasElement, point) => [
            ...canvas.getContext('2d')!.getImageData(point.x, point.y, 1, 1).data,
          ],
          { x, y },
        );
    expect(await readPixel('microscope-a', 1, 4)).toEqual([1, 4, 5, 255]);
    expect(await readPixel('microscope-b', 1, 4)).toEqual([255, 0, 0, 255]);
    await page.getByLabel('Cuadrícula', { exact: true }).check();
    expect(await readPixel('microscope-a', 1, 4)).toEqual([1, 4, 5, 255]);
    await page.getByTestId('microscope-b').focus();
    await page.getByTestId('microscope-b').press('ArrowRight');
    await expect(page.getByTestId('pixel-values')).toContainText('Píxel (2, 4)');
    // Changing the centre near an edge must reset selection even when the ROI rectangle stays the same.
    await page.getByLabel('Centro X', { exact: true }).fill('2');
    await page.getByLabel('Centro X', { exact: true }).fill('1');
    await expect(page.getByTestId('pixel-values')).toContainText('Píxel (1, 4)');
    await page.getByLabel('Ganancia de la lupa', { exact: true }).selectOption('1');
    expect(await readPixel('microscope-difference', 1, 4)).toEqual([254, 4, 5, 255]);
    const output = path.join(directory, 'region.json');
    await app.evaluate(({ dialog }, file) => {
      dialog.showSaveDialog = async () => ({ canceled: false, filePath: file });
    }, output);
    await page.getByRole('button', { name: 'Exportar región JSON', exact: true }).click();
    await expect
      .poll(async () => {
        try {
          return JSON.parse(await readFile(output, 'utf8')).kind;
        } catch {
          return '';
        }
      })
      .toBe('image-region');
    const report = JSON.parse(await readFile(output, 'utf8'));
    expect(report.region).toEqual({ x: 0, y: 0, width: 16, height: 16 });
    expect(report.metrics.totalPixels).toBe(256);
    expect(report.metrics.changedPixels).toBe(1);
    expect(report.metrics.mse).toBe((254 ** 2 + 4 ** 2 + 5 ** 2) / (3 * 256));
    expect(report.reference.sha256).toMatch(/^[a-f0-9]{64}$/);
    expect(report.domain).toBe('rgb24');
    expect(report).not.toHaveProperty('referenceRgb');
    const saved = await readFile(output, 'utf8');
    await page.getByRole('button', { name: 'Exportar región JSON', exact: true }).click();
    await expect(microscope.getByRole('alert')).toContainText('El destino ya existe');
    expect(await readFile(output, 'utf8')).toBe(saved);
    const overview = page.getByTestId('comparison-canvas');
    await overview.scrollIntoViewIfNeeded();
    const box = (await overview.boundingBox())!;
    await overview.evaluate((canvas) =>
      canvas.addEventListener('click', (raw) => {
        const event = raw as MouseEvent;
        const rect = canvas.getBoundingClientRect();
        canvas.setAttribute(
          'data-last-test-click',
          JSON.stringify({
            x: event.clientX - rect.left,
            y: event.clientY - rect.top,
            width: rect.width,
            height: rect.height,
          }),
        );
      }),
    );
    // Ignore a click in the letterbox, then move near the bottom-right of the native image.
    await overview.click({ position: { x: box.width / 2, y: 1 } });
    await expect(page.getByLabel('Centro X', { exact: true })).toHaveValue('1');
    const scale = Math.min(box.width / 768, box.height / 24);
    await overview.click({
      position: {
        x: (box.width - 768 * scale) / 2 + 766.5 * scale,
        y: (box.height - 24 * scale) / 2 + 22.5 * scale,
      },
    });
    // Verify the actual browser event: Windows can quantize pointer positions to whole CSS pixels.
    const pointer = JSON.parse((await overview.getAttribute('data-last-test-click'))!) as {
      x: number;
      y: number;
      width: number;
      height: number;
    };
    const renderedScale = Math.min(pointer.width / 768, pointer.height / 24);
    const sampleX = Math.floor((pointer.x - (pointer.width - 768 * renderedScale) / 2) / renderedScale);
    const sampleY = Math.floor((pointer.y - (pointer.height - 24 * renderedScale) / 2) / renderedScale);
    await expect(page.getByLabel('Centro X', { exact: true })).toHaveValue(
      String(Math.floor(((sampleX + 0.5) * 1024) / 768)),
    );
    await expect(page.getByLabel('Centro Y', { exact: true })).toHaveValue(
      String(Math.floor(((sampleY + 0.5) * 32) / 24)),
    );
    await page.getByLabel('Centro X', { exact: true }).fill('1023');
    await page.getByLabel('Centro Y', { exact: true }).fill('31');
    await expect(page.getByTestId('roi-coordinates')).toHaveText('x=1008, y=16 · 16 × 16 píxeles');
    await expect(page.getByTestId('pixel-values')).toContainText('Píxel (1023, 31)');
    await expect(page.getByTestId('roi-psnr')).toContainText('∞');
    await page.getByLabel('Centro X', { exact: true }).fill('1');
    await page.getByLabel('Centro Y', { exact: true }).fill('4');
    await expect(page.getByTestId('roi-coordinates')).toContainText('x=0, y=0');
    await mkdir('artifacts', { recursive: true });
    await page.getByTestId('pixel-values').scrollIntoViewIfNeeded();
    await page.screenshot({ path: 'artifacts/native-microscope-metrics-desktop.png' });
    await microscope.evaluate((section) => {
      const scroll = section.closest('.comparison-scroll')!;
      const summary = scroll.querySelector('.comparison-summary')!;
      scroll.scrollTop +=
        section.getBoundingClientRect().top -
        scroll.getBoundingClientRect().top -
        summary.getBoundingClientRect().height -
        12;
    });
    await page.screenshot({ path: 'artifacts/native-microscope-desktop.png' });
    await page
      .getByLabel('Candidato B', { exact: true })
      .selectOption((await page.evaluate(() => window.engineer.snapshot())).assets[0].id);
    await expect(
      page.getByRole('region', { name: 'Microscopio de píxeles nativos', exact: true }),
    ).toHaveCount(0);
    expect(errors).toEqual([]);
  } finally {
    await app?.close();
    await rm(directory, { recursive: true, force: true });
  }
});
