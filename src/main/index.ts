import { app, BrowserWindow, dialog, ipcMain, Menu, protocol, session } from 'electron';
import path from 'node:path';
import { writeFile } from 'node:fs/promises';
import { z } from 'zod';
import type { Asset, Registry, Snapshot } from '../shared/contracts';
import { discoverTools, localToolDirectories } from './capabilities/registry';
import { inspectFile } from './adapters/ffprobe';
import { readState, saveState } from './storage/store';
import { mediaResponse } from './adapters/media-protocol';
import {
  availableOperations,
  buildArguments,
  displayCommand,
  requestSchema,
  validateOperation,
} from './operations/schemas';
import { TaskRunner } from './execution/tasks';
import { WaveformService } from './execution/waveforms';

protocol.registerSchemesAsPrivileged([
  {
    scheme: 'media',
    privileges: { standard: true, secure: true, supportFetchAPI: true, stream: true, corsEnabled: true },
  },
]);
if (process.env.ME_USER_DATA) app.setPath('userData', path.resolve(process.env.ME_USER_DATA));
let window: BrowserWindow;
let registry: Registry;
let toolsDirectory: string | undefined;
const assets = new Map<string, Asset>();
let runner: TaskRunner;
const waveforms = new WaveformService();
let quitting = false;
let saveChain = Promise.resolve();
const changed = () => {
  if (window && !window.isDestroyed()) window.webContents.send('workspace:changed');
};
const persist = () => {
  saveChain = saveChain
    .catch(() => {})
    .then(() =>
      saveState(app.getPath('userData'), {
        version: 1,
        paths: [...assets.values()].map((asset) => asset.path),
        toolsDirectory,
      }),
    );
  return saveChain;
};
const probePath = () => registry.tools.find((tool) => tool.id === 'ffprobe' && tool.available)?.path;
const getAsset = (id: unknown) => {
  const asset = assets.get(z.string().uuid().parse(id));
  if (!asset) throw new Error('El archivo ya no está en esta sesión');
  return asset;
};
async function scan() {
  registry = await discoverTools([
    ...(toolsDirectory ? [toolsDirectory] : []),
    ...(await localToolDirectories(app.getAppPath())),
  ]);
  changed();
  return registry;
}
async function addFiles(paths: string[]) {
  const added: Asset[] = [];
  for (const filePath of paths.slice(0, 100)) {
    const existing = [...assets.values()].find((asset) => asset.path === filePath);
    if (existing) {
      added.push(existing);
      continue;
    }
    if (assets.size >= 500) throw new Error('Límite de sesión: 500 archivos');
    const asset = await inspectFile(path.resolve(filePath), probePath());
    assets.set(asset.id, asset);
    added.push(asset);
    changed();
  }
  await persist();
  return added;
}
function handle(channel: string, action: (...args: unknown[]) => unknown) {
  ipcMain.handle(channel, (event, ...args: unknown[]) => {
    if (event.sender !== window.webContents || event.senderFrame !== window.webContents.mainFrame)
      throw new Error('Origen IPC no autorizado');
    return action(...args);
  });
}

