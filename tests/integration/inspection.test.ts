import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { createWave } from '../helpers/media';
import { discoverTools, localToolDirectories } from '../../src/main/capabilities/registry';
import { inspectFile } from '../../src/main/adapters/ffprobe';
import { runProcess } from '../../src/main/execution/process';
import type { Registry } from '../../src/shared/contracts';
let directory: string;
let wave: string;
let registry: Registry;
beforeAll(async () => {
  directory = await mkdtemp(path.join(os.tmpdir(), 'me-test-'));
  wave = await createWave(directory);
  registry = await discoverTools(await localToolDirectories(process.cwd()));
});
afterAll(async () => {
  await rm(directory, { recursive: true, force: true });
});
describe('real media inspection', () => {
  it('retains file facts without FFprobe', async () => {
    const asset = await inspectFile(wave);
    expect(asset.status).toBe('uninspected');
    expect(asset.bytes).toBe(576044);
    expect(asset.probe).toBeUndefined();
  });
  it('probes Unicode stereo WAV and handles corrupt files', async (context) => {
    const probe = registry.tools.find((tool) => tool.id === 'ffprobe')?.path;
    if (!probe) return context.skip('FFprobe not installed');
    const asset = await inspectFile(wave, probe);
    expect(asset.status).toBe('ready');
    expect(asset.kind).toBe('audio');
    expect(asset.duration).toBe(3);
    expect(asset.probe?.streams[0].channels).toBe(2);
    expect(asset.probe?.streams[0].sample_rate).toBe('48000');
    const bad = path.join(directory, 'roto.mp4');
    await writeFile(bad, 'not a video');
    const broken = await inspectFile(bad, probe);
    expect(broken.status).toBe('error');
    expect(broken.error).toBeTruthy();
  });
  it('discovers actual build capabilities and inspects generated image and video', async (context) => {
    const probe = registry.tools.find((tool) => tool.id === 'ffprobe')?.path;
    const ffmpeg = registry.tools.find((tool) => tool.id === 'ffmpeg')?.path;
    if (!probe || !ffmpeg) return context.skip('FFmpeg/FFprobe not installed');
    expect(registry.encoders.some((item) => item.id === 'png')).toBe(true);
    expect(registry.formats.some((item) => item.id === 'wav' && item.flags.includes('E'))).toBe(true);
    expect(registry.filters.length).toBeGreaterThan(100);
    for (const [name, args, kind] of [
      ['test.png', ['-frames:v', '1', '-update', '1'], 'image'],
      ['test.mp4', ['-t', '1', '-c:v', 'mpeg4'], 'video'],
    ] as const) {
      const target = path.join(directory, name);
      await runProcess(ffmpeg, [
        '-v',
        'error',
        '-f',
        'lavfi',
        '-i',
        'testsrc2=size=64x64:rate=5',
        ...args,
        target,
      ]);
      const asset = await inspectFile(target, probe);
      expect(asset.status).toBe('ready');
      expect(asset.kind).toBe(kind);
      expect(asset.probe?.streams[0].width).toBe(64);
    }
  });
});
