import type { ComparisonMetrics } from './comparison';

export type ChromaMode = '444' | '422' | '420';
export type ChromaExample = 'color-edges' | 'grayscale' | 'chroma-checker';
export type ColorTuple = [number, number, number];
export const CHROMA_WIDTH = 192;
export const CHROMA_HEIGHT = 96;
export const MAX_CHROMA_PIXELS = 1_048_576;
const KR = 0.299;
const KB = 0.114;
const KG = 1 - KR - KB;
const MODES = { '444': [1, 1], '422': [2, 1], '420': [2, 2] } as const;
const clamp = (value: number, min: number, max: number) => Math.max(min, Math.min(max, value));

/** Full-range educational transform with BT.601 matrix coefficients, not studio-range digital encoding.
 * RGB values are nonlinear code values; Y is luma Y′, not physical luminance. Chroma is signed, no offset.
 */
export function rgbToYCbCr(r: number, g: number, b: number): ColorTuple {
  if (![r, g, b].every((value) => Number.isInteger(value) && value >= 0 && value <= 255))
    throw new Error('Se necesitan códigos RGB8 enteros entre 0 y 255.');
  // Neutral samples have exact zero chroma; avoid presenting floating-point noise as a color difference.
  if (r === g && g === b) return [r, 0, 0];
  const y = KR * r + KG * g + KB * b;
  // Constrain only floating-point excursions at legal endpoints; no component quantization is applied.
  return [y, clamp((b - y) / (2 * (1 - KB)), -127.5, 127.5), clamp((r - y) / (2 * (1 - KR)), -127.5, 127.5)];
}

/** No intermediate quantization. Only final RGB reconstruction is rounded and clipped for RGB8 display. */
export function yCbCrToRgb(y: number, cb: number, cr: number): ColorTuple {
  if (![y, cb, cr].every(Number.isFinite) || y < 0 || y > 255 || Math.abs(cb) > 127.5 || Math.abs(cr) > 127.5)
    throw new Error('YCbCr fuera del dominio de este modelo de rango completo.');
  const r = y + 2 * (1 - KR) * cr;
  const b = y + 2 * (1 - KB) * cb;
  const g = (y - KR * r - KB * b) / KG;
  return [r, g, b].map((value) => clamp(Math.round(value), 0, 255)) as ColorTuple;
}

export interface ChromaModel {
  width: number;
  height: number;
  mode: ChromaMode;
  originalRgb: Uint8Array;
  reconstructedRgb: Uint8Array;
  planes: { y: Float64Array; cb: Float64Array; cr: Float64Array };
  reduced: { cb: Float64Array; cr: Float64Array; width: number; height: number };
  sampling: { stepX: number; stepY: number };
  metrics: ComparisonMetrics;
  /** Counts of component samples, never bits, encoded bytes or a measured compression ratio. */
  samples: { luma: number; cb: number; cr: number; total: number; relativeTo444: number };
}

function measure(reference: Uint8Array, candidate: Uint8Array): ComparisonMetrics {
  const squares = [0, 0, 0],
    absolutes = [0, 0, 0],
    maxima = [0, 0, 0];
  let changedPixels = 0;
  for (let pixel = 0; pixel < reference.length; pixel += 3) {
    let changed = false;
    for (let channel = 0; channel < 3; channel++) {
      const error = Math.abs(candidate[pixel + channel] - reference[pixel + channel]);
      squares[channel] += error * error;
      absolutes[channel] += error;
      maxima[channel] = Math.max(maxima[channel], error);
      changed ||= error !== 0;
    }
    if (changed) changedPixels++;
  }
  const totalPixels = reference.length / 3;
  const mse = squares.reduce((sum, value) => sum + value, 0) / reference.length;
  const psnr = (error: number) => (error === 0 ? null : 10 * Math.log10(255 ** 2 / error));
  return {
    mse,
    mae: absolutes.reduce((sum, value) => sum + value, 0) / reference.length,
    psnrDb: psnr(mse),
    maxAbsoluteError: Math.max(...maxima),
    changedPixels,
    totalPixels,
    channels: (['R', 'G', 'B'] as const).map((channel, index) => ({
      channel,
      mse: squares[index] / totalPixels,
      mae: absolutes[index] / totalPixels,
      psnrDb: psnr(squares[index] / totalPixels),
      maxAbsoluteError: maxima[index],
    })),
  };
}

