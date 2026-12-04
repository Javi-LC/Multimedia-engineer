import { describe, expect, it } from 'vitest';
import {
  experimentRequestSchema,
  MAX_EXPERIMENT_CASES,
  parseSweepValues,
} from '../../src/shared/experiments';

const referenceId = '6ccfa73a-cd16-41fe-bd76-0a47d4924eb1';
const point = { operationId: 'image-jpeg', values: { quality: 12, stripMetadata: true } };

describe('explicit experimental design', () => {
  it('preserves explicit ordered points, including zero effort and independent codec scales', () => {
    expect(parseSweepValues('0, 3; 6\n9', 0, 9)).toEqual([0, 3, 6, 9]);
    expect(parseSweepValues('2,12,31', 2, 31)).toEqual([2, 12, 31]);
    expect(parseSweepValues('100,50,0', 0, 100)).toEqual([100, 50, 0]);
  });

  it('rejects ambiguous ranges, duplicate points, fractional input, oversized plans and out-of-range points', () => {
    for (const text of ['', '1:9', '1-9', '1,1', '0.5', '1e1', 'Infinity', '-1', '10'])
      expect(() => parseSweepValues(text, 0, 9), text).toThrow();
    expect(() => parseSweepValues(Array.from({ length: 25 }, (_, i) => i).join(','), 0, 100)).toThrow();
  });

  it('accepts asset identities and structured values, rejects renderer paths and unbounded case lists', () => {
    expect(experimentRequestSchema.parse({ referenceId, cases: [point] })).toEqual({
      referenceId,
      cases: [point],
    });
    for (const request of [
      { referenceId: 'C:\\untrusted.png', cases: [point] },
      { referenceId, cases: [] },
      { referenceId, cases: Array.from({ length: MAX_EXPERIMENT_CASES + 1 }, () => point) },
      { referenceId, cases: [point], directory: 'C:\\renderer-selected' },
      { referenceId, cases: [{ ...point, command: ['-i', 'C:\\file'] }] },
      { referenceId, cases: [{ ...point, values: { quality: Number.NaN } }] },
    ])
      expect(experimentRequestSchema.safeParse(request).success).toBe(false);
  });
});
