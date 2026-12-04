import { z } from 'zod';
import type {
  Asset,
  OperationRequest,
  OperationSchema,
  OptionSchema,
  Registry,
} from '../../shared/contracts';
const integer = (
  id: string,
  label: string,
  description: string,
  value: number,
  min: number,
  max: number,
): OptionSchema => ({
  id,
  label,
  description,
  type: 'integer',
  origin: 'FFmpeg · curated adapter',
  default: value,
  min,
  max,
  category: 'Codificación',
  complexity: 'basic',
  state: 'available',
});
const sampleRate: OptionSchema = {
  id: 'sampleRate',
  label: 'Muestreo',
  description: 'Conservar evita remuestreo explícito. Cambiar la frecuencia modifica la señal.',
  type: 'enum',
  origin: 'FFmpeg -ar',
  default: 'source',
  choices: [
    { value: 'source', label: 'Conservar original' },
    { value: '44100', label: '44 100 Hz' },
    { value: '48000', label: '48 000 Hz' },
  ],
  category: 'Señal',
  complexity: 'basic',
  state: 'available',
};
const metadata: OptionSchema = {
  id: 'stripMetadata',
  label: 'Omitir metadatos globales',
  description: 'Aplica -map_metadata -1; el contenedor puede generar sus propios campos técnicos.',
  type: 'boolean',
  origin: 'FFmpeg -map_metadata',
  default: false,
  category: 'Contenedor',
  complexity: 'basic',
  state: 'available',
};
export const declaredOperations: OperationSchema[] = [
  {
    id: 'audio-flac',
    label: 'FLAC · compresión sin pérdidas',
    kind: 'audio',
    encoder: 'flac',
    muxer: 'flac',
    extension: 'flac',
    description:
      'Primer flujo de audio. Sin pérdidas si la entrada es PCM entero compatible y se conserva el muestreo. Verifica el formato de muestra de salida.',
    options: [
      integer(
        'compression',
        'Compresión',
        'Más compresión requiere más cómputo; no es una escala de calidad.',
        5,
        0,
        12,
      ),
      sampleRate,
      metadata,
    ],
  },
  {
    id: 'audio-wav',
    label: 'WAV · PCM de 16 bits',
    kind: 'audio',
    encoder: 'pcm_s16le',
    muxer: 'wav',
    extension: 'wav',
    description:
      'Decodifica el primer flujo de audio a PCM de 16 bits. Reduce precisión si la fuente tiene más bits.',
    options: [sampleRate, metadata],
  },
  {
    id: 'image-png',
    label: 'PNG · compresión sin pérdidas',
    kind: 'image',
    encoder: 'png',
    muxer: 'image2',
    extension: 'png',
    description:
      'Primer fotograma a RGB/RGBA de 8 bits. La compresión PNG es reversible; la conversión de color o profundidad puede no serlo.',
    options: [
      integer(
        'compression',
        'Compresión',
        'Esfuerzo de compresión PNG, de 0 a 9. No cambia la calidad de los píxeles codificados.',
        6,
        0,
        9,
      ),
      metadata,
    ],
  },
  {
    id: 'image-jpeg',
    label: 'JPEG · compresión con pérdidas',
    kind: 'image',
    encoder: 'mjpeg',
    muxer: 'image2',
    extension: 'jpg',
    description:
      'Primer fotograma a JPEG, YCbCr 4:2:0 de 8 bits. No conserva transparencia; el contenido transparente puede cambiar.',
    options: [
      integer(
        'quality',
        'Cuantizador JPEG',
        'Escala FFmpeg q:v: menor valor significa mayor calidad. No equivale al porcentaje de otros programas.',
        3,
        2,
        31,
      ),
      metadata,
    ],
  },
  {
    id: 'image-webp-lossy',
    label: 'WebP · compresión con pérdidas',
    kind: 'image',
    encoder: 'libwebp',
    muxer: 'webp',
    extension: 'webp',
    description:
      'Primer fotograma a WebP, YCbCr 4:2:0 de 8 bits, sin transparencia. Su escala de calidad no equivale al cuantizador JPEG. Compara los resultados medidos.',
    options: [
      integer(
        'quality',
        'Calidad WebP',
        'Escala libwebp de 0 a 100: mayor valor prioriza calidad y suele aumentar el tamaño.',
        75,
        0,
        100,
      ),
      integer(
        'compression',
        'Esfuerzo de compresión',
        'Nivel libwebp de 0 a 6: mayor esfuerzo requiere más cómputo.',
        4,
        0,
        6,
      ),
      metadata,
    ],
  },
  {
    id: 'image-webp-lossless',
    label: 'WebP · compresión sin pérdidas',
    kind: 'image',
    encoder: 'libwebp',
    muxer: 'webp',
    extension: 'webp',
    description:
      'Primer fotograma a BGRA de 8 bits y WebP reversible. Convertir color o profundidad puede introducir pérdidas antes de codificar. libwebp puede modificar el RGB oculto de píxeles totalmente transparentes.',
    options: [
      integer(
        'compression',
        'Esfuerzo de compresión',
        'Nivel libwebp de 0 a 6. Cambia el coste de compresión; no es una escala de calidad. Se fija quality=100 como esfuerzo de búsqueda.',
        4,
        0,
        6,
      ),
      metadata,
    ],
  },
  {
    id: 'video-h264',
    label: 'H.264 · MP4 / vídeo sin audio',
    kind: 'video',
    encoder: 'libx264',
    muxer: 'mp4',
    extension: 'mp4',
    description:
      'Primer flujo de vídeo a H.264, YUV 4:2:0 de 8 bits. Este primer adaptador omite audio, subtítulos y otros flujos. Requiere dimensiones pares.',
    options: [
      integer(
        'crf',
        'Calidad CRF',
        'Escala de libx264. Menor valor implica más calidad y normalmente mayor tamaño.',
        23,
        0,
        51,
      ),
      {
        id: 'preset',
        label: 'Esfuerzo',
        description: 'Controla el compromiso entre velocidad y eficiencia de codificación.',
        type: 'enum',
        origin: 'libx264 preset',
        default: 'medium',
        choices: ['ultrafast', 'fast', 'medium', 'slow'].map((value) => ({ value, label: value })),
        category: 'Codificación',
        complexity: 'basic',
        state: 'available',
      },
      metadata,
    ],
  },
];
export function availableOperations(registry: Registry): OperationSchema[] {
  if (!registry.tools.some((tool) => tool.id === 'ffmpeg' && tool.available)) return [];
  return declaredOperations.filter(
    (operation) =>
      registry.encoders.some((item) => item.id === operation.encoder) &&
      registry.formats.some((item) => item.id === operation.muxer && item.flags.includes('E')),
  );
}
export const requestSchema = z
  .object({
    assetId: z.string().uuid(),
    operationId: z.string().max(80),
    values: z.record(z.string(), z.union([z.string().max(1024), z.number().finite(), z.boolean()])),
  })
  .strict();
