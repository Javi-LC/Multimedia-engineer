import type { ComparisonMetrics } from './comparison';

export const jpegExamples = ['edge', 'gradient', 'texture'] as const;
export type JpegExample = (typeof jpegExamples)[number];
export const jpegExampleNames: Record<JpegExample, string> = {
  edge: 'Borde entre bloques',
  gradient: 'Degradado',
  texture: 'Textura fina',
};
export interface JpegOptions {
  scale: number;
  quantize: boolean;
}
export const BLOCK_SIZE = 8;
export const JPEG_WIDTH = 128;
export const JPEG_HEIGHT = 64;
export const JPEG_MAX_PIXELS = 16_384;
const N = BLOCK_SIZE;
const clampByte = (value: number) => Math.max(0, Math.min(255, Math.round(value)));

// Orthonormal DCT-II matrix: frequency first, spatial coordinate second.
const TRANSFORM = Array.from({ length: N }, (_, frequency) =>
  Float64Array.from(
    { length: N },
    (_, position) =>
      (frequency === 0 ? 1 / Math.sqrt(N) : Math.sqrt(2 / N)) *
      Math.cos(((2 * position + 1) * frequency * Math.PI) / (2 * N)),
  ),
);

function validateValues(input: ArrayLike<number>) {
  if (!input || input.length !== N * N) throw new Error('Se necesita una matriz de 8 × 8 valores.');
  for (let index = 0; index < N * N; index++)
    if (!Number.isFinite(input[index])) throw new Error('La matriz debe contener valores finitos.');
}
function finiteTransform(output: Float64Array) {
  if (!output.every(Number.isFinite)) throw new Error('La transformación supera el rango numérico admitido.');
  return output;
}
function validateFrequency(u: number, v: number) {
  if (!Number.isInteger(u) || !Number.isInteger(v) || u < 0 || v < 0 || u >= N || v >= N)
    throw new Error('Las frecuencias u y v deben ser enteros entre 0 y 7.');
}
function validateScale(scale: number) {
  if (!Number.isFinite(scale) || scale < 0.25 || scale > 4 || !Number.isInteger(scale * 4))
    throw new Error('El factor debe estar entre 0,25 y 4, en pasos de 0,25.');
}

/** Forward orthonormal DCT-II. Input is spatial y,x; output is frequency v,u, both row-major.
 * The lesson centres RGB8 code values by subtracting 128 before this transform.
 */
export function dct8x8(input: ArrayLike<number>): Float64Array {
  validateValues(input);
  const intermediate = new Float64Array(N * N);
  const output = new Float64Array(N * N);
  for (let y = 0; y < N; y++)
    for (let u = 0; u < N; u++)
      for (let x = 0; x < N; x++) intermediate[y * N + u] += input[y * N + x] * TRANSFORM[u][x];
  for (let v = 0; v < N; v++)
    for (let u = 0; u < N; u++)
      for (let y = 0; y < N; y++) output[v * N + u] += TRANSFORM[v][y] * intermediate[y * N + u];
  return finiteTransform(output);
}

/** Inverse orthonormal transform. Returns centred spatial y,x values, without clipping or rounding. */
export function idct8x8(coefficients: ArrayLike<number>): Float64Array {
  validateValues(coefficients);
  const intermediate = new Float64Array(N * N);
  const output = new Float64Array(N * N);
  for (let v = 0; v < N; v++)
    for (let x = 0; x < N; x++)
      for (let u = 0; u < N; u++) intermediate[v * N + x] += coefficients[v * N + u] * TRANSFORM[u][x];
  for (let y = 0; y < N; y++)
    for (let x = 0; x < N; x++)
      for (let v = 0; v < N; v++) output[y * N + x] += TRANSFORM[v][y] * intermediate[v * N + x];
  return finiteTransform(output);
}

/** Unit-energy spatial pattern for coefficient (u horizontal frequency, v vertical frequency). */
export function dctBasis(u: number, v: number): Float64Array {
  validateFrequency(u, v);
  return Float64Array.from(
    { length: N * N },
    (_, index) => TRANSFORM[v][Math.floor(index / N)] * TRANSFORM[u][index % N],
  );
}

