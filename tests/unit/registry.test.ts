import { describe, expect, it } from 'vitest';
import { parseCapabilities } from '../../src/main/capabilities/registry';
describe('tolerant FFmpeg catalog parsing', () => {
  it('ignores banners, legends and unknown rows', () => {
    const values = parseCapabilities(
      'Encoders:\n V..... = Video\n A..X.. = Audio\n V....D libx264 H.264 encoder\r\n A..... flac FLAC encoder\n unknown version output',
      'encoders',
    );
    expect(values.map((value) => value.id)).toEqual(['libx264', 'flac']);
    expect(values[1].kind).toBe('audio');
  });
  it('preserves muxer support and aliases', () => {
    expect(
      parseCapabilities(
        ' DE matroska,webm Matroska / WebM\n  E wav WAV\n D  image2 image2 sequence',
        'formats',
      ).map((value) => [value.id, value.flags]),
    ).toEqual([
      ['matroska', 'DE'],
      ['webm', 'DE'],
      ['wav', ' E'],
      ['image2', 'D '],
    ]);
  });
  it('parses filters without mistaking legends for capabilities', () => {
    expect(
      parseCapabilities(
        ' T.. = Timeline\n TSC volume A->A Change volume\n ... scale V->V Scale video',
        'filters',
      ),
    ).toHaveLength(2);
  });
  it('accepts FFmpeg 9 two-column filter flags', () => {
    expect(
      parseCapabilities(' TS aap AA->A Apply Affine Projection\n .. abench A->A Benchmark', 'filters'),
    ).toHaveLength(2);
  });
});
