import { describe, expect, it } from 'vitest';
import {
  BLOCK_SIZE,
  JPEG_HEIGHT,
  JPEG_WIDTH,
  JPEG_MAX_PIXELS,
  ZIGZAG,
  createJpegModel,
  dct8x8,
  dctBasis,
  generateJpegExample,
  idct8x8,
  inspectJpegBlock,
  processJpegImage,
  quantizationTable,
  quantizeCoefficient,
  type JpegExample,
} from '../../src/shared/jpeg-blocks';

const maxDifference = (left: ArrayLike<number>, right: ArrayLike<number>) =>
  Math.max(...Array.from({ length: left.length }, (_, index) => Math.abs(left[index] - right[index])));

function independentMetrics(left: Uint8Array, right: Uint8Array) {
  let squared = 0,
    absolute = 0,
    maximum = 0,
    changed = 0;
  for (let pixel = 0; pixel < left.length; pixel += 3) {
    let differs = false;
    for (let channel = 0; channel < 3; channel++) {
      const error = Math.abs(left[pixel + channel] - right[pixel + channel]);
      squared += error ** 2;
      absolute += error;
      maximum = Math.max(maximum, error);
      differs ||= error !== 0;
    }
    if (differs) changed++;
  }
  return {
    mse: squared / left.length,
    mae: absolute / left.length,
    maxAbsoluteError: maximum,
    changedPixels: changed,
    totalPixels: left.length / 3,
  };
}

describe('orthonormal 8×8 spatial/frequency transform', () => {
  it('places constant centred input only in DC with the correct scale', () => {
    const transformed = dct8x8(new Float64Array(64).fill(-28));
    expect(transformed[0]).toBeCloseTo(-224, 11);
    expect(Math.max(...transformed.slice(1).map(Math.abs))).toBeLessThan(1e-12);
    expect(maxDifference(idct8x8(transformed), new Float64Array(64).fill(-28))).toBeLessThan(1e-10);
    expect([...dct8x8(new Float64Array(64))]).toEqual(Array(64).fill(0));
  });

  it('matches the analytical impulse spectrum rather than just an inverse of its own convention', () => {
    const input = new Float64Array(64);
    input[0] = 1;
    const transformed = dct8x8(input);
    for (let v = 0; v < 8; v++)
      for (let u = 0; u < 8; u++) {
        const expected =
          (v === 0 ? 1 / Math.sqrt(8) : 0.5) *
          (u === 0 ? 1 / Math.sqrt(8) : 0.5) *
          Math.cos((v * Math.PI) / 16) *
          Math.cos((u * Math.PI) / 16);
        expect(transformed[v * 8 + u]).toBeCloseTo(expected, 12);
      }
  });

  it('preserves signal energy and reconstructs all values within floating-point tolerance', () => {
    const input = Float64Array.from({ length: 64 }, (_, index) => ((index * 37) % 256) - 128);
    const transformed = dct8x8(input);
    const energy = (array: Float64Array) => array.reduce((sum, value) => sum + value ** 2, 0);
    expect(Math.abs(energy(input) - energy(transformed))).toBeLessThan(1e-8);
    expect(maxDifference(idct8x8(transformed), input)).toBeLessThan(1e-10);
  });

  it('identifies horizontal u and vertical v with unit-energy basis patterns', () => {
    for (const [u, v] of [
      [0, 0],
      [1, 0],
      [0, 1],
      [2, 5],
      [7, 7],
    ]) {
      const basis = dctBasis(u, v);
      expect(basis.reduce((sum, value) => sum + value ** 2, 0)).toBeCloseTo(1, 12);
      const coefficients = dct8x8(basis);
      for (let index = 0; index < 64; index++)
        expect(coefficients[index]).toBeCloseTo(index === v * 8 + u ? 1 : 0, 11);
    }
    const horizontal = dctBasis(1, 0),
      vertical = dctBasis(0, 1);
    for (let y = 0; y < 8; y++)
      for (let x = 0; x < 8; x++) {
        expect(horizontal[y * 8 + x]).toBe(horizontal[x]);
        expect(vertical[y * 8 + x]).toBe(vertical[y * 8]);
        expect(horizontal[y * 8 + x]).toBe(vertical[x * 8 + y]);
      }
    expect(dctBasis(0, 0).every((value) => Math.abs(value - 0.125) < 1e-15)).toBe(true);
  });
});

