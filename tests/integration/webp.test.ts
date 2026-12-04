import { afterAll, beforeAll, expect, it } from 'vitest';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import type { Registry } from '../../src/shared/contracts';
import { inspectFile } from '../../src/main/adapters/ffprobe';
import { discoverTools, localToolDirectories } from '../../src/main/capabilities/registry';
import { runProcess } from '../../src/main/execution/process';
import { TaskRunner } from '../../src/main/execution/tasks';
import { availableOperations, validateOperation } from '../../src/main/operations/schemas';

let directory: string;
let registry: Registry;
beforeAll(async () => {
  directory = await mkdtemp(path.join(os.tmpdir(), 'me-webp-'));
  registry = await discoverTools(await localToolDirectories(process.cwd()));
});
afterAll(async () => {
  await rm(directory, { recursive: true, force: true });
});

it('encodes WebP modes and proves lossless RGB identity on an opaque generated pattern', async (context) => {
  const ffmpeg = registry.tools.find((tool) => tool.id === 'ffmpeg' && tool.available)?.path;
  const ffprobe = registry.tools.find((tool) => tool.id === 'ffprobe' && tool.available)?.path;
  const operations = availableOperations(registry);
  if (!ffmpeg || !ffprobe || !operations.some((operation) => operation.id === 'image-webp-lossless'))
    return context.skip('FFmpeg/FFprobe with libwebp encoder and webp muxer required');
  const source = path.join(directory, 'patrón RGB.png');
  await runProcess(ffmpeg, [
    '-v',
    'error',
    '-f',
    'lavfi',
    '-i',
    'testsrc=size=96x64',
    '-frames:v',
    '1',
    '-update',
    '1',
    source,
  ]);
  const asset = await inspectFile(source, ffprobe);
  const decode = async (input: string, name: string) => {
    const raw = path.join(directory, name);
    await runProcess(ffmpeg, [
      '-v',
      'error',
      '-i',
      input,
      '-frames:v',
      '1',
      '-pix_fmt',
      'rgb24',
      '-c:v',
      'rawvideo',
      '-f',
      'rawvideo',
      raw,
    ]);
    return readFile(raw);
  };
  const original = await decode(source, 'reference.rgb');
  const runner = new TaskRunner(
    () => {},
    path.join(directory, 'history'),
    async () => {},
  );
  for (const mode of ['lossless', 'lossy']) {
    const { schema, values } = validateOperation(
      { assetId: asset.id, operationId: `image-webp-${mode}`, values: {} },
      asset,
      operations,
    );
    const output = path.join(directory, `${mode}.webp`);
    const task = runner.start(ffmpeg, 'webp integration', asset, schema, values, output);
    await runner.wait();
    expect(task.state, task.error).toBe('completed');
    const inspected = await inspectFile(output, ffprobe);
    expect(inspected.kind).toBe('image');
    expect(inspected.probe?.streams[0].codec_name).toBe('webp');
    const decoded = await decode(output, `${mode}.rgb`);
    expect(decoded).toHaveLength(original.length);
    if (mode === 'lossless') expect(decoded).toEqual(original);
    else expect(decoded.equals(original)).toBe(false);
  }
});
