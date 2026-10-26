import { access, readdir } from 'node:fs/promises';
import path from 'node:path';
import { runProcess } from '../execution/process';
import type { Capability, Registry, ToolInfo } from '../../shared/contracts';

export function parseCapabilities(
  output: string,
  kind: 'encoders' | 'decoders' | 'formats' | 'filters',
): Capability[] {
  const result: Capability[] = [];
  for (const line of output.split(/\r?\n/)) {
    const match =
      kind === 'formats'
        ? /^\s*([D ][E ])\s+(\S+)\s+(.+)$/.exec(line)
        : kind === 'filters'
          ? /^\s*([TSC.]{2,3})\s+(\w+)\s+(.+)$/.exec(line)
          : /^\s*([VAS][A-Z.]{5})\s+(\w+)\s+(.+)$/.exec(line);
    if (!match || match[2] === '=') continue;
    const [, flags, id, label] = match;
    for (const alias of id.split(','))
      result.push({
        id: alias,
        label: label.trim(),
        flags,
        kind:
          flags[0] === 'V' ? 'video' : flags[0] === 'A' ? 'audio' : flags[0] === 'S' ? 'subtitle' : 'other',
      });
  }
  return result;
}

export async function localToolDirectories(root: string): Promise<string[]> {
  const base = path.join(root, 'tools', 'ffmpeg');
  const dirs = [path.join(root, 'tools', 'bin')];
  try {
    for (const entry of await readdir(base, { withFileTypes: true }))
      if (entry.isDirectory()) dirs.push(path.join(base, entry.name, 'bin'));
  } catch {
    /* Optional project tools. */
  }
  return dirs;
}
async function locate(id: ToolInfo['id'], dirs: string[]): Promise<ToolInfo> {
  const exe = id + (process.platform === 'win32' ? '.exe' : '');
  const override = process.env[id === 'ffmpeg' ? 'ME_FFMPEG_PATH' : 'ME_FFPROBE_PATH'];
  const candidates = [
    ...(override ? [override] : []),
    ...dirs.map((dir) => path.join(dir, exe)),
    ...(process.env.PATH ?? '')
      .split(path.delimiter)
      .filter(Boolean)
      .map((dir) => path.join(dir.replace(/^"|"$/g, ''), exe)),
  ];
  let error = 'No encontrado: configura la carpeta de motores o el PATH.';
  for (const candidate of [...new Set(candidates)]) {
    try {
      await access(candidate);
      const { stdout } = await runProcess(candidate, ['-version'], { timeoutMs: 20000 });
      if (!stdout.startsWith(`${id} version`))
        throw new Error('El ejecutable no identifica el motor esperado');
      return { id, available: true, path: path.resolve(candidate), version: stdout.split(/\r?\n/)[0] };
    } catch (cause) {
      if (candidate === override || dirs.some((dir) => candidate.startsWith(dir))) error = String(cause);
    }
  }
  return { id, available: false, error };
}
export async function discoverTools(dirs: string[] = []): Promise<Registry> {
  const tools = await Promise.all([locate('ffmpeg', dirs), locate('ffprobe', dirs)]);
  const registry: Registry = {
    tools,
    encoders: [],
    decoders: [],
    formats: [],
    filters: [],
    diagnostics: [],
    scannedAt: new Date().toISOString(),
  };
  const ffmpeg = tools.find((tool) => tool.id === 'ffmpeg' && tool.available);
  if (ffmpeg?.path)
    for (const kind of ['encoders', 'decoders', 'formats', 'filters'] as const) {
      try {
        const { stdout } = await runProcess(ffmpeg.path, ['-hide_banner', `-${kind}`]);
        registry[kind] = parseCapabilities(stdout, kind);
        if (!registry[kind].length)
          registry.diagnostics.push(
            `No se pudo interpretar el catálogo ${kind}; no se habilitan capacidades por suposición.`,
          );
      } catch (error) {
        registry.diagnostics.push(`${kind}: ${String(error)}`);
      }
    }
  return registry;
}
