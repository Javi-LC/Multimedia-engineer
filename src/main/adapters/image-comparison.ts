import { spawn } from 'node:child_process';
import { createHash, randomUUID } from 'node:crypto';
import { createReadStream } from 'node:fs';
import { stat } from 'node:fs/promises';
import { setImmediate } from 'node:timers/promises';
import type { Asset, Json } from '../../shared/contracts';
import type { ComparisonMetrics, ComparisonResult, ComparisonSource } from '../../shared/comparison';

export const MAX_COMPARISON_PIXELS = 16_777_216;
export const MAX_COMPARISON_FILE_BYTES = 512 * 1024 * 1024;
const PREVIEW_EDGE = 768;

/** Privileged-only samples; never sent in full through IPC or written to the report. */
export interface NativeComparisonPixels {
  width: number;
  height: number;
  referenceRgb: Buffer;
  candidateRgb: Buffer;
}

function checkAbort(signal?: AbortSignal) {
  if (signal?.aborted) throw new Error('Análisis cancelado');
}

function imageStream(asset: Asset) {
  if (asset.status !== 'ready' || asset.kind !== 'image')
    throw new Error('Selecciona dos imágenes inspeccionadas para comparar.');
  const stream = asset.probe?.streams.find((item) => item.codec_type === 'video');
  const width = Number(stream?.width),
    height = Number(stream?.height);
  if (!stream || !Number.isSafeInteger(width) || !Number.isSafeInteger(height) || width < 1 || height < 1)
    throw new Error('La imagen no tiene dimensiones válidas. Vuelve a inspeccionarla.');
  if (!Number.isSafeInteger(width * height) || width * height > MAX_COMPARISON_PIXELS)
    throw new Error('La comparación admite como máximo 16 777 216 píxeles por imagen.');
  return { stream, width, height };
}

async function verifyInput(asset: Asset, signal?: AbortSignal) {
  checkAbort(signal);
  const file = await stat(asset.path);
  if (!file.isFile() || file.size !== asset.bytes || file.mtime.toISOString() !== asset.modified)
    throw new Error('El archivo ha cambiado. Vuelve a inspeccionarlo antes de comparar.');
  if (file.size < 1 || file.size > MAX_COMPARISON_FILE_BYTES)
    throw new Error('La comparación admite archivos de hasta 512 MiB y no admite archivos vacíos.');
  checkAbort(signal);
}

async function sourceHash(asset: Asset, signal?: AbortSignal) {
  const hash = createHash('sha256');
  const stream = createReadStream(asset.path, { signal });
  let bytes = 0;
  try {
    for await (const chunk of stream) {
      checkAbort(signal);
      bytes += (chunk as Buffer).length;
      if (bytes > MAX_COMPARISON_FILE_BYTES || bytes > asset.bytes)
        throw new Error('El archivo ha cambiado durante la comparación. Vuelve a inspeccionarlo.');
      hash.update(chunk as Buffer);
    }
    if (bytes !== asset.bytes)
      throw new Error('El archivo ha cambiado durante la comparación. Vuelve a inspeccionarlo.');
    return hash.digest('hex');
  } catch (error) {
    checkAbort(signal);
    throw error;
  } finally {
    stream.destroy();
  }
}

export function rgbDecodeArguments(asset: Asset): string[] {
  return [
    '-hide_banner',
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
    '-an',
    '-sn',
    '-dn',
    '-vf',
    'format=pix_fmts=rgb24',
    '-pix_fmt',
    'rgb24',
    '-c:v',
    'rawvideo',
    '-threads',
    '1',
    '-f',
    'rawvideo',
    'pipe:1',
  ];
}

/** Binary pipe: fixed native-frame allocation, no UTF-8 decoding or growing stdout strings. */
function decodeRgb(
  executable: string,
  args: string[],
  expectedBytes: number,
  signal?: AbortSignal,
): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    if (signal?.aborted) return reject(new Error('Análisis cancelado'));
    const child = spawn(executable, args, {
      shell: false,
      windowsHide: true,
      stdio: ['ignore', 'pipe', 'pipe'],
    });
    const output = Buffer.allocUnsafe(expectedBytes);
    let received = 0,
      stderr = '',
      failure: Error | undefined;
    const stop = (error: Error) => {
      failure ??= error;
      child.kill();
    };
    const abort = () => stop(new Error('Análisis cancelado'));
    signal?.addEventListener('abort', abort, { once: true });
    const timeout = setTimeout(
      () => stop(new Error('Tiempo máximo de decodificación agotado (60 s)')),
      60_000,
    );
    const cleanup = () => {
      clearTimeout(timeout);
      signal?.removeEventListener('abort', abort);
    };
    child.stdout.on('data', (chunk: Buffer) => {
      if (failure) return;
      if (received + chunk.length > expectedBytes)
        return stop(new Error('El fotograma decodificado supera las dimensiones inspeccionadas.'));
      chunk.copy(output, received);
      received += chunk.length;
    });
    child.stderr.setEncoding('utf8');
    child.stderr.on('data', (chunk: string) => {
      stderr = (stderr + chunk).slice(-64_000);
    });
    child.once('error', (error) => {
      cleanup();
      reject(error);
    });
    child.once('close', (code) => {
      cleanup();
      if (failure) reject(failure);
      else if (code !== 0) reject(new Error(stderr.trim() || `FFmpeg terminó con código ${code}`));
      else if (received !== expectedBytes)
        reject(new Error('El fotograma decodificado no coincide con las dimensiones inspeccionadas.'));
      else resolve(output);
    });
  });
}

