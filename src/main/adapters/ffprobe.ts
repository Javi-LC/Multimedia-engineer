import { stat } from 'node:fs/promises';
import path from 'node:path';
import { randomUUID } from 'node:crypto';
import { z } from 'zod';
import type { Asset, Json } from '../../shared/contracts';
import { runProcess } from '../execution/process';
const probeSchema = z.object({
  streams: z.array(z.record(z.string(), z.json())).default([]),
  format: z.record(z.string(), z.json()).default({}),
  chapters: z.array(z.json()).default([]),
});
export async function inspectFile(
  filePath: string,
  ffprobe?: string,
  id: string = randomUUID(),
): Promise<Asset> {
  const file = await stat(filePath);
  if (!file.isFile()) throw new Error('Solo se admiten archivos locales');
  const asset: Asset = {
    id,
    path: filePath,
    name: path.basename(filePath),
    bytes: file.size,
    modified: file.mtime.toISOString(),
    kind: 'unknown',
    status: 'uninspected',
  };
  if (!ffprobe)
    return { ...asset, error: 'FFprobe no está disponible. Configura los motores y vuelve a inspeccionar.' };
  try {
    const { stdout } = await runProcess(ffprobe, [
      '-v',
      'error',
      '-protocol_whitelist',
      'file,pipe',
      '-show_format',
      '-show_streams',
      '-show_chapters',
      '-of',
      'json',
      '-i',
      filePath,
    ]);
    const parsed = probeSchema.parse(JSON.parse(stdout));
    const probe = parsed as {
      streams: Record<string, Json>[];
      format: Record<string, Json>;
      chapters: Json[];
    };
    const video = probe.streams.find(
      (stream) =>
        stream.codec_type === 'video' &&
        !(stream.disposition as Record<string, Json> | undefined)?.attached_pic,
    );
    const audio = probe.streams.some((stream) => stream.codec_type === 'audio');
    const imageFormat = /(?:^|,)(?:image2|.*_pipe|gif|ico)(?:,|$)/.test(String(probe.format.format_name));
    const kind = video ? (imageFormat && !audio ? 'image' : 'video') : audio ? 'audio' : 'unknown';
    const duration = Number(probe.format.duration);
    return {
      ...asset,
      status: 'ready',
      kind,
      probe,
      duration: Number.isFinite(duration) && duration > 0 ? duration : undefined,
      previewUrl: kind !== 'unknown' ? `media://asset/${id}` : undefined,
    };
  } catch (error) {
    return { ...asset, status: 'error', error: error instanceof Error ? error.message : String(error) };
  }
}
