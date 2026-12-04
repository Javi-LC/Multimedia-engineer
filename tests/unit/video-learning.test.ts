import { describe, expect, it } from 'vitest';
import {
  createVideoLesson,
  VIDEO_BLOCK,
  VIDEO_COLUMNS,
  VIDEO_CUT_FRAME,
  VIDEO_FIRST_DEMO_FRAME,
  VIDEO_HEIGHT,
  VIDEO_SEARCH,
  VIDEO_WIDTH,
} from '../../src/shared/video-learning';

describe('didactic motion prediction', () => {
  it('copies a displaced block from its measured source in the previous frame', () => {
    const pair = createVideoLesson(VIDEO_FIRST_DEMO_FRAME, false);
    const vector = pair.vectors[3 * VIDEO_COLUMNS + 5];
    expect(vector).toEqual({ dx: -8, dy: 0 });
    expect(pair.vectors[0]).toEqual({ dx: 0, dy: 0 });
    expect(pair.copy.rgb).toBe(pair.previous);
    expect(pair.motion.mae).toBeLessThan(pair.copy.mae);
    expect(pair.motion.changedPixels).toBeLessThan(pair.copy.changedPixels);

    for (const [index, { dx, dy }] of pair.vectors.entries()) {
      const x = (index % VIDEO_COLUMNS) * VIDEO_BLOCK;
      const y = Math.floor(index / VIDEO_COLUMNS) * VIDEO_BLOCK;
      expect(Math.abs(dx)).toBeLessThanOrEqual(VIDEO_SEARCH);
      expect(Math.abs(dy)).toBeLessThanOrEqual(VIDEO_SEARCH);
      for (let row = 0; row < VIDEO_BLOCK; row++) {
        const source = ((y + dy + row) * VIDEO_WIDTH + x + dx) * 3;
        const target = ((y + row) * VIDEO_WIDTH + x) * 3;
        expect(pair.motion.rgb.subarray(target, target + VIDEO_BLOCK * 3)).toEqual(
          pair.previous.subarray(source, source + VIDEO_BLOCK * 3),
        );
      }
    }
  });

  it('shows the measured prediction error across a cut, then recovers within the new scene', () => {
    const cut = createVideoLesson(VIDEO_CUT_FRAME, true);
    const afterCut = createVideoLesson(VIDEO_CUT_FRAME + 1, true);
    expect(cut.atCut).toBe(true);
    expect(afterCut.atCut).toBe(false);
    expect(cut.motion.changedPixels).toBe(VIDEO_WIDTH * VIDEO_HEIGHT);
    expect(cut.motion.mae).toBeGreaterThan(afterCut.motion.mae * 10);
    const expected = cut.current.map((value, index) => Math.abs(value - cut.motion.rgb[index]));
    expect(cut.motion.difference).toEqual(expected);
    expect(cut.motion.mae).toBeCloseTo(expected.reduce((sum, value) => sum + value, 0) / expected.length);
  });
});
