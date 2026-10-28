import { contextBridge, ipcRenderer } from 'electron';
import type { Bridge } from '../shared/contracts';
function subscribe(channel: string, callback: () => void) {
  const handler = () => callback();
  ipcRenderer.on(channel, handler);
  return () => ipcRenderer.removeListener(channel, handler);
}
const bridge: Bridge = {
  snapshot: () => ipcRenderer.invoke('workspace:snapshot'),
  importFiles: () => ipcRenderer.invoke('assets:import'),
  reinspect: (id) => ipcRenderer.invoke('assets:inspect', id),
  removeAsset: (id) => ipcRenderer.invoke('assets:remove', id),
  scanTools: () => ipcRenderer.invoke('tools:scan'),
  configureTools: () => ipcRenderer.invoke('tools:configure'),
  preview: (request) => ipcRenderer.invoke('operation:preview', request),
  run: (request) => ipcRenderer.invoke('operation:run', request),
  cancel: (id) => ipcRenderer.invoke('task:cancel', id),
  exportMetadata: (id) => ipcRenderer.invoke('assets:export', id),
  waveform: (id, requestId) => ipcRenderer.invoke('assets:waveform', id, requestId),
  cancelWaveform: (requestId) => ipcRenderer.invoke('assets:cancel-waveform', requestId),
  onChanged: (callback) => subscribe('workspace:changed', callback),
  onImportRequested: (callback) => subscribe('assets:request-import', callback),
};
contextBridge.exposeInMainWorld('engineer', bridge);
