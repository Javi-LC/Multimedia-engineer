import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { randomUUID } from 'node:crypto';
import { copyFile, mkdtemp, rm, writeFile } from 'node:fs/promises';
import path from 'node:path';
import os from 'node:os';
import type { Asset, Registry } from '../../src/shared/contracts';
import { comparisonRegionRequestSchema } from '../../src/shared/comparison';
import { inspectFile } from '../../src/main/adapters/ffprobe';
import { discoverTools, localToolDirectories } from '../../src/main/capabilities/registry';
import { ComparisonService } from '../../src/main/execution/comparisons';
import { runProcess } from '../../src/main/execution/process';

const width = 1024;
const height = 16;
let directory: string;
let registry: Registry;
let reference: Asset | undefined;
let candidate: Asset;
let original: Buffer;
let changed: Buffer;
let missing = 'FFmpeg/FFprobe are required for native-region validation';

const crop = (pixels: Buffer, x: number, y: number, w: number, h: number) => {
  const result: number[] = [];
  for (let row = y; row < y + h; row++)
    for (let column = x; column < x + w; column++)
      result.push(...pixels.subarray((row * width + column) * 3, (row * width + column + 1) * 3));
  return Buffer.from(result);
};

beforeAll(async () => {
  directory = await mkdtemp(path.join(os.tmpdir(), 'me-native-regions-'));
  registry = await discoverTools(await localToolDirectories(process.cwd()));
  const ffmpeg = registry.tools.find((tool) => tool.id === 'ffmpeg' && tool.available)?.path;
  const ffprobe = registry.tools.find((tool) => tool.id === 'ffprobe' && tool.available)?.path;
  if (!ffmpeg || !ffprobe) return;
  if (
    !['png', 'rawvideo'].every((id) => registry.encoders.some((row) => row.id === id)) ||
    !['image2', 'rawvideo'].every((id) =>
      registry.formats.some((row) => row.id === id && row.flags.includes('E')),
    ) ||
    !['scale', 'format'].every((id) => registry.filters.some((row) => row.id === id))
  ) {
    missing = 'The installed FFmpeg build lacks PNG/rawvideo/image2 or required comparison filters';
    return;
  }
  original = Buffer.alloc(width * height * 3);
  for (let y = 0; y < height; y++)
    for (let x = 0; x < width; x++) {
      const offset = (y * width + x) * 3;
      original[offset] = x % 256;
      original[offset + 1] = y * 11;
      original[offset + 2] = (x + 3 * y) % 256;
    }
  changed = Buffer.from(original);
  const altered = (4 * width + 1) * 3;
  changed[altered] += 4;
  changed[altered + 1] += 6;
  const assets: Asset[] = [];
  for (const [name, pixels] of [
    ['referencia — nativa', original],
    ['candidato — un píxel', changed],
  ] as const) {
    const ppm = path.join(directory, `${name}.ppm`);
    const png = path.join(directory, `${name}.png`);
    await writeFile(ppm, Buffer.concat([Buffer.from(`P6\n${width} ${height}\n255\n`), pixels]));
    await runProcess(ffmpeg, ['-v', 'error', '-i', ppm, '-frames:v', '1', '-update', '1', png]);
    assets.push(await inspectFile(png, ffprobe));
  }
  [reference, candidate] = assets;
});

afterAll(async () => {
  await rm(directory, { recursive: true, force: true });
});

