import { _electron as electron, expect, test } from '@playwright/test';
import { mkdtemp, mkdir, rm } from 'node:fs/promises';
import path from 'node:path';
import os from 'node:os';

test('chroma lesson shows measured sampling, component planes, pixel footprints and reversible controls', async () => {
  test.setTimeout(60000);
  const directory = await mkdtemp(path.join(os.tmpdir(), 'me-chroma-'));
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
      .fill('Mi predicción de cuantización se conserva al cambiar de práctica.');
    await page.getByRole('button', { name: 'Crominancia', exact: true }).click();
    const lesson = page.getByRole('region', { name: 'Academy de crominancia', exact: true });
    await expect(lesson).toBeVisible();
    await lesson.getByText('Práctica guiada', { exact: true }).click();
    await lesson
      .getByLabel('Mi predicción de crominancia', { exact: true })
      .fill('Compartir color puede cambiar bordes sin reducir las dimensiones RGB.');
    const mode = (value: string) =>
      lesson.getByRole('button', { name: value.split('').join(':'), exact: true });
    const example = lesson.getByLabel('Ejemplo de crominancia', { exact: true });
    const gain = lesson.getByLabel('Ganancia del error cromático', { exact: true });
    const readCanvas = (id: string) =>
      page.getByTestId(id).evaluate((canvas: HTMLCanvasElement) => ({
        width: canvas.width,
        height: canvas.height,
        pixels: Array.from(canvas.getContext('2d')!.getImageData(0, 0, canvas.width, canvas.height).data),
      }));
    await expect(mode('444')).toHaveAttribute('aria-pressed', 'true');
    await expect(page.getByTestId('chroma-mse')).toHaveText('0');
    await expect(page.getByTestId('chroma-psnr')).toContainText('∞');
    const source = await readCanvas('chroma-original');
    expect(source.width).toBe(192);
    expect(source.height).toBe(96);
    expect(await readCanvas('chroma-reconstructed')).toEqual(source);
    const yPlane = await readCanvas('plane-y');
    expect(await readCanvas('plane-cb')).toMatchObject({ width: 192, height: 96 });
    await mode('422').click();
    await expect(page.getByTestId('chroma-mse')).not.toHaveText('0');
    expect(await readCanvas('plane-y')).toEqual(yPlane);
    expect(await readCanvas('plane-cb')).toMatchObject({ width: 96, height: 96 });
    expect(await readCanvas('plane-cr')).toMatchObject({ width: 96, height: 96 });
    await expect(page.getByTestId('chroma-samples')).toContainText(
      (192 * 96 + 2 * 96 * 96).toLocaleString('es-ES'),
    );
    await mode('420').click();
    expect(await readCanvas('plane-y')).toEqual(yPlane);
    expect(await readCanvas('plane-cb')).toMatchObject({ width: 96, height: 48 });
    expect(await readCanvas('plane-cr')).toMatchObject({ width: 96, height: 48 });
    await expect(page.getByTestId('chroma-samples')).toContainText(
      (192 * 96 + 2 * 96 * 48).toLocaleString('es-ES'),
    );
    await lesson.getByText('Mapa de error y planos de color', { exact: true }).click();
    await gain.selectOption('1');
    const reconstructed = await readCanvas('chroma-reconstructed');
    const difference = await readCanvas('chroma-error');
    let squared = 0;
    let changed = 0;
    const expectedDifference = new Array<number>(source.pixels.length);
    for (let i = 0; i < source.pixels.length; i += 4) {
      let differs = false;
      for (let channel = 0; channel < 3; channel++) {
        const error = Math.abs(source.pixels[i + channel] - reconstructed.pixels[i + channel]);
        squared += error * error;
        differs ||= error !== 0;
        expectedDifference[i + channel] = error;
      }
      if (differs) changed++;
      expectedDifference[i + 3] = 255;
    }
    expect(difference.pixels).toEqual(expectedDifference);
    expect(changed).toBeGreaterThan(0);
    const mseText = await page.getByTestId('chroma-mse').innerText();
    const measuredMse = Number(mseText.replaceAll('.', '').replace(',', '.'));
    expect(measuredMse).toBeCloseTo(squared / (source.width * source.height * 3), 3);
    await gain.selectOption('16');
    await expect(page.getByTestId('chroma-mse')).toHaveText(mseText);
    const amplified = await readCanvas('chroma-error');
    expect(amplified.pixels).toEqual(
      difference.pixels.map((value, index) => (index % 4 === 3 ? 255 : Math.min(255, value * 16))),
    );
    await lesson.getByText('Muestras del píxel seleccionado', { exact: true }).click();
    await lesson.getByLabel('Píxel X de crominancia', { exact: true }).fill('13');
    await lesson.getByLabel('Píxel Y de crominancia', { exact: true }).fill('7');
    await expect(page.getByTestId('chroma-pixel-detail')).toContainText(
      'Píxel (13, 7) · bloque (12, 6), 2 × 2',
    );
    await expect(page.getByTestId('chroma-grid')).toBeVisible();
    await lesson.getByLabel('Píxel X de crominancia', { exact: true }).fill('-1');
    await expect(lesson.getByRole('alert')).toContainText('coordenadas enteras');
    await expect(page.getByTestId('chroma-pixel-detail')).toHaveCount(0);
    await lesson.getByLabel('Píxel X de crominancia', { exact: true }).fill('97');
    await lesson.getByLabel('Píxel Y de crominancia', { exact: true }).fill('47');
    await expect(page.getByTestId('chroma-pixel-detail')).toContainText(
      'Píxel (97, 47) · bloque (96, 46), 2 × 2',
    );
    await expect(page.getByTestId('chroma-pixel-detail')).not.toContainText('Δ B − A: 0, 0, 0');
    await mkdir('artifacts', { recursive: true });
    await page.getByTestId('chroma-reconstructed').scrollIntoViewIfNeeded();
    await page.screenshot({ path: 'artifacts/chroma-academy-desktop.png' });
    await page.getByTestId('chroma-grid').scrollIntoViewIfNeeded();
    await page.screenshot({ path: 'artifacts/chroma-sampling-desktop.png' });
    await example.selectOption('grayscale');
    for (const value of ['444', '422', '420']) {
      await mode(value).click();
      await expect(page.getByTestId('chroma-mse')).toHaveText('0');
      await expect(page.getByTestId('chroma-psnr')).toContainText('∞');
      expect(await readCanvas('chroma-reconstructed')).toEqual(await readCanvas('chroma-original'));
    }
    await example.selectOption('chroma-checker');
    await mode('422').click();
    const stripes = await readCanvas('chroma-original');
    const horizontalSampling = await readCanvas('chroma-reconstructed');
    // Right-hand horizontal stripes vary vertically: 422 keeps them, 420 combines adjacent rows.
    const sampleX = 150;
    for (let y = 0; y < 96; y++) {
      const offset = (y * 192 + sampleX) * 4;
      expect(horizontalSampling.pixels.slice(offset, offset + 4)).toEqual(
        stripes.pixels.slice(offset, offset + 4),
      );
    }
    await mode('420').click();
    const verticalSampling = await readCanvas('chroma-reconstructed');
    expect(
      Array.from({ length: 96 }, (_, y) => (y * 192 + sampleX) * 4).some(
        (offset) => verticalSampling.pixels[offset] !== stripes.pixels[offset],
      ),
    ).toBe(true);
    await mode('444').click();
    await expect(page.getByTestId('chroma-mse')).toHaveText('0');
    expect(await readCanvas('chroma-reconstructed')).toEqual(stripes);
    await lesson.getByRole('button', { name: '3 / Explicar', exact: true }).click();
    await lesson
      .getByLabel('Mi explicación de crominancia', { exact: true })
      .fill('4:2:0 comparte color en ambas direcciones de este modelo.');
    await page.getByRole('button', { name: 'Cuantización', exact: true }).click();
    await expect(page.getByLabel('Mi predicción', { exact: true })).toHaveValue(
      'Mi predicción de cuantización se conserva al cambiar de práctica.',
    );
    await page.getByRole('button', { name: 'Crominancia', exact: true }).click();
    await expect(example).toHaveValue('chroma-checker');
    await expect(lesson.getByLabel('Mi explicación de crominancia', { exact: true })).toHaveValue(
      '4:2:0 comparte color en ambas direcciones de este modelo.',
    );
    await lesson.getByRole('button', { name: '1 / Predecir', exact: true }).click();
    await expect(lesson.getByLabel('Mi predicción de crominancia', { exact: true })).toHaveValue(
      'Compartir color puede cambiar bordes sin reducir las dimensiones RGB.',
    );
    expect(errors).toEqual([]);
  } finally {
    await app.close();
    await rm(directory, { recursive: true, force: true });
  }
});
