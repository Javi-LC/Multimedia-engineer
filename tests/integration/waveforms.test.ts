import { afterAll, beforeAll, expect, it } from 'vitest';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { randomUUID } from 'node:crypto';
import { createWave } from '../helpers/media';
import { discoverTools, localToolDirectories } from '../../src/main/capabilities/registry';
import { inspectFile } from '../../src/main/adapters/ffprobe';
import { analyzeWaveform } from '../../src/main/adapters/waveform';
import { WaveformService } from '../../src/main/execution/waveforms';
import { runProcess } from '../../src/main/execution/process';
import { peakEnvelope } from '../../src/shared/waveform';
import type { Asset, Registry } from '../../src/shared/contracts';
let directory: string, registry: Registry, source: Asset;
beforeAll(async () => {
  directory = await mkdtemp(path.join(os.tmpdir(), 'me-waveform-'));
  registry = await discoverTools(await localToolDirectories(process.cwd()));
  source = await inspectFile(
    await createWave(directory),
    registry.tools.find((tool) => tool.id === 'ffprobe')?.path,
  );
});
afterAll(async () => {
  await rm(directory, { recursive: true, force: true });
});
it('matches exact PCM peaks at the original sample rate for both channels', async (context) => {
  const ffmpeg = registry.tools.find((tool) => tool.id === 'ffmpeg')?.path;
  if (!ffmpeg || source.status !== 'ready') return context.skip('FFmpeg/FFprobe not installed');
  const result = await analyzeWaveform(source, ffmpeg);
  expect(result.sampleRate).toBe(48000);
  expect(result.sampleCount).toBe(144000);
  expect(result.duration).toBe(3);
  expect(result.channels).toBe(2);
  expect(result.buckets).toHaveLength(1600);
  const buffer = (await readFile(source.path)).subarray(44);
  for (let channel = 0; channel < 2; channel++) {
    const samples = Float32Array.from(
      { length: 144000 },
      (_, frame) => buffer.readInt16LE(frame * 4 + channel * 2) / 32768,
    );
    const reference = peakEnvelope(samples, 1600);
    for (let i = 0; i < reference.length; i++)
      for (let bound = 0; bound < 2; bound++)
        expect(Math.abs(result.buckets[i].peaks[channel][bound] - reference[i][bound])).toBeLessThan(
          0.000001,
        );
  }
});
it('selects the first surround channels without mixing them or forcing zero', async (context) => {
  const ffmpeg = registry.tools.find((tool) => tool.id === 'ffmpeg')?.path,
    ffprobe = registry.tools.find((tool) => tool.id === 'ffprobe')?.path;
  if (!ffmpeg || !ffprobe) return context.skip('FFmpeg/FFprobe not installed');
  const input = path.join(directory, 'surround.wav');
  await runProcess(ffmpeg, [
    '-v',
    'error',
    '-f',
    'lavfi',
    '-i',
    'aevalsrc=0.25|-0.5|0.75|0.0|0.1|-0.2:s=8000:d=1:c=5.1',
    '-c:a',
    'pcm_f32le',
    input,
  ]);
  const result = await analyzeWaveform(await inspectFile(input, ffprobe), ffmpeg);
  expect(result.sourceChannels).toBe(6);
  expect(result.channels).toBe(2);
  expect(
    result.buckets.every(
      (bucket) =>
        bucket.peaks[0][0] === 0.25 &&
        bucket.peaks[0][1] === 0.25 &&
        bucket.peaks[1][0] === -0.5 &&
        bucket.peaks[1][1] === -0.5,
    ),
  ).toBe(true);
});
it('caches completed results, cancels obsolete requests and explains missing engines', async (context) => {
  if (!registry.tools.find((tool) => tool.id === 'ffmpeg')?.available || source.status !== 'ready')
    return context.skip('FFmpeg/FFprobe not installed');
  const service = new WaveformService();
  const id = randomUUID();
  const pending = service.request(source, registry, id);
  service.cancel(id);
  await expect(pending).rejects.toThrow(/cancelad/);
  const first = await service.request(source, registry, randomUUID());
  const cached = await service.request(source, registry, randomUUID());
  expect(cached).toBe(first);
  await expect(service.request(source, { ...registry, tools: [] }, randomUUID())).rejects.toThrow(
    'FFmpeg no está disponible',
  );
  await service.shutdown();
});