export function validateOperation(
  raw: unknown,
  asset: Asset,
  operations: OperationSchema[],
): { request: OperationRequest; schema: OperationSchema; values: OperationRequest['values'] } {
  const request = requestSchema.parse(raw);
  const schema = operations.find((item) => item.id === request.operationId);
  if (!schema) throw new Error('Operación no disponible en esta compilación de FFmpeg');
  if (asset.status !== 'ready' || asset.kind !== schema.kind || asset.id !== request.assetId)
    throw new Error('El archivo no es compatible con esta operación');
  if (schema.id === 'video-h264') {
    const stream = asset.probe?.streams.find((item) => item.codec_type === 'video');
    if (!stream || Number(stream.width) % 2 || Number(stream.height) % 2)
      throw new Error('H.264 4:2:0 requiere dimensiones pares; no se redimensiona de forma implícita');
  }
  const values: OperationRequest['values'] = {};
  for (const key of Object.keys(request.values))
    if (!schema.options.some((option) => option.id === key)) throw new Error(`Opción desconocida: ${key}`);
  for (const option of schema.options) {
    const value = request.values[option.id] ?? option.default;
    if (option.state !== 'available') throw new Error(`Opción no disponible: ${option.label}`);
    if (option.type === 'integer' || option.type === 'number') {
      if (
        typeof value !== 'number' ||
        !Number.isFinite(value) ||
        (option.type === 'integer' && !Number.isInteger(value)) ||
        (option.min !== undefined && value < option.min) ||
        (option.max !== undefined && value > option.max)
      )
        throw new Error(`Valor fuera de rango: ${option.label}`);
    } else if (option.type === 'enum') {
      if (!option.choices?.some((choice) => choice.value === value))
        throw new Error(`Valor no permitido: ${option.label}`);
    } else if (option.type === 'boolean') {
      if (typeof value !== 'boolean') throw new Error(`Se esperaba un booleano: ${option.label}`);
    } else throw new Error(`El adaptador no admite todavía el tipo ${option.type}`);
    values[option.id] = value;
  }
  return { request, schema, values };
}
export function buildArguments(
  asset: Asset,
  schema: OperationSchema,
  values: OperationRequest['values'],
  output: string,
): string[] {
  const args = ['-hide_banner', '-nostdin', '-n', '-protocol_whitelist', 'file,pipe', '-i', asset.path];
  if (schema.kind === 'audio') {
    args.push('-map', '0:a:0', '-vn', '-c:a', schema.encoder);
    if (schema.id === 'audio-flac') args.push('-compression_level', String(values.compression));
    if (values.sampleRate !== 'source') args.push('-ar', String(values.sampleRate));
  } else {
    args.push('-map', '0:v:0', '-an', '-c:v', schema.encoder);
    if (schema.id === 'image-png')
      args.push(
        '-frames:v',
        '1',
        '-pix_fmt',
        'rgba',
        '-compression_level',
        String(values.compression),
        '-update',
        '1',
      );
    if (schema.id === 'image-jpeg')
      args.push('-frames:v', '1', '-pix_fmt', 'yuvj420p', '-q:v', String(values.quality), '-update', '1');
    if (schema.id === 'image-webp-lossy' || schema.id === 'image-webp-lossless') {
      const lossless = schema.id === 'image-webp-lossless';
      args.push(
        '-frames:v',
        '1',
        '-pix_fmt',
        lossless ? 'bgra' : 'yuv420p',
        '-lossless',
        lossless ? '1' : '0',
        '-quality',
        lossless ? '100' : String(values.quality),
        '-compression_level',
        String(values.compression),
      );
    }
    if (schema.id === 'video-h264')
      args.push(
        '-pix_fmt',
        'yuv420p',
        '-crf',
        String(values.crf),
        '-preset',
        String(values.preset),
        '-movflags',
        '+faststart',
      );
  }
  if (values.stripMetadata) args.push('-map_metadata', '-1');
  args.push('-progress', 'pipe:1', '-nostats', '-f', schema.muxer, output);
  return args;
}
/** Display only. This string is never passed to a shell. */
export function displayCommand(executable: string, args: string[]) {
  return [executable, ...args]
    .map((value) => (/^[a-zA-Z0-9_./:+-]+$/.test(value) ? value : JSON.stringify(value)))
    .join(' ');
}