describe('declared teaching quantizer and zigzag', () => {
  it('uses symmetric nearest rounding, including signed exact ties and a canonical zero', () => {
    expect([-5, -3, -1, 0, 1, 3, 5].map((value) => quantizeCoefficient(value, 2))).toEqual([
      -3, -2, -1, 0, 1, 2, 3,
    ]);
    expect(quantizeCoefficient(-0.49, 1)).toBe(0);
    expect(Object.is(quantizeCoefficient(-0.49, 1), -0)).toBe(false);
    expect(quantizeCoefficient(10.49, 1)).toBe(10);
    expect(quantizeCoefficient(10.5, 1)).toBe(11);
  });

  it('computes the actual frequency-weighted table and clips each step to its declared range', () => {
    const normal = quantizationTable(1);
    expect(normal[0]).toBe(8);
    expect(normal[1]).toBe(12);
    expect(normal[8]).toBe(12);
    expect(normal[63]).toBe(64);
    expect(quantizationTable(0.25)[0]).toBe(2);
    expect(quantizationTable(4)[63]).toBe(255);
    for (let scale = 0.25; scale <= 4; scale += 0.25)
      for (let v = 0; v < 8; v++)
        for (let u = 0; u < 8; u++)
          expect(quantizationTable(scale)[v * 8 + u]).toBe(
            Math.min(255, Math.max(1, Math.round(scale * (8 + 4 * (u + v))))),
          );
  });

  it('visits all64 frequency cells exactly once in the usual diagonal order', () => {
    expect(ZIGZAG.slice(0, 15)).toEqual([0, 1, 8, 16, 9, 2, 3, 10, 17, 24, 32, 25, 18, 11, 4]);
    expect(ZIGZAG).toHaveLength(64);
    expect([...ZIGZAG].sort((a, b) => a - b)).toEqual(Array.from({ length: 64 }, (_, index) => index));
    expect(ZIGZAG.at(-1)).toBe(63);
    expect(Object.isFrozen(ZIGZAG)).toBe(true);
  });
});

