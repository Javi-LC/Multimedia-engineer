import { _electron as electron, expect, test } from '@playwright/test';
import { mkdtemp, mkdir, rm, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { discoverTools, localToolDirectories } from '../../src/main/capabilities/registry';
import { runProcess } from '../../src/main/execution/process';

test('real image and video previews, and a corrupt-media error', async () => {
  const directory = await mkdtemp(path.join(os.tmpdir(), 'me-viewers-'));
  const registry = await discoverTools(await localToolDirectories(process.cwd()));
  const ffmpeg = registry.tools.find((tool) => tool.id === 'ffmpeg')?.path;
  test.skip(!ffmpeg, 'FFmpeg is required');
  const png = path.join(directory, 'color.png'),
    video = path.join(directory, 'motion.mp4'),
    corrupt = path.join(directory, 'corrupt.mp4');
  await runProcess(ffmpeg!, [
    '-v',
    'error',
    '-f',
    'lavfi',
    '-i',
    'testsrc2=size=640x360:rate=10',
    '-frames:v',
    '1',
    '-update',
    '1',
    png,
  ]);
  await runProcess(ffmpeg!, [
    '-v',
    'error',
    '-f',
    'lavfi',
    '-i',
    'testsrc2=size=640x360:rate=10',
    '-t',
    '2',
    '-c:v',
    'libx264',
    '-pix_fmt',
    'yuv420p',
    video,
  ]);
  await writeFile(corrupt, 'not valid media');
  const env: Record<string, string> = Object.fromEntries(
    Object.entries(process.env).filter((entry): entry is [string, string] => entry[1] !== undefined),
  );
  env.ME_USER_DATA = path.join(directory, 'profile');
  delete env.ELECTRON_RUN_AS_NODE;
  const app = await electron.launch({ args: ['.'], env });
  const page = await app.firstWindow();
  try {
    await app.evaluate(
      ({ dialog }, files) => {
        dialog.showOpenDialog = async () => ({ canceled: false, filePaths: files });
      },
      [png, video, corrupt],
    );
    await page.getByRole('button', { name: /Importar archivos/ }).click();
    await expect(page.getByTestId('asset-row')).toHaveCount(3);
    await expect(page.getByRole('heading', { name: 'No se pudo inspeccionar el archivo' })).toBeVisible();
    await page.getByTestId('asset-row').filter({ hasText: 'color.png' }).click();
    await expect
      .poll(() => page.locator('.media-image').evaluate((element: HTMLImageElement) => element.naturalWidth))
      .toBe(640);
    await mkdir('artifacts', { recursive: true });
    await page.screenshot({ path: 'artifacts/image-desktop.png' });
    const zoomIn = page.getByRole('button', { name: 'Ampliar imagen' });
    await zoomIn.click();
    await zoomIn.click();
    const viewport = page.getByRole('region', { name: 'Vista de imagen ampliada' });
    const zoomBounds = await viewport.evaluate((element) => {
      const image = element.querySelector('img')!;
      const viewportBounds = element.getBoundingClientRect();
      const imageBounds = image.getBoundingClientRect();
      element.scrollTo(element.scrollWidth, element.scrollHeight);
      return {
        left: imageBounds.left - viewportBounds.left,
        top: imageBounds.top - viewportBounds.top,
        scrollX: element.scrollLeft,
        scrollY: element.scrollTop,
      };
    });
    expect(zoomBounds.left).toBeGreaterThanOrEqual(0);
    expect(zoomBounds.top).toBeGreaterThanOrEqual(0);
    expect(zoomBounds.scrollX).toBeGreaterThan(0);
    expect(zoomBounds.scrollY).toBeGreaterThan(0);
    await page.getByRole('button', { name: 'Ajustar al visor' }).click();
    await expect(viewport).toHaveCount(0);
    await page.getByTestId('asset-row').filter({ hasText: 'motion.mp4' }).click();
    await expect
      .poll(() => page.locator('video').evaluate((element: HTMLVideoElement) => element.duration))
      .toBe(2);
    await page.locator('video').evaluate(async (element: HTMLVideoElement) => {
      element.currentTime = 1;
      await element.play();
    });
    await expect
      .poll(() => page.locator('video').evaluate((element: HTMLVideoElement) => element.currentTime))
      .toBeGreaterThan(1);
    await page.locator('video').evaluate((element: HTMLVideoElement) => element.pause());
    await page.screenshot({ path: 'artifacts/video-desktop.png' });
  } finally {
    await app.close();
    await rm(directory, { recursive: true, force: true });
  }
});