app
  .whenReady()
  .then(async () => {
    const saved = await readState(app.getPath('userData'));
    toolsDirectory = saved.toolsDirectory;
    await scan();
    runner = new TaskRunner(changed, path.join(app.getPath('userData'), 'history'), async (output) => {
      await addFiles([output]);
    });
    protocol.handle('media', async (request) => {
      const url = new URL(request.url);
      const asset = assets.get(url.pathname.slice(1));
      if (url.host !== 'asset' || !asset?.previewUrl || !['GET', 'HEAD'].includes(request.method))
        return new Response('No autorizado', { status: 403 });
      try {
        return await mediaResponse(asset.path, request);
      } catch {
        return new Response('Archivo no disponible', { status: 404 });
      }
    });
    window = new BrowserWindow({
      width: 1500,
      height: 960,
      minWidth: 1100,
      minHeight: 720,
      backgroundColor: '#101418',
      icon: path.join(__dirname, '../renderer/icon.png'),
      title: 'Multimedia Engineer',
      show: false,
      webPreferences: {
        preload: path.join(__dirname, '../preload/index.cjs'),
        contextIsolation: true,
        nodeIntegration: false,
        sandbox: true,
        webSecurity: true,
      },
    });
    window.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
    window.webContents.on('will-navigate', (event) => event.preventDefault());
    session.defaultSession.setPermissionRequestHandler((_wc, _permission, callback) => callback(false));
    session.defaultSession.setPermissionCheckHandler(() => false);
    const devUrl =
      !app.isPackaged && process.env.ME_DEV_URL === 'http://127.0.0.1:5173'
        ? process.env.ME_DEV_URL
        : undefined;
    const csp = `default-src 'self'; script-src 'self'${devUrl ? " 'unsafe-inline'" : ''}; style-src 'self' 'unsafe-inline'; img-src 'self' media: data:; media-src media: blob:; connect-src 'self' media:${devUrl ? ' ws://127.0.0.1:5173' : ''}; object-src 'none'; frame-src 'none'; base-uri 'none'; form-action 'none'`;
    session.defaultSession.webRequest.onHeadersReceived((details, callback) =>
      callback({ responseHeaders: { ...details.responseHeaders, 'Content-Security-Policy': [csp] } }),
    );
    handle('workspace:snapshot', (): Snapshot => ({
      assets: [...assets.values()],
      registry,
      operations: availableOperations(registry),
      tasks: runner.tasks,
    }));
    handle('assets:import', async () => {
      const result = await dialog.showOpenDialog(window, {
        title: 'Importar contenido multimedia',
        properties: ['openFile', 'multiSelections'],
        filters: [
          {
            name: 'Multimedia',
            extensions: [
              'png',
              'jpg',
              'jpeg',
              'webp',
              'bmp',
              'tif',
              'tiff',
              'gif',
              'wav',
              'mp3',
              'flac',
              'ogg',
              'm4a',
              'mp4',
              'mkv',
              'mov',
              'avi',
              'webm',
            ],
          },
          { name: 'Todos los archivos', extensions: ['*'] },
        ],
      });
      return result.canceled ? [] : addFiles(result.filePaths);
    });
    handle('assets:inspect', async (id) => {
      const old = getAsset(id);
      const asset = await inspectFile(old.path, probePath(), old.id);
      assets.set(asset.id, asset);
      changed();
      return asset;
    });
    handle('assets:waveform', (id, requestId) =>
      waveforms.request(getAsset(id), registry, z.string().uuid().parse(requestId)),
    );
    handle('assets:cancel-waveform', (requestId) => waveforms.cancel(z.string().uuid().parse(requestId)));
    handle('assets:remove', async (id) => {
      assets.delete(getAsset(id).id);
      await persist();
      changed();
    });
    handle('assets:export', async (id) => {
      const asset = getAsset(id);
      const result = await dialog.showSaveDialog(window, {
        title: 'Exportar inspección',
        defaultPath: `${asset.name}.metadata.json`,
        filters: [{ name: 'JSON', extensions: ['json'] }],
      });
      if (result.canceled || !result.filePath) return false;
      if (
        [...assets.values()].some(
          (item) => path.resolve(item.path).toLowerCase() === path.resolve(result.filePath!).toLowerCase(),
        )
      )
        throw new Error('No se puede sobrescribir un archivo de la sesión');
      await writeFile(
        result.filePath,
        JSON.stringify(
          {
            application: 'Multimedia Engineer',
            exportedAt: new Date().toISOString(),
            tool: registry.tools.find((tool) => tool.id === 'ffprobe'),
            provenance: {
              bytes: 'filesystem',
              kind: 'inferred from streams/container',
              probe: 'ffprobe output; may contain demuxer estimates',
            },
            asset,
          },
          null,
          2,
        ),
      );
      return true;
    });
    handle('tools:scan', scan);
    handle('tools:configure', async () => {
      const result = await dialog.showOpenDialog(window, {
        title: 'Carpeta que contiene ffmpeg y ffprobe',
        properties: ['openDirectory'],
      });
      if (result.canceled) return null;
      toolsDirectory = result.filePaths[0];
      await persist();
      return scan();
    });
    handle('operation:preview', (raw) => {
      const request = requestSchema.parse(raw),
        asset = getAsset(request.assetId);
      const { schema, values } = validateOperation(request, asset, availableOperations(registry));
      const executable = registry.tools.find((tool) => tool.id === 'ffmpeg')!.path!;
      return displayCommand(
        executable,
        buildArguments(asset, schema, values, `<destino.${schema.extension}>`),
      );
    });
    handle('operation:run', async (raw) => {
      if (runner.busy) throw new Error('Ya hay una tarea en ejecución');
      const request = requestSchema.parse(raw),
        asset = getAsset(request.assetId);
      const { schema, values } = validateOperation(request, asset, availableOperations(registry));
      const result = await dialog.showSaveDialog(window, {
        title: 'Guardar resultado en un archivo nuevo',
        defaultPath: path.join(
          path.dirname(asset.path),
          `${path.parse(asset.name).name}-processed.${schema.extension}`,
        ),
        filters: [{ name: schema.muxer, extensions: [schema.extension] }],
      });
      if (result.canceled || !result.filePath) return null;
      const tool = registry.tools.find((item) => item.id === 'ffmpeg' && item.available)!;
      return runner.start(tool.path!, tool.version!, asset, schema, values, result.filePath);
    });
    handle('task:cancel', (id) => runner.cancel(z.string().uuid().parse(id)));
    Menu.setApplicationMenu(
      Menu.buildFromTemplate([
        {
          label: 'Archivo',
          submenu: [
            {
              label: 'Importar archivos…',
              accelerator: 'CmdOrCtrl+O',
              click: () => window.webContents.send('assets:request-import'),
            },
            { type: 'separator' },
            { role: 'quit', label: 'Salir' },
          ],
        },
        {
          label: 'Editar',
          submenu: [
            { role: 'undo', label: 'Deshacer' },
            { role: 'redo', label: 'Rehacer' },
            { type: 'separator' },
            { role: 'cut', label: 'Cortar' },
            { role: 'copy', label: 'Copiar' },
            { role: 'paste', label: 'Pegar' },
            { role: 'selectAll', label: 'Seleccionar todo' },
          ],
        },
        {
          label: 'Vista',
          submenu: [
            { role: 'resetZoom', label: 'Restablecer zoom' },
            { role: 'zoomIn', label: 'Ampliar' },
            { role: 'zoomOut', label: 'Reducir' },
            { role: 'togglefullscreen', label: 'Pantalla completa' },
            ...(!app.isPackaged
              ? [{ role: 'toggleDevTools' as const, label: 'Herramientas de desarrollo' }]
              : []),
          ],
        },
      ]),
    );
    window.once('ready-to-show', () => window.show());
    if (devUrl) await window.loadURL(devUrl);
    else await window.loadFile(path.join(__dirname, '../renderer/index.html'));
    for (const filePath of saved.paths) {
      try {
        await addFiles([filePath]);
      } catch (error) {
        registry.diagnostics.push(`No se restauró ${path.basename(filePath)}: ${String(error)}`);
      }
    }
    changed();
  })
  .catch((error) => {
    dialog.showErrorBox('Multimedia Engineer — Inicio fallido', String(error));
    app.quit();
  });
app.on('window-all-closed', () => app.quit());
app.on('before-quit', (event) => {
  if (quitting) return;
  event.preventDefault();
  quitting = true;
  void (async () => {
    await runner?.shutdown();
    await waveforms.shutdown();
    await saveChain.catch(() => {});
    app.quit();
  })();
});