/** This deliberately simple teaching table is NOT Annex K or an encoder quality preset. */
export function quantizationTable(scale: number): Uint8Array {
  validateScale(scale);
  return Uint8Array.from({ length: N * N }, (_, index) =>
    Math.max(1, Math.min(255, Math.round(scale * (8 + 4 * ((index % N) + Math.floor(index / N)))))),
  );
}

/** Nearest integer with exact half ties away from zero, explicitly chosen for this lesson. */
export function quantizeCoefficient(value: number, step: number): number {
  if (!Number.isFinite(value) || !Number.isInteger(step) || step < 1 || step > 255)
    throw new Error('El coeficiente debe ser finito y el paso un entero entre 1 y 255.');
  const rounded = Math.sign(value) * Math.floor(Math.abs(value) / step + 0.5);
  if (!Number.isSafeInteger(rounded))
    throw new Error('El coeficiente cuantizado supera el rango entero seguro.');
  return rounded === 0 ? 0 : rounded;
}

/** Standard diagonal zigzag order expressed as row-major frequency indices v*8+u. */
export const ZIGZAG: readonly number[] = Object.freeze(
  Array.from({ length: N * 2 - 1 }, (_, diagonal) => {
    const indices: number[] = [];
    for (let v = Math.min(diagonal, N - 1); v >= Math.max(0, diagonal - N + 1); v--)
      indices.push(v * N + diagonal - v);
    return diagonal % 2 === 0 ? indices : indices.reverse();
  }).flat(),
);

export interface JpegBlock {
  /** Pixel origin within the complete image. */
  x: number;
  y: number;
  index: number;
  samples: Uint8Array;
  centered: Float64Array;
  coefficients: Float64Array;
  quantized: Int16Array | null;
  dequantized: Float64Array;
  /** Uncentred inverse values including +128, before RGB8 rounding/clipping. */
  reconstructedFloat: Float64Array;
  reconstructed: Uint8Array;
  metrics: ComparisonMetrics;
  nonzeroQuantized: number | null;
}
export interface JpegLessonModel {
  width: number;
  height: number;
  scale: number;
  quantize: boolean;
  originalRgb: Uint8Array;
  reconstructedRgb: Uint8Array;
  table: Uint8Array;
  blocks: JpegBlock[];
  metrics: ComparisonMetrics;
  nonzeroQuantized: number | null;
}

function measureGray(reference: Uint8Array, candidate: Uint8Array): ComparisonMetrics {
  let squares = 0,
    absolute = 0,
    maximum = 0,
    changed = 0;
  for (let index = 0; index < reference.length; index++) {
    const error = Math.abs(reference[index] - candidate[index]);
    squares += error * error;
    absolute += error;
    maximum = Math.max(maximum, error);
    if (error !== 0) changed++;
  }
  const mse = squares / reference.length,
    mae = absolute / reference.length;
  const psnrDb = mse === 0 ? null : 10 * Math.log10(255 ** 2 / mse);
  return {
    mse,
    mae,
    psnrDb,
    maxAbsoluteError: maximum,
    changedPixels: changed,
    totalPixels: reference.length,
    channels: (['R', 'G', 'B'] as const).map((channel) => ({
      channel,
      mse,
      mae,
      psnrDb,
      maxAbsoluteError: maximum,
    })),
  };
}
function rgbFromGray(pixels: Uint8Array): Uint8Array {
  const rgb = new Uint8Array(pixels.length * 3);
  for (let index = 0; index < pixels.length; index++) rgb.fill(pixels[index], index * 3, index * 3 + 3);
  return rgb;
}