/** All RGB code values are included. null is JSON-safe positive infinity when MSE is zero. */
export async function measureRgb(
  reference: Uint8Array,
  candidate: Uint8Array,
  signal?: AbortSignal,
): Promise<ComparisonMetrics> {
  if (!reference.length || reference.length !== candidate.length || reference.length % 3)
    throw new Error('Se necesitan dos buffers RGB completos de igual tamaño.');
  const squares = [0, 0, 0],
    absolute = [0, 0, 0],
    maxima = [0, 0, 0];
  let changedPixels = 0;
  for (let start = 0; start < reference.length; start += 3 * 262_144) {
    checkAbort(signal);
    const end = Math.min(reference.length, start + 3 * 262_144);
    for (let pixel = start; pixel < end; pixel += 3) {
      let changed = false;
      for (let channel = 0; channel < 3; channel++) {
        const difference = Math.abs(reference[pixel + channel] - candidate[pixel + channel]);
        absolute[channel] += difference;
        squares[channel] += difference * difference;
        maxima[channel] = Math.max(maxima[channel], difference);
        changed ||= difference !== 0;
      }
      if (changed) changedPixels++;
    }
    // Keep dialogs, cancellation and IPC responsive for large native images.
    await setImmediate();
  }
  checkAbort(signal);
  const totalPixels = reference.length / 3;
  const psnr = (mse: number) => (mse === 0 ? null : 10 * Math.log10(255 ** 2 / mse));
  const mse = squares.reduce((sum, value) => sum + value, 0) / reference.length;
  return {
    mse,
    mae: absolute.reduce((sum, value) => sum + value, 0) / reference.length,
    psnrDb: psnr(mse),
    maxAbsoluteError: Math.max(...maxima),
    changedPixels,
    totalPixels,
    channels: (['R', 'G', 'B'] as const).map((channel, i) => ({
      channel,
      mse: squares[i] / totalPixels,
      mae: absolute[i] / totalPixels,
      psnrDb: psnr(squares[i] / totalPixels),
      maxAbsoluteError: maxima[i],
    })),
  };
}

export function sampleRgb(
  rgb: Uint8Array,
  width: number,
  height: number,
  previewWidth: number,
  previewHeight: number,
) {
  const result = Buffer.alloc(previewWidth * previewHeight * 3);
  for (let y = 0; y < previewHeight; y++) {
    const sourceY = Math.min(height - 1, Math.floor(((y + 0.5) * height) / previewHeight));
    for (let x = 0; x < previewWidth; x++) {
      const sourceX = Math.min(width - 1, Math.floor(((x + 0.5) * width) / previewWidth));
      const source = (sourceY * width + sourceX) * 3;
      const target = (y * previewWidth + x) * 3;
      result[target] = rgb[source];
      result[target + 1] = rgb[source + 1];
      result[target + 2] = rgb[source + 2];
    }
  }
  return result.toString('base64');
}

const observed = (value: Json | undefined) =>
  typeof value === 'string' && value.length ? value : 'desconocido';

function sourceInfo(asset: Asset, sha256: string): ComparisonSource {
  const { stream, width, height } = imageStream(asset);
  return {
    assetId: asset.id,
    name: asset.name,
    bytes: asset.bytes,
    modified: asset.modified,
    sha256,
    width,
    height,
    codec: observed(stream.codec_name),
    pixelFormat: observed(stream.pix_fmt),
    colorSpace: observed(stream.color_space),
    colorRange: observed(stream.color_range),
    colorTransfer: observed(stream.color_transfer),
    colorPrimaries: observed(stream.color_primaries),
  };
}

