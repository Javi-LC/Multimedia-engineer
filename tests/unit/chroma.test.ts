import { describe, expect, it } from 'vitest';
import {
  CHROMA_HEIGHT,
  CHROMA_WIDTH,
  createChromaModel,
  inspectChromaPixel,
  MAX_CHROMA_PIXELS,
  rgbToYCbCr,
  subsampleChroma,
  yCbCrToRgb,
  type ChromaMode,
} from '../../src/shared/chroma';

const MODES: ChromaMode[] = ['444', '422', '420'];

describe('declared full-range luma/chroma transform', () => {
  it('matches analytical primary coefficients, signed chroma and neutral endpoints', () => {
    expect(rgbToYCbCr(0, 0, 0)).toEqual([0, 0, 0]);
    expect(rgbToYCbCr(255, 255, 255)).toEqual([255, 0, 0]);
    for (const gray of [1, 64, 128, 254]) expect(rgbToYCbCr(gray, gray, gray)).toEqual([gray, 0, 0]);
    const red = rgbToYCbCr(255, 0, 0),
      green = rgbToYCbCr(0, 255, 0),
      blue = rgbToYCbCr(0, 0, 255);
    expect(red[0]).toBeCloseTo(76.245, 12);
    expect(red[1]).toBeCloseTo(-76.245 / 1.772, 12);
    expect(red[2]).toBeCloseTo(127.5, 12);
    expect(green[0]).toBeCloseTo(149.685, 12);
    expect(green[1]).toBeCloseTo(-149.685 / 1.772, 12);
    expect(green[2]).toBeCloseTo(-149.685 / 1.402, 12);
    expect(blue[0]).toBeCloseTo(29.07, 12);
    expect(blue[1]).toBeCloseTo(127.5, 12);
    expect(blue[2]).toBeCloseTo(-29.07 / 1.402, 12);
    for (const r of [0, 1, 42, 127, 128, 254, 255])
      for (const g of [0, 1, 42, 127, 128, 254, 255])
        for (const b of [0, 1, 42, 127, 128, 254, 255])
          expect(yCbCrToRgb(...rgbToYCbCr(r, g, b))).toEqual([r, g, b]);
  });

  it('clips only final RGB samples and rejects invalid transform inputs', () => {
    expect(yCbCrToRgb(255, 127.5, 127.5)).toEqual([255, 120, 255]);
    for (const value of [-1, 256, 0.5, NaN, Infinity]) expect(() => rgbToYCbCr(value, 0, 0)).toThrow('RGB8');
    for (const values of [
      [-1, 0, 0],
      [256, 0, 0],
      [0, 128, 0],
      [0, 0, -128],
      [NaN, 0, 0],
    ])
      expect(() => yCbCrToRgb(values[0], values[1], values[2])).toThrow('dominio');
  });
});

