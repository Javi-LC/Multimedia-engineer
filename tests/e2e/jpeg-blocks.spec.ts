import { _electron as electron, expect, test } from '@playwright/test';
import { mkdtemp, mkdir, rm } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';

test('JPEG block lesson connects spatial pixels, DCT basis, quantization and measured reconstruction', async () => {
  test.setTimeout(90000);
  const directory = await mkdtemp(path.join(os.tmpdir(), 'me-jpeg-lesson-'));
  const env = Object.fromEntries(
    Object.entries(process.env).filter((entry): entry is [string, string] => entry[1] !== undefined),
  );
  env.ME_USER_DATA = path.join(directory, 'profile');
  delete env.ELECTRON_RUN_AS_NODE;
  delete env.ME_DEV_URL;
  const app = await electron.launch({ args: ['.'], env });
  try {
    const page = await app.firstWindow();
    const errors: string[] = [];
    page.on('pageerror', (error) => errors.push(error.message));
    await page.getByRole('button', { name: 'Aprender', exact: true }).click();
    await page
      .getByRole('region', { name: 'Academy de cuantización', exact: true })
      .getByText('Práctica guiada', { exact: true })
      .click();
    await page
      .getByLabel('Mi predicción', { exact: true })
      .fill('Mi nota de cuantización permanece entre prácticas.');
    await page.getByRole('button', { name: 'JPEG por bloques', exact: true }).click();
    const lesson = page.getByRole('region', { name: 'Academy de JPEG por bloques', exact: true });
    await expect(lesson).toBeVisible();
    await lesson.getByText('Práctica guiada', { exact: true }).click();
    const example = lesson.getByLabel('Ejemplo JPEG', { exact: true });
    const quantize = lesson.getByLabel('Aplicar cuantización JPEG', { exact: true });
    const factor = lesson.getByLabel('Factor de cuantización JPEG', { exact: true });
    const gain = lesson.getByLabel('Ganancia del error JPEG', { exact: true });
    const column = lesson.getByLabel('Columna de bloque JPEG', { exact: true });
    const row = lesson.getByLabel('Fila de bloque JPEG', { exact: true });
    const number = (value: string) =>
      Number(value.trim().replaceAll('−', '-').replaceAll('.', '').replace(',', '.'));
    const readCanvas = (id: string) =>
      page.getByTestId(id).evaluate((canvas: HTMLCanvasElement) => ({
        width: canvas.width,
        height: canvas.height,
        pixels: Array.from(canvas.getContext('2d')!.getImageData(0, 0, canvas.width, canvas.height).data),
      }));
    await lesson
      .getByLabel('Mi predicción JPEG', { exact: true })
      .fill('Al cuantizar perderemos precisión; la DCT sola cambia la representación.');
    await quantize.uncheck();
    for (const pattern of ['edge', 'gradient', 'texture']) {
      await example.selectOption(pattern);
      await expect(page.getByTestId('jpeg-mse')).toHaveText('0');
      await expect(page.getByTestId('jpeg-psnr')).toContainText('∞');
      await expect(page.getByTestId('jpeg-nonzero')).toHaveText('—');
      const original = await readCanvas('jpeg-original');
      expect(original.width).toBe(128);
      expect(original.height).toBe(64);
      expect(await readCanvas('jpeg-reconstructed')).toEqual(original);
    }
    await example.selectOption('edge');
    await quantize.check();
    await factor.fill('4');
    await lesson.getByText('Mapa de error', { exact: true }).click();
    await gain.selectOption('1');
    await expect(page.getByTestId('jpeg-mse')).not.toHaveText('0');
    const [source, reconstructed, difference] = await Promise.all(
      ['jpeg-original', 'jpeg-reconstructed', 'jpeg-error'].map(readCanvas),
    );
    let squared = 0;
    const expectedDifference = new Array<number>(source.pixels.length);
    for (let i = 0; i < source.pixels.length; i += 4) {
      for (let channel = 0; channel < 3; channel++) {
        const error = Math.abs(source.pixels[i + channel] - reconstructed.pixels[i + channel]);
        squared += error * error;
        expectedDifference[i + channel] = error;
      }
      expectedDifference[i + 3] = 255;
    }
    expect(difference.pixels).toEqual(expectedDifference);
    const mseText = await page.getByTestId('jpeg-mse').innerText();
    expect(number(mseText)).toBeCloseTo(squared / (128 * 64 * 3), 3);
    await gain.selectOption('16');
    expect((await readCanvas('jpeg-error')).pixels).toEqual(
      difference.pixels.map((value, index) => (index % 4 === 3 ? 255 : Math.min(255, value * 16))),
    );
    await expect(page.getByTestId('jpeg-mse')).toHaveText(mseText);
    await lesson.getByLabel('Cuadrícula de bloques JPEG', { exact: true }).uncheck();
    expect(await readCanvas('jpeg-original')).toEqual(source);
    await lesson.getByLabel('Cuadrícula de bloques JPEG', { exact: true }).check();
    const overview = page.getByTestId('jpeg-original');
    await overview.scrollIntoViewIfNeeded();
    const size = (await overview.boundingBox())!;
    await overview.click({ position: { x: (size.width * 124) / 128, y: (size.height * 60) / 64 } });
    await expect(column).toHaveValue('15');
    await expect(row).toHaveValue('7');
    await expect(page.getByTestId('jpeg-block-location')).toContainText('píxeles (120, 56) a (127, 63)');
    await lesson.getByText('Coordenadas del bloque', { exact: true }).click();
    await column.fill('16');
    await expect(lesson.getByRole('alert')).toContainText('índices enteros');
    await expect(page.getByTestId('jpeg-block-original')).toHaveCount(0);
    await column.fill('7');
    await row.fill('3');
    await expect(page.getByTestId('jpeg-block-location')).toContainText('píxeles (56, 24) a (63, 31)');
    const [blockA, blockB] = await Promise.all(
      ['jpeg-block-original', 'jpeg-block-reconstructed'].map(readCanvas),
    );
    let blockSquared = 0;
    for (let y = 0; y < 8; y++)
      for (let x = 0; x < 8; x++) {
        const offset = (y * 8 + x) * 4;
        expect(blockA.pixels[offset]).toBe(source.pixels[((24 + y) * 128 + 56 + x) * 4]);
        blockSquared += (blockA.pixels[offset] - blockB.pixels[offset]) ** 2;
      }
    await lesson.getByText('Ver coeficientes', { exact: true }).click();
    expect(number(await page.getByTestId('jpeg-block-mse').innerText())).toBeCloseTo(blockSquared / 64, 3);
    await lesson.getByLabel('Matriz JPEG', { exact: true }).selectOption('dct');
    await lesson.getByRole('button', { name: 'Coeficiente u=1, v=0', exact: true }).click();
    // Independent direct double-sum oracle, instead of importing the separable production transform.
    const coefficient = (u: number, v: number) => {
      let sum = 0;
      for (let y = 0; y < 8; y++)
        for (let x = 0; x < 8; x++)
          sum +=
            (blockA.pixels[(y * 8 + x) * 4] - 128) *
            Math.cos(((2 * x + 1) * u * Math.PI) / 16) *
            Math.cos(((2 * y + 1) * v * Math.PI) / 16);
      return 0.25 * (u === 0 ? 1 / Math.sqrt(2) : 1) * (v === 0 ? 1 / Math.sqrt(2) : 1) * sum;
    };
    const expectedF = coefficient(1, 0);
    const detail = page.getByTestId('jpeg-coefficient-detail');
    expect(Number(await detail.getAttribute('data-coefficient'))).toBeCloseTo(expectedF, 9);
    expect(number(await page.getByTestId('jpeg-coefficient-raw').innerText())).toBeCloseTo(expectedF, 3);
    const step = 4 * (8 + 4 * 1);
    const integer = Math.sign(expectedF) * Math.floor(Math.abs(expectedF) / step + 0.5);
    await expect(page.getByTestId('jpeg-coefficient-step')).toHaveText(String(step));
    await expect(page.getByTestId('jpeg-coefficient-quantized')).toHaveText(String(integer));
    expect(number(await page.getByTestId('jpeg-coefficient-restored').innerText())).toBe(integer * step);
    const horizontal = await readCanvas('jpeg-basis');
    expect(horizontal).toMatchObject({ width: 8, height: 8 });
    for (let y = 1; y < 8; y++)
      expect(horizontal.pixels.slice(y * 8 * 4, (y + 1) * 8 * 4)).toEqual(horizontal.pixels.slice(0, 8 * 4));
    expect(horizontal.pixels[0]).not.toBe(horizontal.pixels[7 * 4]);
    await lesson.getByRole('button', { name: 'Coeficiente u=0, v=1', exact: true }).click();
    const vertical = await readCanvas('jpeg-basis');
    for (let y = 0; y < 8; y++)
      for (let x = 1; x < 8; x++) expect(vertical.pixels[(y * 8 + x) * 4]).toBe(vertical.pixels[y * 8 * 4]);
    expect(vertical.pixels[0]).not.toBe(vertical.pixels[7 * 8 * 4]);
    await lesson.getByRole('button', { name: 'Coeficiente u=0, v=0', exact: true }).click();
    const mean =
      Array.from({ length: 64 }, (_, i) => blockA.pixels[i * 4]).reduce((sum, value) => sum + value) / 64;
    expect(Number(await detail.getAttribute('data-coefficient'))).toBeCloseTo(8 * (mean - 128), 9);
    expect(new Set((await readCanvas('jpeg-basis')).pixels.filter((_, i) => i % 4 !== 3)).size).toBe(1);
    await lesson.getByRole('button', { name: 'Coeficiente u=1, v=0', exact: true }).focus();
    await page.keyboard.press('ArrowDown');
    await expect(detail).toHaveAttribute('data-u', '1');
    await expect(detail).toHaveAttribute('data-v', '1');
    await factor.fill('0.1');
    await expect(lesson.getByRole('alert')).toContainText('factor entre');
    await expect(page.getByTestId('jpeg-mse')).toHaveCount(0);
    await factor.fill('4');
    await expect(page.getByTestId('jpeg-mse')).toHaveText(mseText);
    await mkdir('artifacts', { recursive: true });
    await lesson.locator('.comparison-scroll').evaluate((element) => {
      element.scrollTop = 0;
    });
    await page.screenshot({ path: 'artifacts/jpeg-blocks-desktop.png' });
    await lesson.getByText('Ver coeficientes', { exact: true }).click();
    await lesson.getByRole('button', { name: 'Coeficiente u=1, v=0', exact: true }).click();
    await lesson.locator('.jpeg-matrix-toolbar').evaluate((element) => {
      element.scrollIntoView({ block: 'start' });
    });
    await page.screenshot({ path: 'artifacts/jpeg-coefficients-desktop.png' });
    await detail.scrollIntoViewIfNeeded();
    await page.screenshot({ path: 'artifacts/jpeg-coefficient-flow-desktop.png' });
    await lesson.getByRole('button', { name: '4 / Reconstruir', exact: true }).click();
    await lesson
      .getByLabel('Mi explicación JPEG', { exact: true })
      .fill('La cuantización cambia F; la inversa combina las 64 bases para reconstruir el bloque.');
    await page.getByRole('button', { name: 'Cuantización', exact: true }).click();
    await expect(page.getByLabel('Mi predicción', { exact: true })).toHaveValue(
      'Mi nota de cuantización permanece entre prácticas.',
    );
    await page.getByRole('button', { name: 'JPEG por bloques', exact: true }).click();
    await expect(factor).toHaveValue('4');
    await expect(lesson.getByLabel('Mi explicación JPEG', { exact: true })).toHaveValue(
      'La cuantización cambia F; la inversa combina las 64 bases para reconstruir el bloque.',
    );
    await lesson.getByRole('button', { name: '1 / Observar', exact: true }).click();
    await expect(lesson.getByLabel('Mi predicción JPEG', { exact: true })).toHaveValue(
      'Al cuantizar perderemos precisión; la DCT sola cambia la representación.',
    );
    await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0].setContentSize(1100, 720));
    await lesson.locator('.comparison-scroll').evaluate((element) => {
      element.scrollTop = 0;
    });
    await expect(page.getByTestId('jpeg-reconstructed')).toBeInViewport({ ratio: 0.98 });
    await expect(page.getByTestId('jpeg-block-reconstructed')).toBeInViewport({ ratio: 0.98 });
    await page.screenshot({ path: 'artifacts/jpeg-blocks-compact.png' });
    expect(errors).toEqual([]);
  } finally {
    await app.close();
    await rm(directory, { recursive: true, force: true });
  }
});
