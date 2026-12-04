import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createHash, randomUUID } from 'node:crypto';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import path from 'node:path';
import os from 'node:os';
import type { Asset, Registry } from '../../src/shared/contracts';
import { discoverTools, localToolDirectories } from '../../src/main/capabilities/registry';
import { inspectFile } from '../../src/main/adapters/ffprobe';
import { compareImagePixels } from '../../src/main/adapters/image-comparison';
import { ComparisonService } from '../../src/main/execution/comparisons';
import { runProcess } from '../../src/main/execution/process';

let directory: string, registry: Registry, source: Asset, jpeg: Asset, smaller: Asset;
let originalRgb: Buffer;
beforeAll(async () => {
  directory = await mkdtemp(path.join(os.tmpdir(), 'me-comparison-'));
  registry = await discoverTools(await localToolDirectories(process.cwd()));
  const ffmpeg = registry.tools.find((tool) => tool.id === 'ffmpeg' && tool.available)?.path;
  const ffprobe = registry.tools.find((tool) => tool.id === 'ffprobe' && tool.available)?.path;
  if (!ffmpeg || !ffprobe) return;
  originalRgb = Buffer.alloc(64 * 48 * 3);
  for (let y = 0; y < 48; y++)
    for (let x = 0; x < 64; x++) {
      const i = (y * 64 + x) * 3;
      originalRgb[i] = x * 4;
      originalRgb[i + 1] = y * 5;
      originalRgb[i + 2] = (x + y) % 2 ? 255 : 0;
    }
  const ppm = path.join(directory, 'generated.ppm');
  await writeFile(ppm, Buffer.concat([Buffer.from('P6\n64 48\n255\n'), originalRgb]));
  const png = path.join(directory, 'patrón original.png');
  await runProcess(ffmpeg, ['-v', 'error', '-i', ppm, '-frames:v', '1', '-update', '1', png]);
  const compressed = path.join(directory, 'patrón comprimido.jpg');
  await runProcess(ffmpeg, [
    '-v',
    'error',
    '-i',
    png,
    '-frames:v',
    '1',
    '-c:v',
    'mjpeg',
    '-q:v',
    '20',
    '-pix_fmt',
    'yuvj420p',
    '-update',
    '1',
    compressed,
  ]);
  const small = path.join(directory, 'small.png');
  await runProcess(ffmpeg, [
    '-v',
    'error',
    '-i',
    png,
    '-vf',
    'scale=32:24',
    '-frames:v',
    '1',
    '-update',
    '1',
    small,
  ]);
  [source, jpeg, smaller] = await Promise.all(
    [png, compressed, small].map((file) => inspectFile(file, ffprobe)),
  );
});
afterAll(async () => {
  await rm(directory, { recursive: true, force: true });
});

