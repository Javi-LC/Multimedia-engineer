import { mkdtemp, readFile, rm, stat } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import type { Asset } from '../../shared/contracts';
import { runProcess } from '../execution/process';
import { MAX_COMPARISON_PIXELS, MAX_COMPARISON_FILE_BYTES } from './image-comparison';

/** Display derivative only. Comparisons always decode the original at native resolution. */
export async function rawPreview(asset: Asset, ffmpeg: string): Promise<Buffer> {
  const file = await stat(asset.path);
  const stream = asset.probe?.streams.find((item) => item.codec_type === 'video');
  const pixels = Number(stream?.width) * Number(stream?.height);
  if (
    asset.status !== 'ready' ||
    !Number.isSafeInteger(pixels) ||
    pixels < 1 ||
    pixels > MAX_COMPARISON_PIXELS ||
    file.size > MAX_COMPARISON_FILE_BYTES
  )
    throw new Error('DNG fuera de los límites del laboratorio.');
  if (file.size !== asset.bytes || file.mtime.toISOString() !== asset.modified)
    throw new Error('El archivo ha cambiado; vuelve a inspeccionarlo.');
  const directory = await mkdtemp(path.join(os.tmpdir(), 'me-raw-preview-'));
  try {
    const output = path.join(directory, 'preview.png');
    await runProcess(
      ffmpeg,
      [
        '-v',
        'error',
        '-nostdin',
        '-threads',
        '1',
        '-filter_threads',
        '1',
        '-protocol_whitelist',
        'file,pipe',
        '-noautorotate',
        '-max_pixels',
        String(MAX_COMPARISON_PIXELS),
        '-i',
        asset.path,
        '-map',
        '0:v:0',
        '-frames:v',
        '1',
        '-vf',
        "scale=w='min(1600,iw)':h='min(1600,ih)':force_original_aspect_ratio=decrease,format=rgb24",
        '-c:v',
        'png',
        '-update',
        '1',
        '-n',
        output,
      ],
      { timeoutMs: 60_000, maxBytes: 64_000 },
    );
    if ((await stat(output)).size > 8 * 1024 * 1024) throw new Error('Vista previa demasiado grande.');
    return await readFile(output);
  } finally {
    await rm(directory, { recursive: true, force: true });
  }
}