export async function compareImagePixels(
  reference: Asset,
  candidate: Asset,
  engine: { path: string; version: string },
  signal?: AbortSignal,
  capture?: (pixels: NativeComparisonPixels) => void,
): Promise<ComparisonResult> {
  const left = imageStream(reference),
    right = imageStream(candidate);
  if (left.width !== right.width || left.height !== right.height)
    throw new Error(
      'Las imágenes deben tener las mismas dimensiones nativas; no se redimensionan para medir.',
    );
  await verifyInput(reference, signal);
  await verifyInput(candidate, signal);
  const referenceHash = await sourceHash(reference, signal);
  const candidateHash = await sourceHash(candidate, signal);
  const commands = [rgbDecodeArguments(reference), rgbDecodeArguments(candidate)];
  const expectedBytes = left.width * left.height * 3;
  const referenceRgb = await decodeRgb(engine.path, commands[0], expectedBytes, signal);
  const candidateRgb = await decodeRgb(engine.path, commands[1], expectedBytes, signal);
  const metrics = await measureRgb(referenceRgb, candidateRgb, signal);
  await verifyInput(reference, signal);
  await verifyInput(candidate, signal);
  const source = sourceInfo(reference, referenceHash),
    result = sourceInfo(candidate, candidateHash);
  const warnings = [
    'Se compara solo el primer fotograma del primer flujo de imagen; las animaciones no se evalúan completas.',
    'Ambas imágenes se convierten a RGB de 8 bits (0–255) con FFmpeg. Se excluye alfa, no se aplica gestión ICC ni linealización de luz. La orientación de metadatos está desactivada.',
    'La igualdad RGB8 no demuestra compresión sin pérdidas del archivo original, de otros canales o de mayor profundidad de bits.',
    'Estas métricas de error de señal no equivalen a calidad perceptual ni prueban que B proceda de A.',
    'Tamaños y razón A/B incluyen el archivo completo, contenedor y metadatos; los bits/píxel no son una tasa del codificador.',
  ];
  for (const [asset, info, details] of [
    [reference, source, left],
    [candidate, result, right],
  ] as const) {
    if (/\.dng$/i.test(asset.path) || info.pixelFormat.startsWith('bayer'))
      warnings.push(
        `${asset.name}: RAW revelado por FFmpeg a RGB8; no se comparan muestras del sensor ni se aplica un revelado fotográfico calibrado. El tamaño corresponde al DNG original, no a una codificación RGB equivalente.`,
      );
    if (
      Number(details.stream.bits_per_raw_sample) > 8 ||
      /(?:9|10|12|14|16|48|64|f32|f64)(?:le|be)?$/.test(info.pixelFormat)
    )
      warnings.push(`${asset.name}: la normalización RGB8 puede descartar profundidad y rango dinámico.`);
    if (['smpte2084', 'arib-std-b67'].includes(info.colorTransfer))
      warnings.push(
        `${asset.name}: señal HDR; no se aplica tone mapping. Esta comparación RGB8 no evalúa fidelidad HDR.`,
      );
    if (
      details.stream.sample_aspect_ratio &&
      !['1:1', '0:1', 'N/A'].includes(String(details.stream.sample_aspect_ratio))
    )
      warnings.push(`${asset.name}: la relación de aspecto de píxel no se corrige; se usa la matriz nativa.`);
  }
  if (
    (['colorSpace', 'colorRange', 'colorTransfer', 'colorPrimaries'] as const).some(
      (key) => source[key] !== result[key],
    )
  )
    warnings.push(
      'Los metadatos de color de A y B difieren o son desconocidos. El error incluye las conversiones a RGB8.',
    );
  const scale = Math.min(1, PREVIEW_EDGE / Math.max(left.width, left.height));
  const previewWidth = Math.max(1, Math.round(left.width * scale));
  const previewHeight = Math.max(1, Math.round(left.height * scale));
  if (scale < 1)
    warnings.push(
      'La vista visual se submuestrea por vecino más próximo a un máximo de 768 píxeles por lado; puede omitir detalles. Las métricas usan todos los píxeles nativos.',
    );
  capture?.({ width: left.width, height: left.height, referenceRgb, candidateRgb });
  return {
    schemaVersion: 1,
    id: randomUUID(),
    createdAt: new Date().toISOString(),
    engine,
    reference: source,
    candidate: result,
    metrics,
    storage: {
      ratio: reference.bytes / candidate.bytes,
      reductionPercent: 100 * (1 - candidate.bytes / reference.bytes),
      candidateBitsPerPixel: (8 * candidate.bytes) / metrics.totalPixels,
    },
    method: {
      domain: 'rgb24',
      peak: 255,
      frame: 0,
      description:
        'MSE = Σ(A−B)²/(3WH); MAE = Σ|A−B|/(3WH); PSNR = 10·log10(255²/MSE), +∞ cuando MSE=0 (null en JSON). Promedio uniforme sobre R, G y B a resolución nativa, sin alineación ni redimensionado.',
      warnings,
      commands,
    },
    preview: {
      width: previewWidth,
      height: previewHeight,
      referenceRgb: sampleRgb(referenceRgb, left.width, left.height, previewWidth, previewHeight),
      candidateRgb: sampleRgb(candidateRgb, left.width, left.height, previewWidth, previewHeight),
    },
  };
}