describe('bounded grayscale block pipeline', () => {
  it('bypasses quantization without losing any RGB8 sample or inventing quantized statistics', () => {
    for (const example of ['gradient', 'edge', 'texture'] as const) {
      const model = createJpegModel(example, { scale: 4, quantize: false });
      expect(model.width).toBe(JPEG_WIDTH);
      expect(model.height).toBe(JPEG_HEIGHT);
      expect(model.blocks).toHaveLength(128);
      expect(model.originalRgb).toEqual(model.reconstructedRgb);
      expect(model.nonzeroQuantized).toBeNull();
      expect(model.metrics).toMatchObject({ mse: 0, mae: 0, psnrDb: null, changedPixels: 0 });
      expect(model.blocks.every((block) => block.quantized === null && block.nonzeroQuantized === null)).toBe(
        true,
      );
      for (const block of model.blocks) expect(block.dequantized).toEqual(block.coefficients);
      expect(JSON.parse(JSON.stringify(model.metrics)).psnrDb).toBeNull();
    }
  });

  it('exposes exact block coordinates and the declared coefficient quantization/dequantization', () => {
    const model = createJpegModel('edge', { scale: 1, quantize: true });
    const block = inspectJpegBlock(model, 7, 3);
    expect(block).toBe(model.blocks[3 * 16 + 7]);
    expect(block).toMatchObject({ x: 56, y: 24, index: 55 });
    expect([...block.samples.slice(0, 8)]).toEqual([35, 35, 35, 35, 35, 220, 220, 220]);
    for (let y = 0; y < 8; y++)
      for (let x = 0; x < 8; x++) {
        const index = y * 8 + x;
        expect(block.samples[index]).toBe(model.originalRgb[((24 + y) * model.width + 56 + x) * 3]);
        expect(block.centered[index]).toBe(block.samples[index] - 128);
        expect(block.quantized![index]).toBe(
          quantizeCoefficient(block.coefficients[index], model.table[index]),
        );
        expect(block.dequantized[index]).toBe(block.quantized![index] * model.table[index]);
        expect(block.reconstructed[index]).toBe(
          Math.min(255, Math.max(0, Math.round(block.reconstructedFloat[index]))),
        );
        expect(block.reconstructed[index]).toBe(
          model.reconstructedRgb[((24 + y) * model.width + 56 + x) * 3],
        );
      }
    expect(inspectJpegBlock(model, 15, 7)).toMatchObject({ x: 120, y: 56, index: 127 });
    expect(block.nonzeroQuantized).toBe([...block.quantized!].filter((value) => value !== 0).length);
    expect(model.nonzeroQuantized).toBe(
      model.blocks.reduce((sum, block) => sum + block.nonzeroQuantized!, 0),
    );
  });

  it('measures rounded/clipped displayed RGB8 globally and within each selected block', () => {
    const model = createJpegModel('texture', { scale: 4, quantize: true });
    expect(model.metrics.mse).toBeGreaterThan(0);
    expect(model.metrics).toMatchObject(independentMetrics(model.originalRgb, model.reconstructedRgb));
    expect(model.metrics.psnrDb).toBeCloseTo(10 * Math.log10(65025 / model.metrics.mse), 12);
    for (const block of model.blocks) {
      let squared = 0;
      for (let index = 0; index < 64; index++)
        squared += (block.samples[index] - block.reconstructed[index]) ** 2;
      expect(block.metrics.mse).toBe(squared / 64);
      expect(block.metrics.channels.every((channel) => channel.mse === block.metrics.mse)).toBe(true);
    }
    // This particular scene illustrates a fidelity tradeoff; no universal monotonicity claim.
    expect(model.metrics.mse).toBeGreaterThan(
      createJpegModel('texture', { scale: 0.25, quantize: true }).metrics.mse,
    );
    const constant = processJpegImage(new Uint8Array(64).fill(137), 8, 8, { scale: 4, quantize: true });
    expect(constant.reconstructedRgb.every((value) => value === 136)).toBe(true);
    expect(constant.metrics.mse).toBe(1);
  });

  it('copies the source and rejects invalid transforms, dimensions, scales, modes and block coordinates', () => {
    const input = new Uint8Array(64).fill(100);
    const model = processJpegImage(input, 8, 8, { scale: 1, quantize: false });
    input.fill(0);
    expect(model.originalRgb.every((value) => value === 100)).toBe(true);
    for (const width of [0, 7, 9, 8.5, NaN, Infinity, JPEG_MAX_PIXELS + 8])
      expect(() => processJpegImage(new Uint8Array(64), width, 8, { scale: 1, quantize: true })).toThrow(
        'dimensiones',
      );
    expect(() => processJpegImage(new Uint8Array(63), 8, 8, { scale: 1, quantize: true })).toThrow('buffer');
    for (const scale of [0, 0.1, 4.25, NaN, Infinity]) {
      expect(() => quantizationTable(scale)).toThrow('factor');
      expect(() => createJpegModel('edge', { scale, quantize: false })).toThrow('factor');
    }
    expect(() =>
      processJpegImage(new Uint8Array(64), 8, 8, { scale: 1, quantize: 1 as unknown as boolean }),
    ).toThrow('cuantización');
    expect(() => generateJpegExample('unknown' as JpegExample)).toThrow('Ejemplo');
    for (const [x, y] of [
      [-1, 0],
      [1, 0],
      [0, 1],
      [0.5, 0],
      [NaN, 0],
    ])
      expect(() => inspectJpegBlock(model, x, y)).toThrow('índices');
    for (const [u, v] of [
      [-1, 0],
      [8, 0],
      [0, 8],
      [0.5, 0],
      [NaN, 0],
    ])
      expect(() => dctBasis(u, v)).toThrow('frecuencias');
    for (const transform of [dct8x8, idct8x8]) {
      expect(() => transform(new Float64Array(63))).toThrow('matriz');
      const invalid = new Float64Array(64);
      invalid[10] = Infinity;
      expect(() => transform(invalid)).toThrow('finitos');
    }
    for (const [value, step] of [
      [NaN, 1],
      [Infinity, 1],
      [1, 0],
      [1, 256],
      [1, 1.5],
      [Number.MAX_VALUE, 1],
    ])
      expect(() => quantizeCoefficient(value, step)).toThrow();
    expect(BLOCK_SIZE).toBe(8);
  });
});
