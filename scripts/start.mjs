import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import electron from 'electron';

const root = fileURLToPath(new URL('../', import.meta.url));
const env = { ...process.env };
// Some IDE/agent shells inherit this flag; Electron must launch as a desktop app.
delete env.ELECTRON_RUN_AS_NODE;
delete env.ME_DEV_URL;
const child = spawn(electron, [root], { cwd: root, env, stdio: 'inherit', windowsHide: false });
child.on('error', (error) => {
  console.error(`No se pudo iniciar Multimedia Engineer: ${error.message}`);
  process.exitCode = 1;
});
child.on('exit', (code) => {
  process.exitCode = code ?? 0;
});
process.on('SIGINT', () => child.kill());
