import { expect, it } from 'vitest';
import { WaveformParser } from '../../src/main/adapters/waveform';
function frame(parser: WaveformParser, index: number, samples = 10) {
  for (const line of [
    `frame:${index} pts:${index * samples}`,
    'lavfi.astats.1.Min_level=0.25',
    'lavfi.astats.1.Max_level=0.75',
    `lavfi.astats.Overall.Number_of_samples=${samples}`,
  ])
    parser.line(line);
}
it('retains nonzero DC and the unpadded last block', () => {
  const parser = new WaveformParser(1);
  frame(parser, 0);
  frame(parser, 1, 3);
  expect(parser.finish()).toEqual([
    { samples: 10, peaks: [[0.25, 0.75]] },
    { samples: 3, peaks: [[0.25, 0.75]] },
  ]);
});
it('bounds envelope storage without losing sample counts or extrema', () => {
  const parser = new WaveformParser(1);
  for (let i = 0; i < 10000; i++) frame(parser, i);
  const result = parser.finish();
  expect(result.length).toBeLessThan(3200);
  expect(result.reduce((sum, bucket) => sum + bucket.samples, 0)).toBe(100000);
  expect(result.every((bucket) => bucket.peaks[0][0] === 0.25 && bucket.peaks[0][1] === 0.75)).toBe(true);
});
it('rejects incomplete, non-finite and empty engine output', () => {
  expect(() => new WaveformParser(1).finish()).toThrow('no contiene muestras');
  const parser = new WaveformParser(1);
  parser.line('lavfi.astats.1.Min_level=NaN');
  expect(() => parser.finish()).toThrow('no válidos');
});
