import { _electron as electron, expect, test } from '@playwright/test';
import { mkdir, mkdtemp, rm } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';

test('video lesson compares prediction, follows the block and shows a scene cut', async () => {
  const directory = await mkdtemp(path.join(os.tmpdir(), 'me-video-learning-'));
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
    const errors: string[] = [];
    page.on('pageerror', (error) => errors.push(error.message));
    await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0].setContentSize(1100, 720));
    await page.getByRole('button', { name: 'Aprender', exact: true }).click();
    await page.getByRole('button', { name: 'Vídeo', exact: true }).click();
    const lab = page.getByRole('region', { name: 'Aprender vídeo' });
    const current = lab.getByTestId('motion-current');
    const mae = lab.getByTestId('motion-mae');
    const followMovement = lab.getByRole('button', { name: 'Seguir el movimiento', exact: true });
    const timeline = lab.getByRole('slider', { name: 'Fotograma actual' });
    await expect(lab.getByTestId('motion-vector')).toContainText('Misma posición');
    await expect(lab.getByTestId('motion-difference')).toBeInViewport({ ratio: 0.98 });
    await expect(lab.getByTestId('motion-reference')).toBeInViewport({ ratio: 0.98 });
    await expect(mae).toHaveText('2,88');
    await mkdir('artifacts', { recursive: true });
    await page.screenshot({ path: 'artifacts/video-motion-copy.png' });

    await followMovement.click();
    await expect(lab.getByTestId('motion-vector')).toContainText('8 px a la derecha');
    await expect(mae).toHaveText('0,11');
    await page.screenshot({ path: 'artifacts/video-motion-desktop.png' });
    await lab.getByRole('button', { name: 'Copiar tal cual', exact: true }).click();
    await expect(mae).toHaveText('2,88');
    await followMovement.click();
    await current.press('ArrowRight');
    await expect(lab.getByText(/se coloca en B en \(96, 48\)/)).toHaveCount(1);
    const bounds = (await current.boundingBox())!;
    await current.click({ position: { x: bounds.width * 0.44, y: bounds.height * 0.5 } });
    await expect(lab.getByTestId('motion-vector')).toContainText('8 px a la derecha');

    await lab.getByRole('button', { name: 'Probar un corte de escena', exact: true }).click();
    await expect(timeline).toHaveValue('12');
    const cutNotice = lab.getByText(/Cambian el fondo y la pelota/);
    await expect(cutNotice).toBeVisible();
    await expect(mae).toHaveText('37,45');
    await page.screenshot({ path: 'artifacts/video-motion-cut.png' });
    await lab.getByRole('button', { name: 'Fotograma siguiente', exact: true }).click();
    await expect(timeline).toHaveValue('13');
    await expect(cutNotice).toHaveCount(0);
    await lab.getByRole('button', { name: 'Volver a la pelota', exact: true }).click();
    await expect(timeline).toHaveValue('7');

    await lab.getByRole('button', { name: 'Reproducir', exact: true }).click();
    await expect.poll(async () => Number(await timeline.inputValue())).toBeGreaterThan(7);
    await lab.getByRole('button', { name: 'Pausar', exact: true }).click();
    await lab.getByRole('button', { name: 'Reproducir', exact: true }).click();
    await page.getByRole('button', { name: 'Cuantización', exact: true }).click();
    await page.getByRole('button', { name: 'Vídeo', exact: true }).click();
    await expect(lab.getByRole('button', { name: 'Reproducir', exact: true })).toBeVisible();
    expect(errors).toEqual([]);
  } finally {
    await app?.close();
    await rm(directory, { recursive: true, force: true });
  }
});
