import { describe, expect, it } from 'vitest';
import { createQuantizationModel, quantizationSample, quantizeCode } from '../../src/shared/quantization';

describe('educational endpoint quantization', () => {
  it('maps one-bit endpoints and thresholds analytically, with signed reconstruction error', () => {
    expect([0, 127, 128, 255].map((value) => quantizeCode(value, 1))).toEqual([0, 0, 255, 255]);
    expect(quantizationSample(128, 1)).toEqual({
      input: 128,
      index: 1,
      ideal: 255,
      reconstructed: 255,
      error: 127,
    });
    expect(quantizationSample(127, 1).error).toBe(-127);
    const model = createQuantizationModel(1);
    expect(model.palette).toEqual([0, 255]);
    expect(model.metrics.mse).toBe(5397.5);
    expect(model.metrics.mae).toBe(63.5);
    expect(model.metrics.maxAbsoluteError).toBe(127);
    expect(model.metrics.changedPixels).toBe(254 * model.height);
    expect(model.metrics.psnrDb).toBeCloseTo(10 * Math.log10(65025 / 5397.5), 12);
  });

  it('preserves all RGB8 samples at eight bits and represents infinite PSNR safely', () => {
    const model = createQuantizationModel(8);
    expect(model.reconstructedRgb).toEqual(model.originalRgb);
    expect(model.palette).toHaveLength(256);
    expect(model.metrics).toMatchObject({
      mse: 0,
      mae: 0,
      maxAbsoluteError: 0,
      changedPixels: 0,
      psnrDb: null,
    });
    expect(JSON.parse(JSON.stringify(model.metrics)).psnrDb).toBeNull();
  });

  it('measures rounded displayed samples rather than the ideal fractional reconstruction', () => {
    const sample = quantizationSample(20, 3);
    expect(sample.index).toBe(1);
    expect(sample.ideal).toBeCloseTo(255 / 7, 12);
    expect(sample.reconstructed).toBe(36);
    expect(sample.error).toBe(16);
    for (let bits = 1; bits <= 8; bits++) {
      const model = createQuantizationModel(bits);
      expect(model.palette).toHaveLength(2 ** bits);
      expect(model.palette[0]).toBe(0);
      expect(model.palette.at(-1)).toBe(255);
      let squares = 0;
      let absolute = 0;
      for (let i = 0; i < model.originalRgb.length; i++) {
        const difference = model.reconstructedRgb[i] - model.originalRgb[i];
        squares += difference * difference;
        absolute += Math.abs(difference);
      }
      expect(model.metrics.mse).toBe(squares / model.originalRgb.length);
      expect(model.metrics.mae).toBe(absolute / model.originalRgb.length);
      expect(model.metrics.channels.map((channel) => channel.mse)).toEqual(Array(3).fill(model.metrics.mse));
      expect(model.width).toBe(256);
      expect(
        model.samples.every((point, i, list) => !i || point.reconstructed >= list[i - 1].reconstructed),
      ).toBe(true);
    }
  });

  it('adds an ordered dither pattern while retaining the same palette and measuring the shown pixels', () => {
    const plain = createQuantizationModel(2);
    const dithered = createQuantizationModel(2, 'ordered');
    expect(dithered.palette).toEqual(plain.palette);
    expect(dithered.levels).toBe(plain.levels);
    expect(dithered.dither).toBe('ordered');
    const column = (x: number) =>
      Array.from({ length: 4 }, (_, y) => dithered.reconstructedRgb[(y * dithered.width + x) * 3]);
    expect(new Set(column(43)).size).toBeGreaterThan(1);
    for (let offset = 0; offset < dithered.reconstructedRgb.length; offset += 3) {
      const value = dithered.reconstructedRgb[offset];
      expect(Array.from(dithered.reconstructedRgb.slice(offset, offset + 3))).toEqual([value, value, value]);
      expect(dithered.palette).toContain(value);
    }
    let squares = 0;
    let absolute = 0;
    let changed = 0;
    let maximum = 0;
    for (let pixel = 0; pixel < dithered.width * dithered.height; pixel++) {
      const error = dithered.reconstructedRgb[pixel * 3] - dithered.originalRgb[pixel * 3];
      squares += error ** 2;
      absolute += Math.abs(error);
      maximum = Math.max(maximum, Math.abs(error));
      if (error !== 0) changed++;
    }
    expect(dithered.metrics.mse).toBe(squares / (dithered.width * dithered.height));
    expect(dithered.metrics.mae).toBe(absolute / (dithered.width * dithered.height));
    expect(dithered.metrics.maxAbsoluteError).toBe(maximum);
    expect(dithered.metrics.changedPixels).toBe(changed);
  });

  it('keeps the original model byte-for-byte when dithering is disabled', () => {
    expect(createQuantizationModel(3, 'none')).toEqual(createQuantizationModel(3));
  });

  it('rejects unsupported precision and non-RGB8 source values', () => {
    for (const bits of [0, 9, 2.5, NaN, Infinity]) {
      expect(() => createQuantizationModel(bits)).toThrow('bits');
      expect(() => quantizeCode(20, bits)).toThrow('bits');
    }
    for (const value of [-1, 256, 20.5, NaN, Infinity]) expect(() => quantizeCode(value, 4)).toThrow('RGB8');
  });
});
