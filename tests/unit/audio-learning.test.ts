import { describe, expect, it } from 'vitest';
import {
  aliasFrequency,
  createQuantizedAudioModel,
  createTone,
  measureAudioSpectrum,
  resampleForPlayback,
  sampleWithoutFilter,
} from '../../src/shared/audio-learning';

describe('didactic audio signals', () => {
  it('folds an unfiltered 3 kHz tone at 4 kHz and retains it above Nyquist', () => {
    const original = createTone(3000, 48_000, 0.8);
    for (const [rate, expectedHz] of [
      [4000, 1000],
      [8000, 3000],
      [12_000, 3000],
    ]) {
      const sampled = sampleWithoutFilter(original, rate);
      expect(sampled.samples).toHaveLength(rate * 0.8);
      expect(aliasFrequency(3000, rate)).toBe(expectedHz);
      expect(measureAudioSpectrum(sampled.samples, rate).peakHz).toBe(expectedHz);
    }
    const aliased = sampleWithoutFilter(original, 4000);
    const playback = resampleForPlayback(aliased.samples, 4000, 48_000);
    expect(playback).toHaveLength(original.samples.length);
    for (let i = 0; i < aliased.samples.length; i++) expect(playback[i * 12]).toBe(aliased.samples[i]);
  });

  it('measures information loss on the reconstructed samples at a fixed sample rate', () => {
    const coarse = createQuantizedAudioModel(2);
    const fine = createQuantizedAudioModel(12);
    expect(coarse.sampleRate).toBe(fine.sampleRate);
    expect(coarse.input).toEqual(fine.input);
    expect(new Set(coarse.output).size).toBe(4);
    expect(fine.mse).toBeGreaterThan(0);
    expect(fine.mse).toBeLessThan(coarse.mse);
    expect(fine.snrDb).toBeGreaterThan(coarse.snrDb);
    expect(coarse.lostPair).toBeDefined();
    const pair = coarse.lostPair!;
    expect(coarse.input[pair.firstIndex]).not.toBe(coarse.input[pair.secondIndex]);
    expect(coarse.output[pair.firstIndex]).toBe(coarse.output[pair.secondIndex]);
    const measuredMse =
      coarse.output.reduce((sum, sample, index) => {
        const difference = sample - coarse.input[index];
        expect(coarse.error[index]).toBeCloseTo(difference, 6);
        return sum + difference ** 2;
      }, 0) / coarse.output.length;
    expect(coarse.mse).toBeCloseTo(measuredMse, 7);
  });
});