describe('real image comparisons', () => {
  it('decodes the full native RGB frame exactly and retains an independently verifiable report', async (context) => {
    if (!source) return context.skip('FFmpeg/FFprobe not installed; real image comparison not verified');
    const service = new ComparisonService();
    const result = await service.request(source, source, registry, randomUUID());
    expect(result.metrics).toMatchObject({
      mse: 0,
      mae: 0,
      psnrDb: null,
      changedPixels: 0,
      totalPixels: 64 * 48,
    });
    expect(result.storage).toEqual({
      ratio: 1,
      reductionPercent: 0,
      candidateBitsPerPixel: (8 * source.bytes) / (64 * 48),
    });
    expect(Buffer.from(result.preview.referenceRgb, 'base64')).toEqual(originalRgb);
    expect(result.preview.candidateRgb).toBe(result.preview.referenceRgb);
    expect(result.reference.sha256).toBe(
      createHash('sha256')
        .update(await readFile(source.path))
        .digest('hex'),
    );
    expect(result.engine.version).toMatch(/^ffmpeg version/);
    expect(result.method.commands).toHaveLength(2);
    expect(result.method.commands[0]).toContain('-noautorotate');
    expect(result.method.commands[0]).toContain('-max_pixels');
    expect(result.method.commands[0]).toContain('16777216');
    expect(result.method.warnings.join('\n')).toMatch(/ICC/);
    expect(service.report(result.id)).not.toHaveProperty('preview');
    expect(service.report(result.id).metrics).toEqual(result.metrics);
    await service.shutdown();
  });

  it('measures JPEG errors using every RGB sample rather than encoded bytes', async (context) => {
    if (!source) return context.skip('FFmpeg/FFprobe not installed; real image comparison not verified');
    const service = new ComparisonService();
    const result = await service.request(source, jpeg, registry, randomUUID());
    const decoded = Buffer.from(result.preview.candidateRgb, 'base64');
    let squared = 0,
      absolute = 0,
      maximum = 0,
      changed = 0;
    for (let pixel = 0; pixel < originalRgb.length; pixel += 3) {
      let differs = false;
      for (let channel = 0; channel < 3; channel++) {
        const delta = Math.abs(originalRgb[pixel + channel] - decoded[pixel + channel]);
        squared += delta ** 2;
        absolute += delta;
        maximum = Math.max(maximum, delta);
        differs ||= delta > 0;
      }
      if (differs) changed++;
    }
    expect(result.metrics.mse).toBe(squared / originalRgb.length);
    expect(result.metrics.mae).toBe(absolute / originalRgb.length);
    expect(result.metrics.maxAbsoluteError).toBe(maximum);
    expect(result.metrics.changedPixels).toBe(changed);
    expect(result.metrics.psnrDb).toBeGreaterThan(0);
    expect(result.metrics.psnrDb).toBeLessThan(100);
    expect(result.storage.ratio).toBe(source.bytes / jpeg.bytes);
    expect(result.storage.reductionPercent).toBe(100 * (1 - jpeg.bytes / source.bytes));
    await service.shutdown();
  });

  it('rejects mismatched geometry, stale inspection and oversized metadata without silently resizing', async (context) => {
    if (!source) return context.skip('FFmpeg/FFprobe not installed; real image comparison not verified');
    const service = new ComparisonService();
    await expect(service.request(source, smaller, registry, randomUUID())).rejects.toThrow(
      'mismas dimensiones nativas',
    );
    await expect(
      service.request({ ...source, bytes: source.bytes + 1 }, source, registry, randomUUID()),
    ).rejects.toThrow('ha cambiado');
    const huge = {
      ...source,
      probe: { ...source.probe!, streams: [{ ...source.probe!.streams[0], width: 16384, height: 16384 }] },
    };
    await expect(service.request(huge, huge, registry, randomUUID())).rejects.toThrow('16 777 216');
    await service.shutdown();
  });

  it('bounds the actual binary frame even if inspected dimensions understate its size', async (context) => {
    if (!source) return context.skip('FFmpeg/FFprobe not installed; real image comparison not verified');
    const underestimated = {
      ...source,
      probe: { ...source.probe!, streams: [{ ...source.probe!.streams[0], width: 32, height: 24 }] },
    };
    const engine = registry.tools.find((tool) => tool.id === 'ffmpeg')!;
    await expect(
      compareImagePixels(underestimated, underestimated, { path: engine.path!, version: engine.version! }),
    ).rejects.toThrow('supera las dimensiones');
  });

  it('cancels active analysis and frees the service for the next comparison', async (context) => {
    if (!source) return context.skip('FFmpeg/FFprobe not installed; real image comparison not verified');
    const service = new ComparisonService();
    const id = randomUUID();
    const pending = service.request(source, source, registry, id);
    await expect(service.request(source, source, registry, id)).rejects.toThrow('duplicado');
    await expect(service.request(source, source, registry, randomUUID())).rejects.toThrow('anterior');
    service.cancel(id);
    await expect(pending).rejects.toThrow('cancelado');
    expect((await service.request(source, source, registry, randomUUID())).metrics.mse).toBe(0);
    await service.shutdown();
  });
});
