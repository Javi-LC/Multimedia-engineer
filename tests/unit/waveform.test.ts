import { expect, it } from 'vitest';
import { peakEnvelope } from '../../src/shared/waveform';
it('preserves extrema without adding a zero to positive or negative signals', () => {
  expect(peakEnvelope(new Float32Array([0.25, 0.5, -0.25, -0.75]), 2)).toEqual([
    [0.25, 0.5],
    [-0.75, -0.25],
  ]);
});
it('covers all samples and handles empty and sub-pixel signals', () => {
  expect(peakEnvelope(new Float32Array([1, 0, -1, 0.5, 0.25]), 2)).toEqual([
    [0, 1],
    [-1, 0.5],
  ]);
  expect(peakEnvelope(new Float32Array([0.5]), 1600)).toEqual([[0.5, 0.5]]);
  expect(peakEnvelope(new Float32Array(), 1600)).toEqual([]);
});