/** Block mean starts at (0,0); partial edge blocks average only their actual samples.
 * Reconstruction repeats each mean over its original block (nearest-neighbour/zero-order hold).
 * This explicitly chosen phase/filter is didactic, not a claim about every 4:2:0 or 4:2:2 codec.
 */
export function subsampleChroma(
  rgb: Uint8Array,
  width: number,
  height: number,
  mode: ChromaMode,
): ChromaModel {
  if (
    !Number.isSafeInteger(width) ||
    !Number.isSafeInteger(height) ||
    width < 1 ||
    height < 1 ||
    !Number.isSafeInteger(width * height) ||
    width * height > MAX_CHROMA_PIXELS
  )
    throw new Error('Dimensiones inválidas: el modelo admite hasta 1 048 576 píxeles.');
  if (!(rgb instanceof Uint8Array) || rgb.length !== width * height * 3)
    throw new Error('Se necesita un buffer RGB8 completo con las dimensiones indicadas.');
  if (typeof mode !== 'string' || !Object.hasOwn(MODES, mode))
    throw new Error('Muestreo de crominancia no admitido.');
  const [stepX, stepY] = MODES[mode];
  const count = width * height;
  const originalRgb = Uint8Array.from(rgb);
  const reconstructedRgb = new Uint8Array(rgb.length);
  const planes = { y: new Float64Array(count), cb: new Float64Array(count), cr: new Float64Array(count) };
  for (let index = 0; index < count; index++) {
    const [y, cb, cr] = rgbToYCbCr(rgb[index * 3], rgb[index * 3 + 1], rgb[index * 3 + 2]);
    planes.y[index] = y;
    planes.cb[index] = cb;
    planes.cr[index] = cr;
  }
  const chromaWidth = Math.ceil(width / stepX),
    chromaHeight = Math.ceil(height / stepY);
  const reduced = {
    cb: new Float64Array(chromaWidth * chromaHeight),
    cr: new Float64Array(chromaWidth * chromaHeight),
    width: chromaWidth,
    height: chromaHeight,
  };
  for (let cellY = 0; cellY < chromaHeight; cellY++)
    for (let cellX = 0; cellX < chromaWidth; cellX++) {
      let cb = 0,
        cr = 0,
        samples = 0;
      for (let y = cellY * stepY; y < Math.min(height, (cellY + 1) * stepY); y++)
        for (let x = cellX * stepX; x < Math.min(width, (cellX + 1) * stepX); x++) {
          cb += planes.cb[y * width + x];
          cr += planes.cr[y * width + x];
          samples++;
        }
      reduced.cb[cellY * chromaWidth + cellX] = cb / samples;
      reduced.cr[cellY * chromaWidth + cellX] = cr / samples;
    }
  for (let y = 0; y < height; y++)
    for (let x = 0; x < width; x++) {
      const cell = Math.floor(y / stepY) * chromaWidth + Math.floor(x / stepX);
      reconstructedRgb.set(
        yCbCrToRgb(planes.y[y * width + x], reduced.cb[cell], reduced.cr[cell]),
        (y * width + x) * 3,
      );
    }
  const total = count + reduced.cb.length + reduced.cr.length;
  return {
    width,
    height,
    mode,
    originalRgb,
    reconstructedRgb,
    planes,
    reduced,
    sampling: { stepX, stepY },
    metrics: measure(originalRgb, reconstructedRgb),
    samples: {
      luma: count,
      cb: reduced.cb.length,
      cr: reduced.cr.length,
      total,
      relativeTo444: total / (3 * count),
    },
  };
}

