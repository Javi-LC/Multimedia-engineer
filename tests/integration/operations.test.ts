import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { mkdtemp, readFile, readdir, rm, writeFile } from 'node:fs/promises';
import path from 'node:path';
import os from 'node:os';
import { createWave } from '../helpers/media';
import { inspectFile } from '../../src/main/adapters/ffprobe';
import { discoverTools, localToolDirectories } from '../../src/main/capabilities/registry';
import { availableOperations, validateOperation } from '../../src/main/operations/schemas';
import { TaskRunner } from '../../src/main/execution/tasks';
import { runProcess } from '../../src/main/execution/process';
import type { Asset, Registry } from '../../src/shared/contracts';
let directory: string, registry: Registry, wave: string, source: Asset;
beforeAll(async () => {
  directory = await mkdtemp(path.join(os.tmpdir(), 'me-operations-'));
  wave = await createWave(directory);
  registry = await discoverTools(await localToolDirectories(process.cwd()));
  source = await inspectFile(wave, registry.tools.find((tool) => tool.id === 'ffprobe')?.path);
});
afterAll(async () => {
  await rm(directory, { recursive: true, force: true });
});
describe('real processing', () => {
  it('encodes FLAC and round-trips PCM samples exactly', async (context) => {
    const ffmpeg = registry.tools.find((tool) => tool.id === 'ffmpeg')?.path;
    if (!ffmpeg || source.status !== 'ready') return context.skip('FFmpeg/FFprobe not installed');
    const { schema, values } = validateOperation(
      { assetId: source.id, operationId: 'audio-flac', values: {} },
      source,
      availableOperations(registry),
    );
    let imported = '';
    const runner = new TaskRunner(
      () => {},
      path.join(directory, 'history'),
      async (output) => {
        imported = output;
      },
    );
    const output = path.join(directory, 'salida con ñ.flac');
    const task = runner.start(ffmpeg, 'test', source, schema, values, output);
    await runner.wait();
    expect(task.state).toBe('completed');
    expect(task.outputBytes).toBeGreaterThan(0);
    expect(imported).toBe(output);
    const raw = path.join(directory, 'decoded.pcm');
    await runProcess(ffmpeg, ['-v', 'error', '-i', output, '-f', 's16le', '-c:a', 'pcm_s16le', raw]);
    expect(await readFile(raw)).toEqual((await readFile(wave)).subarray(44));
    expect((await readdir(directory)).some((name) => name.startsWith('.multimedia-engineer-'))).toBe(false);
    expect(await readdir(path.join(directory, 'history'))).toHaveLength(1);
  });
  it('refuses overwrite, source clobber and cleans up cancellation', async (context) => {
    const ffmpeg = registry.tools.find((tool) => tool.id === 'ffmpeg')?.path;
    if (!ffmpeg || source.status !== 'ready') return context.skip('FFmpeg/FFprobe not installed');
    const { schema, values } = validateOperation(
      { assetId: source.id, operationId: 'audio-flac', values: {} },
      source,
      availableOperations(registry),
    );
    const runner = new TaskRunner(
      () => {},
      path.join(directory, 'history'),
      async () => {},
    );
    const output = path.join(directory, 'existing.flac');
    await writeFile(output, 'keep me');
    expect(() => runner.start(ffmpeg, 'test', source, schema, values, source.path)).toThrow('original');
    const exists = runner.start(ffmpeg, 'test', source, schema, values, output);
    await runner.wait();
    expect(exists.state).toBe('failed');
    expect(await readFile(output, 'utf8')).toBe('keep me');
    const task = runner.start(ffmpeg, 'test', source, schema, values, path.join(directory, 'cancelled.flac'));
    runner.cancel(task.id);
    await runner.wait();
    expect(task.state).toBe('cancelled');
    expect(await readdir(directory)).not.toContain('cancelled.flac');
    expect((await readdir(directory)).some((name) => name.startsWith('.multimedia-engineer-'))).toBe(false);
  });
  it('converts image and video with their declared formats', async (context) => {
    const ffmpeg = registry.tools.find((tool) => tool.id === 'ffmpeg')?.path,
      ffprobe = registry.tools.find((tool) => tool.id === 'ffprobe')?.path;
    if (!ffmpeg || !ffprobe) return context.skip('FFmpeg/FFprobe not installed');
    const operations = availableOperations(registry);
    const runner = new TaskRunner(
      () => {},
      path.join(directory, 'history'),
      async () => {},
    );
    for (const [file, operationId, codec, options] of [
      ['input.png', 'image-jpeg', 'mjpeg', ['-frames:v', '1', '-update', '1']],
      ['input-png.png', 'image-png', 'png', ['-frames:v', '1', '-update', '1']],
      ['input.mp4', 'video-h264', 'h264', ['-t', '1', '-c:v', 'mpeg4']],
    ] as const) {
      if (!operations.some((item) => item.id === operationId)) {
        context.skip(`${operationId} unavailable`);
        return;
      }
      const input = path.join(directory, file);
      await runProcess(ffmpeg, [
        '-v',
        'error',
        '-f',
        'lavfi',
        '-i',
        'testsrc2=size=64x64:rate=5',
        ...options,
        input,
      ]);
      const asset = await inspectFile(input, ffprobe);
      const { schema, values } = validateOperation(
        { assetId: asset.id, operationId, values: {} },
        asset,
        operations,
      );
      const output = path.join(directory, `converted.${schema.extension}`);
      const task = runner.start(ffmpeg, 'test', asset, schema, values, output);
      await runner.wait();
      expect(task.state, task.error).toBe('completed');
      expect((await inspectFile(output, ffprobe)).probe?.streams[0].codec_name).toBe(codec);
    }
  });
  it('resamples WAV to 44100 Hz and 16-bit PCM', async (context) => {
    const ffmpeg = registry.tools.find((tool) => tool.id === 'ffmpeg')?.path,
      ffprobe = registry.tools.find((tool) => tool.id === 'ffprobe')?.path;
    if (!ffmpeg || !ffprobe) return context.skip('FFmpeg/FFprobe not installed');
    const { schema, values } = validateOperation(
      { assetId: source.id, operationId: 'audio-wav', values: { sampleRate: '44100' } },
      source,
      availableOperations(registry),
    );
    const runner = new TaskRunner(
      () => {},
      path.join(directory, 'history'),
      async () => {},
    );
    const output = path.join(directory, 'resampled.wav');
    const task = runner.start(ffmpeg, 'test', source, schema, values, output);
    await runner.wait();
    expect(task.state, task.error).toBe('completed');
    const asset = await inspectFile(output, ffprobe);
    expect(asset.probe?.streams[0].sample_rate).toBe('44100');
    expect(asset.probe?.streams[0].bits_per_sample).toBe(16);
    expect(asset.duration).toBeCloseTo(3, 3);
  });
});
