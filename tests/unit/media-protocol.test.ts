import { expect, it } from 'vitest';
import { byteRange } from '../../src/main/adapters/media-protocol';
it('handles bounded, open and suffix media requests', () => {
  expect(byteRange('bytes=10-20', 100)).toEqual([10, 20]);
  expect(byteRange('bytes=10-', 100)).toEqual([10, 99]);
  expect(byteRange('bytes=-20', 100)).toEqual([80, 99]);
  expect(byteRange('bytes=0-1000', 100)).toEqual([0, 99]);
});
it('rejects invalid or unsatisfiable ranges', () => {
  for (const value of ['bytes=-0', 'bytes=100-', 'bytes=50-20', 'bytes=0-1,3-4', 'bytes=-', 'bytes=NaN-'])
    expect(byteRange(value, 100)).toBeUndefined();
  expect(byteRange('bytes=0-', 0)).toBeUndefined();
});
