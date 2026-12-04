import { describe, expect, it } from 'vitest';
import { containedImagePoint, sampleToNative } from '../../src/shared/image-coordinates';
import { sampleRgb } from '../../src/main/adapters/image-comparison';

describe('image coordinates across fit, preview and native views', () => {
  it('excludes landscape letterboxing and maps the first and last visible samples', () => {
    expect(containedImagePoint(0, 25, 100, 100, 16, 8)).toEqual({ x: 0, y: 0 });
    expect(containedImagePoint(99.99, 74.99, 100, 100, 16, 8)).toEqual({ x: 15, y: 7 });
    expect(containedImagePoint(50, 50, 100, 100, 16, 8)).toEqual({ x: 8, y: 4 });
    for (const point of [
      [50, 24.99],
      [50, 75],
      [-0.01, 50],
      [100, 50],
    ])
      expect(containedImagePoint(point[0], point[1], 100, 100, 16, 8)).toBeUndefined();
  });

  it('accounts for portrait margins and non-integer displayed sizes', () => {
    expect(containedImagePoint(25, 0, 100, 100, 8, 16)).toEqual({ x: 0, y: 0 });
    expect(containedImagePoint(74.99, 99.99, 100, 100, 8, 16)).toEqual({ x: 7, y: 15 });
    expect(containedImagePoint(24.99, 50, 100, 100, 8, 16)).toBeUndefined();
    expect(containedImagePoint(75, 50, 100, 100, 8, 16)).toBeUndefined();
    expect(containedImagePoint(166.5, 83.25, 333, 166.5, 16, 8)).toEqual({ x: 8, y: 4 });
    expect(containedImagePoint(0, 0, 0, 100, 8, 16)).toBeUndefined();
    expect(containedImagePoint(NaN, 0, 100, 100, 8, 16)).toBeUndefined();
  });

  it('matches the measured preview samples at asymmetric native and reduced resolutions', () => {
    const nativeWidth = 1043,
      nativeHeight = 17,
      previewWidth = 768,
      previewHeight = 13;
    const rgb = Buffer.alloc(nativeWidth * nativeHeight * 3);
    for (let y = 0; y < nativeHeight; y++)
      for (let x = 0; x < nativeWidth; x++) {
        const offset = (y * nativeWidth + x) * 3;
        rgb[offset] = x % 256;
        rgb[offset + 1] = Math.floor(x / 256);
        rgb[offset + 2] = y;
      }
    const preview = Buffer.from(
      sampleRgb(rgb, nativeWidth, nativeHeight, previewWidth, previewHeight),
      'base64',
    );
    expect(sampleToNative(0, 1043, 768)).toBe(0);
    expect(sampleToNative(1, 1043, 768)).toBe(2);
    expect(sampleToNative(767, 1043, 768)).toBe(1042);
    for (const y of [0, 1, 6, 12])
      for (const x of [0, 1, 255, 511, 767]) {
        const nativeX = sampleToNative(x, nativeWidth, previewWidth);
        const nativeY = sampleToNative(y, nativeHeight, previewHeight);
        const selected = preview.subarray((y * previewWidth + x) * 3, (y * previewWidth + x + 1) * 3);
        expect([...selected]).toEqual([nativeX % 256, Math.floor(nativeX / 256), nativeY]);
      }
    for (const coordinate of [0, 2, 31]) expect(sampleToNative(coordinate, 32, 32)).toBe(coordinate);
  });

  it('does not silently clamp invalid sample indices to a plausible native pixel', () => {
    for (const [sample, native, preview] of [
      [-1, 1024, 768],
      [768, 1024, 768],
      [0.5, 1024, 768],
      [0, 0, 768],
      [0, 1024, 0],
      [NaN, 1024, 768],
    ])
      expect(() => sampleToNative(sample, native, preview)).toThrow('Coordenada');
  });
});
