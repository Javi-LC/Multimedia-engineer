import type { ComparisonMetrics } from './comparison';

export const QUANTIZATION_WIDTH = 256;
export const QUANTIZATION_HEIGHT = 48;
export type DitherMode = 'none' | 'ordered';

const orderedThresholds = [
  [0, 8, 2, 10],
  [12, 4, 14, 6],
  [3, 11, 1, 9],
  [15, 7, 13, 5],
] as const;

function validateBits(bits: number) {
  if (!Number.isInteger(bits) || bits < 1 || bits > 8)
    throw new Error('La práctica admite entre 1 y 8 bits por canal.');
}

export interface QuantizationSample {
  input: number;
  index: number;
  ideal: number;
  reconstructed: number;
  /** Signed error in RGB8 code levels: reconstructed minus input. */
  error: number;
}

/** Educational uniform endpoint quantizer; display and metrics use rounded RGB8 reconstruction. */
export function quantizationSample(
  value: number,
  bits: number,
  dither: DitherMode = 'none',
  x = 0,
  y = 0,
): QuantizationSample {
  validateBits(bits);
  if (!Number.isInteger(value) || value < 0 || value > 255)
    throw new Error('La muestra debe ser un entero RGB8 entre 0 y 255.');
  if (dither !== 'none' && dither !== 'ordered') throw new Error('Modo de dithering no admitido.');
  if (!Number.isSafeInteger(x) || x < 0 || !Number.isSafeInteger(y) || y < 0)
    throw new Error('Las coordenadas deben ser enteros no negativos.');
  const intervals = 2 ** bits - 1;
  const step = 255 / intervals;
  const bias = dither === 'ordered' ? ((orderedThresholds[y % 4][x % 4] + 0.5) / 16 - 0.5) * step : 0;
  const index = Math.max(0, Math.min(intervals, Math.round(((value + bias) * intervals) / 255)));
  const ideal = (index * 255) / intervals;
  const reconstructed = Math.round(ideal);
  return { input: value, index, ideal, reconstructed, error: reconstructed - value };
}

export function quantizeCode(value: number, bits: number): number {
  return quantizationSample(value, bits).reconstructed;
}

export interface QuantizationModel {
  dither: DitherMode;
  bits: number;
  levels: number;
  idealStep: number;
  width: number;
  height: number;
  originalRgb: Uint8Array;
  reconstructedRgb: Uint8Array;
  samples: QuantizationSample[];
  rows: QuantizationSample[][];
  palette: number[];
  metrics: ComparisonMetrics;
}

/** A generated opaque ramp: column x has R=G=B=x, repeated identically on each row. */
export function createQuantizationModel(bits: number, dither: DitherMode = 'none'): QuantizationModel {
  validateBits(bits);
  if (dither !== 'none' && dither !== 'ordered') throw new Error('Modo de dithering no admitido.');
  const rows = Array.from({ length: QUANTIZATION_HEIGHT }, (_, y) =>
    Array.from({ length: QUANTIZATION_WIDTH }, (_, x) => quantizationSample(x, bits, dither, x, y)),
  );
  const samples = rows[0];
  const originalRgb = new Uint8Array(QUANTIZATION_WIDTH * QUANTIZATION_HEIGHT * 3);
  const reconstructedRgb = new Uint8Array(originalRgb.length);
  let squares = 0;
  let absolute = 0;
  let maximum = 0;
  let changed = 0;
  for (let y = 0; y < QUANTIZATION_HEIGHT; y++) {
    for (let x = 0; x < QUANTIZATION_WIDTH; x++) {
      const input = x;
      const sample = rows[y][x];
      const reconstructed = sample.reconstructed;
      const error = sample.error;
      const offset = (y * QUANTIZATION_WIDTH + x) * 3;
      for (let channel = 0; channel < 3; channel++) {
        originalRgb[offset + channel] = input;
        reconstructedRgb[offset + channel] = reconstructed;
        squares += error ** 2;
        absolute += Math.abs(error);
      }
      maximum = Math.max(maximum, Math.abs(error));
      if (error !== 0) changed++;
    }
  }
  const mse = squares / originalRgb.length;
  const mae = absolute / originalRgb.length;
  const psnrDb = mse === 0 ? null : 10 * Math.log10(255 ** 2 / mse);
  return {
    bits,
    dither,
    levels: 2 ** bits,
    idealStep: 255 / (2 ** bits - 1),
    width: QUANTIZATION_WIDTH,
    height: QUANTIZATION_HEIGHT,
    originalRgb,
    reconstructedRgb,
    samples,
    rows,
    palette: [...new Set(samples.map((sample) => sample.reconstructed))],
    metrics: {
      mse,
      mae,
      psnrDb,
      maxAbsoluteError: maximum,
      changedPixels: changed,
      totalPixels: QUANTIZATION_WIDTH * QUANTIZATION_HEIGHT,
      channels: (['R', 'G', 'B'] as const).map((channel) => ({
        channel,
        mse,
        mae,
        psnrDb,
        maxAbsoluteError: maximum,
      })),
    },
  };
}
