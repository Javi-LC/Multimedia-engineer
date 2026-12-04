import { describe, expect, it } from 'vitest';
import { randomUUID } from 'node:crypto';
import { measureRgb, sampleRgb } from '../../src/main/adapters/image-comparison';
import { ComparisonService } from '../../src/main/execution/comparisons';
import { comparisonRequestSchema } from '../../src/shared/comparison';
import type { Asset, Registry } from '../../src/shared/contracts';

describe('RGB24 measurement', () => {
  it('computes analytical global and channel errors without averaging PSNR in dB', async () => {
    const result = await measureRgb(
      Uint8Array.from([0, 10, 20, 30, 40, 50]),
      Uint8Array.from([0, 10, 20, 33, 44, 50]),
    );
    expect(result.totalPixels).toBe(2);
    expect(result.changedPixels).toBe(1);
    expect(result.mse).toBe(25 / 6);
    expect(result.mae).toBe(7 / 6);
    expect(result.maxAbsoluteError).toBe(4);
    expect(result.psnrDb).toBeCloseTo(10 * Math.log10(255 ** 2 / (25 / 6)), 12);
    expect(result.channels.map((row) => row.mse)).toEqual([4.5, 8, 0]);
    expect(result.channels.map((row) => row.mae)).toEqual([1.5, 2, 0]);
    expect(result.channels[2].psnrDb).toBeNull();
  });

  it('represents exact equality as JSON-safe infinity and the maximum possible error as 0 dB', async () => {
    const black = Uint8Array.from([0, 0, 0]);
    const exact = await measureRgb(black, black);
    expect(exact).toMatchObject({ mse: 0, mae: 0, psnrDb: null, changedPixels: 0 });
    expect(JSON.parse(JSON.stringify(exact)).psnrDb).toBeNull();
    const opposite = await measureRgb(black, Uint8Array.from([255, 255, 255]));
    expect(opposite).toMatchObject({ mse: 65025, mae: 255, psnrDb: 0, maxAbsoluteError: 255 });
  });

  it('rejects incomplete, empty or unequal RGB buffers and honors cancellation', async () => {
    await expect(measureRgb(new Uint8Array(), new Uint8Array())).rejects.toThrow('RGB');
    await expect(measureRgb(new Uint8Array(3), new Uint8Array(6))).rejects.toThrow('RGB');
    await expect(measureRgb(new Uint8Array(2), new Uint8Array(2))).rejects.toThrow('RGB');
    const controller = new AbortController();
    const pending = measureRgb(new Uint8Array(3 * 300_000), new Uint8Array(3 * 300_000), controller.signal);
    controller.abort();
    await expect(pending).rejects.toThrow('cancelado');
  });

  it('samples the same native coordinates for both previews', () => {
    const pixels = Uint8Array.from([
      1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19, 20, 21, 22, 23, 24,
    ]);
    expect([...Buffer.from(sampleRgb(pixels, 4, 2, 2, 1), 'base64')]).toEqual([16, 17, 18, 22, 23, 24]);
  });
});

describe('comparison service boundary', () => {
  const asset = {} as Asset;
  const registry: Registry = {
    tools: [],
    encoders: [],
    decoders: [],
    formats: [],
    filters: [],
    diagnostics: [],
    scannedAt: '',
  };
  it('diagnoses unavailable tools and exact missing build capabilities before touching files', async () => {
    const service = new ComparisonService();
    await expect(service.request(asset, asset, registry, randomUUID())).rejects.toThrow(
      'FFmpeg no está disponible',
    );
    await expect(
      service.request(
        asset,
        asset,
        {
          ...registry,
          tools: [{ id: 'ffmpeg', available: true, path: 'ffmpeg' }],
        },
        randomUUID(),
      ),
    ).rejects.toThrow('encoder rawvideo, muxer rawvideo, filtro format, filtro scale');
    expect(() => service.report(randomUUID())).toThrow('Repite la comparación');
    await service.shutdown();
  });

  it('accepts IDs only and rejects additional renderer parameters', () => {
    const request = { referenceId: randomUUID(), candidateId: randomUUID(), requestId: randomUUID() };
    expect(comparisonRequestSchema.parse(request)).toEqual(request);
    expect(() => comparisonRequestSchema.parse({ ...request, path: '/tmp/file' })).toThrow();
    expect(() => comparisonRequestSchema.parse({ ...request, referenceId: 'arbitrary/path' })).toThrow();
  });
});