describe('block-mean chroma subsampling and nearest reconstruction', () => {
  it('averages exactly the 2×2 chroma footprint while retaining each source luma value', () => {
    const rgb = Uint8Array.from([255, 0, 0, 0, 255, 0, 0, 0, 255, 255, 255, 255]);
    const model = subsampleChroma(rgb, 2, 2, '420');
    expect([...model.planes.y]).toEqual(expect.arrayContaining([255]));
    expect(model.planes.y[0]).toBeCloseTo(76.245, 12);
    expect(model.planes.y[1]).toBeCloseTo(149.685, 12);
    expect(model.planes.y[2]).toBeCloseTo(29.07, 12);
    expect(model.reduced.width).toBe(1);
    expect(model.reduced.height).toBe(1);
    expect(model.reduced.cb[0]).toBeCloseTo(0, 12);
    expect(model.reduced.cr[0]).toBeCloseTo(0, 12);
    expect([...model.reconstructedRgb]).toEqual([76, 76, 76, 150, 150, 150, 29, 29, 29, 255, 255, 255]);
    const selected = inspectChromaPixel(model, 1, 0);
    expect(selected.footprint).toEqual({ x: 0, y: 0, width: 2, height: 2 });
    expect(selected.chromaCell).toEqual({ x: 0, y: 0 });
    expect(selected.sourceRGB).toEqual([0, 255, 0]);
    expect(selected.reconstructedRGB).toEqual([150, 150, 150]);
    expect(selected.retainedYCbCr[0]).toBe(selected.sourceYCbCr[0]);
    expect(selected.errorRGB).toEqual([150, -105, 150]);
    expect(model.samples).toEqual({ luma: 4, cb: 1, cr: 1, total: 6, relativeTo444: 0.5 });
  });

  it('uses real sample counts for partial odd edge blocks, never padded averages', () => {
    const rgb = new Uint8Array(3 * 3 * 3);
    rgb.set([0, 0, 255], 2 * 3); // Top-right: one blue plus black in its 1×2 footprint.
    rgb.set([255, 0, 0], 2 * 3 * 3); // Bottom-left: one red plus black in its 2×1 footprint.
    rgb.set([255, 255, 0], (2 * 3 + 2) * 3); // Bottom-right: unaveraged single yellow sample.
    const model = subsampleChroma(rgb, 3, 3, '420');
    expect(model.reduced.width).toBe(2);
    expect(model.reduced.height).toBe(2);
    expect(model.reduced.cb[0]).toBe(0);
    expect(model.reduced.cb[1]).toBeCloseTo(63.75, 12);
    expect(model.reduced.cr[1]).toBeCloseTo(-29.07 / 1.402 / 2, 12);
    expect(model.reduced.cb[2]).toBeCloseTo(-76.245 / 1.772 / 2, 12);
    expect(model.reduced.cr[2]).toBeCloseTo(63.75, 12);
    expect(model.reduced.cb[3]).toBeCloseTo(-127.5, 12);
    expect(inspectChromaPixel(model, 2, 0).footprint).toEqual({ x: 2, y: 0, width: 1, height: 2 });
    expect(inspectChromaPixel(model, 0, 2).footprint).toEqual({ x: 0, y: 2, width: 2, height: 1 });
    expect(inspectChromaPixel(model, 2, 2).footprint).toEqual({ x: 2, y: 2, width: 1, height: 1 });
    expect(inspectChromaPixel(model, 2, 2).reconstructedRGB).toEqual([255, 255, 0]);
    expect(model.samples).toEqual({ luma: 9, cb: 4, cr: 4, total: 17, relativeTo444: 17 / 27 });
  });

  it('preserves exact RGB8 in 4:4:4 and all grayscale modes without changing spatial dimensions', () => {
    for (const example of ['color-edges', 'grayscale', 'chroma-checker'] as const) {
      const model = createChromaModel(example, '444');
      expect(model.reconstructedRgb).toEqual(model.originalRgb);
      expect(model.metrics).toMatchObject({ mse: 0, mae: 0, changedPixels: 0, psnrDb: null });
      expect(model.samples.relativeTo444).toBe(1);
    }
    for (const mode of MODES) {
      const model = createChromaModel('grayscale', mode);
      expect(model.reconstructedRgb).toEqual(model.originalRgb);
      expect(model.metrics.mse).toBe(0);
      expect(model.width).toBe(CHROMA_WIDTH);
      expect(model.height).toBe(CHROMA_HEIGHT);
      expect([...model.planes.cb].every((value) => value === 0)).toBe(true);
      expect([...model.planes.cr].every((value) => value === 0)).toBe(true);
    }
  });

  it('distinguishes horizontal and vertical chroma detail on equal-luma synthetic colors', () => {
    expect(rgbToYCbCr(210, 60, 140)[0]).toBeCloseTo(rgbToYCbCr(79, 131, 118)[0], 12);
    const model422 = createChromaModel('chroma-checker', '422');
    const model420 = createChromaModel('chroma-checker', '420');
    expect(inspectChromaPixel(model422, 0, 0).reconstructedRGB).not.toEqual(
      inspectChromaPixel(model422, 0, 0).sourceRGB,
    );
    expect(inspectChromaPixel(model422, 100, 0).reconstructedRGB).toEqual(
      inspectChromaPixel(model422, 100, 0).sourceRGB,
    );
    expect(inspectChromaPixel(model420, 100, 0).reconstructedRGB).not.toEqual(
      inspectChromaPixel(model420, 100, 0).sourceRGB,
    );
    expect(model422.metrics.mse).toBeGreaterThan(0);
    expect(model420.metrics.mse).toBeGreaterThan(model422.metrics.mse);
    expect(model420.planes.y).toEqual(model422.planes.y);
    expect(model422.samples.relativeTo444).toBeCloseTo(2 / 3, 12);
    expect(model420.samples.relativeTo444).toBe(0.5);
  });

  it('measures every rounded RGB8 sample and channel independently, not the component planes', () => {
    const model = createChromaModel('color-edges', '420');
    const squares = [0, 0, 0],
      absolutes = [0, 0, 0],
      maxima = [0, 0, 0];
    let changed = 0;
    for (let pixel = 0; pixel < model.originalRgb.length; pixel += 3) {
      let differs = false;
      for (let channel = 0; channel < 3; channel++) {
        const error = Math.abs(model.originalRgb[pixel + channel] - model.reconstructedRgb[pixel + channel]);
        squares[channel] += error ** 2;
        absolutes[channel] += error;
        maxima[channel] = Math.max(maxima[channel], error);
        differs ||= error > 0;
      }
      if (differs) changed++;
    }
    const count = model.width * model.height;
    expect(model.metrics.mse).toBe(squares.reduce((a, b) => a + b) / (3 * count));
    expect(model.metrics.mae).toBe(absolutes.reduce((a, b) => a + b) / (3 * count));
    expect(model.metrics.changedPixels).toBe(changed);
    expect(model.metrics.maxAbsoluteError).toBe(Math.max(...maxima));
    expect(model.metrics.psnrDb).toBeCloseTo(10 * Math.log10(255 ** 2 / model.metrics.mse), 12);
    for (const [index, channel] of model.metrics.channels.entries()) {
      expect(channel.mse).toBe(squares[index] / count);
      expect(channel.mae).toBe(absolutes[index] / count);
      expect(channel.maxAbsoluteError).toBe(maxima[index]);
    }
  });

  it('rejects malformed inputs, unsupported sampling modes, oversized images and invalid selected pixels', () => {
    const rgb = new Uint8Array(12);
    for (const [width, height] of [
      [0, 2],
      [-1, 2],
      [2.5, 2],
      [2, NaN],
      [MAX_CHROMA_PIXELS + 1, 1],
    ])
      expect(() => subsampleChroma(rgb, width, height, '420')).toThrow('Dimensiones');
    expect(() => subsampleChroma(new Uint8Array(11), 2, 2, '420')).toThrow('buffer');
    expect(() => subsampleChroma(rgb, 2, 2, '411' as ChromaMode)).toThrow('Muestreo');
    expect(() => subsampleChroma(rgb, 2, 2, 'toString' as ChromaMode)).toThrow('Muestreo');
    expect(() => createChromaModel('unknown' as 'grayscale', '444')).toThrow('Ejemplo');
    const model = subsampleChroma(rgb, 2, 2, '444');
    for (const [x, y] of [
      [-1, 0],
      [2, 0],
      [0, 2],
      [0.5, 0],
      [0, NaN],
    ])
      expect(() => inspectChromaPixel(model, x, y)).toThrow('píxel');
    const original = Uint8Array.from([1, 2, 3]);
    const copied = subsampleChroma(original, 1, 1, '444');
    original.fill(0);
    expect([...copied.originalRgb]).toEqual([1, 2, 3]);
  });
});