/** Bounded educational grayscale pipeline: no color conversion, subsampling, file encoder or entropy coding. */
export function processJpegImage(
  pixels: Uint8Array,
  width: number,
  height: number,
  options: JpegOptions,
): JpegLessonModel {
  if (
    !Number.isSafeInteger(width) ||
    !Number.isSafeInteger(height) ||
    width < N ||
    height < N ||
    width % N !== 0 ||
    height % N !== 0 ||
    !Number.isSafeInteger(width * height) ||
    width * height > JPEG_MAX_PIXELS
  )
    throw new Error('La imagen requiere dimensiones múltiplos de 8 y como máximo 16 384 píxeles.');
  if (!(pixels instanceof Uint8Array) || pixels.length !== width * height)
    throw new Error('Se necesita un buffer completo de muestras grises RGB8.');
  if (!options || typeof options.quantize !== 'boolean') throw new Error('Indica si se aplica cuantización.');
  validateScale(options.scale);
  const source = Uint8Array.from(pixels);
  const reconstructed = new Uint8Array(source.length);
  const table = quantizationTable(options.scale);
  const blocks: JpegBlock[] = [];
  let nonzeroTotal = 0;
  for (let by = 0; by < height; by += N)
    for (let bx = 0; bx < width; bx += N) {
      const samples = new Uint8Array(N * N);
      for (let y = 0; y < N; y++)
        samples.set(source.subarray((by + y) * width + bx, (by + y) * width + bx + N), y * N);
      const centered = Float64Array.from(samples, (value) => value - 128);
      const coefficients = dct8x8(centered);
      const quantized = options.quantize
        ? Int16Array.from(coefficients, (value, index) => quantizeCoefficient(value, table[index]))
        : null;
      const dequantized = quantized
        ? Float64Array.from(quantized, (value, index) => value * table[index])
        : Float64Array.from(coefficients);
      const reconstructedFloat = Float64Array.from(idct8x8(dequantized), (value) => value + 128);
      const rebuilt = Uint8Array.from(reconstructedFloat, clampByte);
      const nonzero = quantized ? quantized.reduce((count, value) => count + Number(value !== 0), 0) : null;
      if (nonzero !== null) nonzeroTotal += nonzero;
      for (let y = 0; y < N; y++)
        reconstructed.set(rebuilt.subarray(y * N, y * N + N), (by + y) * width + bx);
      blocks.push({
        x: bx,
        y: by,
        index: blocks.length,
        samples,
        centered,
        coefficients,
        quantized,
        dequantized,
        reconstructedFloat,
        reconstructed: rebuilt,
        metrics: measureGray(samples, rebuilt),
        nonzeroQuantized: nonzero,
      });
    }
  return {
    width,
    height,
    scale: options.scale,
    quantize: options.quantize,
    originalRgb: rgbFromGray(source),
    reconstructedRgb: rgbFromGray(reconstructed),
    table,
    blocks,
    metrics: measureGray(source, reconstructed),
    nonzeroQuantized: options.quantize ? nonzeroTotal : null,
  };
}

export function inspectJpegBlock(model: JpegLessonModel, blockX: number, blockY: number): JpegBlock {
  if (
    !Number.isInteger(blockX) ||
    !Number.isInteger(blockY) ||
    blockX < 0 ||
    blockY < 0 ||
    blockX >= model.width / N ||
    blockY >= model.height / N
  )
    throw new Error('Selecciona índices de bloque dentro de la imagen.');
  return model.blocks[blockY * (model.width / N) + blockX];
}

export function generateJpegExample(example: JpegExample): {
  width: number;
  height: number;
  pixels: Uint8Array;
} {
  if (!jpegExamples.includes(example)) throw new Error('Ejemplo JPEG didáctico no admitido.');
  const width = JPEG_WIDTH,
    height = JPEG_HEIGHT;
  const pixels = new Uint8Array(width * height);
  for (let y = 0; y < height; y++)
    for (let x = 0; x < width; x++) {
      let value: number;
      if (example === 'gradient') value = Math.round(20 + (215 * x) / (width - 1));
      else if (example === 'edge') {
        value = x < 61 ? 35 : 220;
        if (y >= 43 && y <= 45 && x >= 13 && x <= 112) value = 120;
        if (x === 24 + Math.floor(y / 2) && y >= 10 && y < 37) value = 245;
      } else value = 45 + ((x * 17 + y * 29 + ((x * y) % 31)) % 17) * 10 + ((x + y) % 2) * 18;
      pixels[y * width + x] = value;
    }
  return { width, height, pixels };
}
export function createJpegModel(example: JpegExample, options: JpegOptions): JpegLessonModel {
  const { width, height, pixels } = generateJpegExample(example);
  return processJpegImage(pixels, width, height, options);
}