describe('native comparison regions', () => {
  it('finds a native one-pixel error omitted by the reduced overview and measures the exact crop', async (context) => {
    if (!reference) return context.skip(missing);
    const service = new ComparisonService();
    try {
      const result = await service.request(reference, candidate, registry, randomUUID());
      expect(result.preview.width).toBe(768);
      expect(result.preview.referenceRgb).toBe(result.preview.candidateRgb);
      expect(result.metrics.changedPixels).toBe(1);
      expect(result.metrics.mse).toBe(52 / (3 * width * height));
      const region = await service.region({ comparisonId: result.id, x: 0, y: 3, width: 4, height: 3 });
      expect(region).toMatchObject({
        comparisonId: result.id,
        region: { x: 0, y: 3, width: 4, height: 3 },
        domain: 'rgb24',
        peak: 255,
      });
      expect(Buffer.from(region.referenceRgb, 'base64')).toEqual(crop(original, 0, 3, 4, 3));
      expect(Buffer.from(region.candidateRgb, 'base64')).toEqual(crop(changed, 0, 3, 4, 3));
      expect(region.metrics).toMatchObject({
        totalPixels: 12,
        changedPixels: 1,
        mse: 52 / 36,
        mae: 10 / 36,
        maxAbsoluteError: 6,
      });
      expect(region.metrics.psnrDb).toBeCloseTo(10 * Math.log10(255 ** 2 / (52 / 36)), 12);
      expect(region.metrics.channels.map((channel) => channel.mse)).toEqual([16 / 12, 36 / 12, 0]);
      const unaffected = await service.region({ comparisonId: result.id, x: 2, y: 3, width: 4, height: 3 });
      expect(unaffected.metrics).toMatchObject({
        mse: 0,
        mae: 0,
        psnrDb: null,
        changedPixels: 0,
        totalPixels: 12,
      });
      expect(service.report(result.id)).not.toHaveProperty('referenceRgb');
      expect(service.report(result.id)).not.toHaveProperty('preview');
    } finally {
      await service.shutdown();
    }
  });

  it('returns exact edge coordinates without clamping an out-of-bounds rectangle', async (context) => {
    if (!reference) return context.skip(missing);
    const service = new ComparisonService();
    try {
      const result = await service.request(reference, candidate, registry, randomUUID());
      const corner = await service.region({ comparisonId: result.id, x: 1023, y: 15, width: 1, height: 1 });
      expect([...Buffer.from(corner.referenceRgb, 'base64')]).toEqual([255, 165, 44]);
      expect(corner.metrics.totalPixels).toBe(1);
      const edge = await service.region({ comparisonId: result.id, x: 896, y: 0, width: 128, height: 16 });
      expect(Buffer.from(edge.referenceRgb, 'base64')).toEqual(crop(original, 896, 0, 128, 16));
      expect(edge.metrics).toMatchObject({ totalPixels: 128 * 16, mse: 0, psnrDb: null });
      for (const rectangle of [
        { x: 1023, y: 15, width: 2, height: 1 },
        { x: 1023, y: 15, width: 1, height: 2 },
        { x: 1024, y: 0, width: 1, height: 1 },
      ])
        await expect(service.region({ comparisonId: result.id, ...rectangle })).rejects.toThrow(
          'dentro de las dimensiones nativas',
        );
    } finally {
      await service.shutdown();
    }
  });

  it('keeps measured samples after files change and retires them when another analysis begins or on shutdown', async (context) => {
    if (!reference) return context.skip(missing);
    const service = new ComparisonService();
    const copied = path.join(directory, 'copia mutable.png');
    await copyFile(reference.path, copied);
    const temporaryReference = await inspectFile(
      copied,
      registry.tools.find((tool) => tool.id === 'ffprobe')?.path,
    );
    try {
      const first = await service.request(temporaryReference, candidate, registry, randomUUID());
      const selection = { comparisonId: first.id, x: 0, y: 3, width: 4, height: 3 };
      await writeFile(copied, 'changed after the recorded measurement');
      await rm(copied);
      expect(Buffer.from((await service.region(selection)).referenceRgb, 'base64')).toEqual(
        crop(original, 0, 3, 4, 3),
      );
      const pending = service.request(reference, reference, registry, randomUUID());
      await expect(service.region(selection)).rejects.toThrow('Repite la comparación');
      const second = await pending;
      expect(service.report(first.id).reference.sha256).toBe(first.reference.sha256);
      expect((await service.region({ ...selection, comparisonId: second.id })).metrics.mse).toBe(0);
      await service.shutdown();
      await expect(service.region({ ...selection, comparisonId: second.id })).rejects.toThrow(
        'Repite la comparación',
      );
    } finally {
      await service.shutdown();
    }
  });

  it('rejects unbounded, fractional and renderer-path requests before reading any samples', async () => {
    const valid = { comparisonId: randomUUID(), x: 0, y: 0, width: 16, height: 16 };
    expect(comparisonRegionRequestSchema.parse(valid)).toEqual(valid);
    const service = new ComparisonService();
    try {
      for (const request of [
        { ...valid, x: -1 },
        { ...valid, y: 0.5 },
        { ...valid, width: 0 },
        { ...valid, height: 129 },
        { ...valid, width: 1.25 },
        { ...valid, comparisonId: 'C:\\renderer.png' },
        { ...valid, path: 'C:\\renderer.png' },
        { ...valid, x: Infinity },
        { ...valid, y: NaN },
      ]) {
        expect(comparisonRegionRequestSchema.safeParse(request).success).toBe(false);
        await expect(service.region(request)).rejects.toThrow();
      }
      await expect(service.region(valid)).rejects.toThrow('Repite la comparación');
    } finally {
      await service.shutdown();
    }
  });
});
