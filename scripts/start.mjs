import { spawn } from 'node:child_process';
import { access, mkdir, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import electron from 'electron';

const root = fileURLToPath(new URL('../', import.meta.url));
const env = { ...process.env };
// Some IDE/agent shells inherit this flag; Electron must launch as a desktop app.
delete env.ELECTRON_RUN_AS_NODE;
delete env.ME_DEV_URL;
if (process.argv.includes('--demo')) {
  const fixtures = path.join(root, 'fixtures', 'generated');
  const paths = ['Patrón de color.png', 'Señal estéreo — 440 Hz.wav', 'Secuencia de prueba.mp4'].map((name) =>
    path.join(fixtures, name),
  );
  await Promise.all(paths.map((file) => access(file)));
  env.ME_USER_DATA = path.join(fixtures, 'demo-profile');
  await mkdir(env.ME_USER_DATA, { recursive: true });
  await writeFile(path.join(env.ME_USER_DATA, 'workspace.json'), JSON.stringify({ version: 1, paths }));
}
const child = spawn(electron, [root], { cwd: root, env, stdio: 'inherit', windowsHide: false });
child.on('error', (error) => {
  console.error(`No se pudo iniciar Multimedia Engineer: ${error.message}`);
  process.exitCode = 1;
});
child.on('exit', (code) => {
  process.exitCode = code ?? 0;
});
process.on('SIGINT', () => child.kill());