// Fixed glyphs make the example independent of installed fonts, platform or canvas text rasterization.
const GLYPHS: Record<string, string[]> = {
  C: ['01111', '10000', '10000', '10000', '10000', '10000', '01111'],
  O: ['01110', '10001', '10001', '10001', '10001', '10001', '01110'],
  L: ['10000', '10000', '10000', '10000', '10000', '10000', '11111'],
  R: ['11110', '10001', '10001', '11110', '10100', '10010', '10001'],
};
export function generateChromaExample(example: ChromaExample): {
  width: number;
  height: number;
  rgb: Uint8Array;
} {
  if (!['color-edges', 'grayscale', 'chroma-checker'].includes(example))
    throw new Error('Ejemplo de crominancia no admitido.');
  const width = CHROMA_WIDTH,
    height = CHROMA_HEIGHT;
  const rgb = new Uint8Array(width * height * 3);
  const colors: ColorTuple[] = [
    [230, 35, 30],
    [230, 210, 20],
    [20, 190, 220],
    [25, 55, 220],
    [210, 40, 190],
    [20, 180, 80],
    [230, 230, 230],
    [25, 25, 25],
  ];
  for (let y = 0; y < height; y++)
    for (let x = 0; x < width; x++) {
      let color: ColorTuple;
      if (example === 'grayscale') {
        const gray = Math.round((x * 255) / (width - 1));
        color = [gray, gray, gray];
      } else if (example === 'chroma-checker') {
        // Equal analytical Y′=113.97; left varies horizontally, right vertically.
        const alternate = x < width / 2 ? x % 2 : y % 2;
        color = alternate ? [79, 131, 118] : [210, 60, 140];
      } else
        color =
          y < 32 ? colors[Math.floor((x + 1) / 24) % colors.length] : x < 97 ? [15, 65, 170] : [205, 45, 25];
      rgb.set(color, (y * width + x) * 3);
    }
  if (example === 'color-edges') {
    for (const [letterIndex, letter] of [...'COLOR'].entries()) {
      const glyph = GLYPHS[letter];
      for (let row = 0; row < 7; row++)
        for (let col = 0; col < 5; col++)
          if (glyph[row][col] === '1')
            for (let dy = 0; dy < 3; dy++)
              for (let dx = 0; dx < 3; dx++)
                rgb.set(
                  [245, 245, 245],
                  ((43 + row * 3 + dy) * width + 17 + letterIndex * 18 + col * 3 + dx) * 3,
                );
    }
    // One-pixel contrasting lines provide fine edges in both spatial directions.
    for (let x = 7; x < 184; x++) rgb.set([20, 220, 210], (77 * width + x) * 3);
    for (let y = 37; y < 89; y++) rgb.set([240, 210, 20], (y * width + 171) * 3);
  }
  return { width, height, rgb };
}

export function createChromaModel(example: ChromaExample, mode: ChromaMode): ChromaModel {
  const { rgb, width, height } = generateChromaExample(example);
  return subsampleChroma(rgb, width, height, mode);
}

export interface ChromaPixelTrace {
  sourceRGB: ColorTuple;
  reconstructedRGB: ColorTuple;
  sourceYCbCr: ColorTuple;
  retainedYCbCr: ColorTuple;
  chromaCell: { x: number; y: number };
  footprint: { x: number; y: number; width: number; height: number };
  errorRGB: ColorTuple;
}
export function inspectChromaPixel(model: ChromaModel, x: number, y: number): ChromaPixelTrace {
  if (!Number.isInteger(x) || !Number.isInteger(y) || x < 0 || y < 0 || x >= model.width || y >= model.height)
    throw new Error('Selecciona un píxel dentro de las dimensiones del ejemplo.');
  const index = y * model.width + x;
  const cellX = Math.floor(x / model.sampling.stepX),
    cellY = Math.floor(y / model.sampling.stepY);
  const cellIndex = cellY * model.reduced.width + cellX;
  const footprintX = cellX * model.sampling.stepX,
    footprintY = cellY * model.sampling.stepY;
  const sourceRGB = [
    model.originalRgb[index * 3],
    model.originalRgb[index * 3 + 1],
    model.originalRgb[index * 3 + 2],
  ] as ColorTuple;
  const reconstructedRGB = [
    model.reconstructedRgb[index * 3],
    model.reconstructedRgb[index * 3 + 1],
    model.reconstructedRgb[index * 3 + 2],
  ] as ColorTuple;
  return {
    sourceRGB,
    reconstructedRGB,
    sourceYCbCr: [model.planes.y[index], model.planes.cb[index], model.planes.cr[index]],
    retainedYCbCr: [model.planes.y[index], model.reduced.cb[cellIndex], model.reduced.cr[cellIndex]],
    chromaCell: { x: cellX, y: cellY },
    footprint: {
      x: footprintX,
      y: footprintY,
      width: Math.min(model.sampling.stepX, model.width - footprintX),
      height: Math.min(model.sampling.stepY, model.height - footprintY),
    },
    errorRGB: reconstructedRGB.map((value, channel) => value - sourceRGB[channel]) as ColorTuple,
  };
}
