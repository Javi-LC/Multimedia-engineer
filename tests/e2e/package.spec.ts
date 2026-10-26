import { _electron as electron, expect, test } from '@playwright/test';
import { existsSync } from 'node:fs';
import { mkdtemp, rm } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { createWave } from '../helpers/media';
import { localToolDirectories } from '../../src/main/capabilities/registry';

test('packaged executable handles missing engines and configures them without a global PATH', async () => {
  const executablePath = path.resolve('release/win-unpacked/Multimedia Engineer.exe');
  test.skip(!existsSync(executablePath), 'Run npm run package to validate the Windows executable');
  const directory = await mkdtemp(path.join(os.tmpdir(), 'me-package-'));
  const wave = await createWave(directory);
  const env: Record<string, string> = Object.fromEntries(
    Object.entries(process.env).filter((entry): entry is [string, string] => entry[1] !== undefined),
  );
  for (const key of Object.keys(env))
    if (['PATH', 'ME_FFMPEG_PATH', 'ME_FFPROBE_PATH', 'ELECTRON_RUN_AS_NODE'].includes(key.toUpperCase()))
      delete env[key];
  env.ME_USER_DATA = path.join(directory, 'profile');
  const app = await electron.launch({ executablePath, env });
  const page = await app.firstWindow();
  try {
    await expect(page.locator('.explorer-bottom')).toContainText('no detectado');
    await app.evaluate(({ dialog }, file) => {
      dialog.showOpenDialog = async () => ({ canceled: false, filePaths: [file] });
    }, wave);
    await page.getByRole('button', { name: /Importar archivos/ }).click();
    await expect(page.locator('.inspector')).toContainText('FFprobe no está disponible');
    await page.getByRole('button', { name: 'Motores y capacidades', exact: true }).click();
    const tools = (await localToolDirectories(process.cwd())).find((directory) =>
      existsSync(path.join(directory, 'ffmpeg.exe')),
    );
    expect(tools).toBeTruthy();
    await app.evaluate(({ dialog }, folder) => {
      dialog.showOpenDialog = async () => ({ canceled: false, filePaths: [folder!] });
    }, tools);
    await page.getByRole('button', { name: 'Configurar carpeta', exact: true }).click();
    await expect(page.locator('.engine .badge').first()).toHaveText('DISPONIBLE');
    await page.getByTestId('asset-row').click({ button: 'right' });
    await page.getByRole('button', { name: 'Volver a inspeccionar', exact: true }).click();
    await expect(page.locator('.inspector')).toContainText('48000 Hz');
    await page.getByRole('button', { name: 'Inspección', exact: true }).click();
    await expect(page.getByText(/Envolvente min\/max calculada/)).toBeVisible();
    await page.screenshot({ path: 'artifacts/packaged-desktop.png' });
  } finally {
    await app.close();
    await rm(directory, { recursive: true, force: true });
  }
});
