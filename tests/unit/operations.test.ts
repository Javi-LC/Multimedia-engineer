import { describe, expect, it } from 'vitest';
import {
  availableOperations,
  buildArguments,
  declaredOperations,
  validateOperation,
} from '../../src/main/operations/schemas';
import type { Asset, Registry } from '../../src/shared/contracts';
const asset: Asset = {
  id: '12345678-1234-4234-8234-123456789012',
  path: 'C:\\mis audios\\muestra & audio.wav',
  name: 'test.wav',
  kind: 'audio',
  status: 'ready',
  bytes: 44,
  modified: 'now',
};
const request = { assetId: asset.id, operationId: 'audio-flac', values: {} };
describe('operation contracts', () => {
  it('normalizes defaults and emits an argument array', () => {
    const value = validateOperation(request, asset, declaredOperations);
    expect(value.values).toEqual({ compression: 5, sampleRate: 'source', stripMetadata: false });
    const args = buildArguments(asset, value.schema, value.values, 'C:\\out.flac');
    expect(args[args.indexOf('-i') + 1]).toBe(asset.path);
    expect(args).not.toContain('-ar');
    expect(args).toContain('-n');
  });
  it('rejects unknown keys, wrong types, out of range values and injection', () => {
    for (const values of [
      { compression: 13 },
      { compression: 1.5 },
      { compression: '5' },
      { evil: '-y' },
      { sampleRate: '48000 -y' },
      { stripMetadata: 'yes' },
    ])
      expect(() => validateOperation({ ...request, values }, asset, declaredOperations)).toThrow();
  });
  it('rejects incompatible media and unavailable operations', () => {
    expect(() =>
      validateOperation({ ...request, operationId: 'image-png' }, asset, declaredOperations),
    ).toThrow('compatible');
    expect(() => validateOperation(request, asset, [])).toThrow('disponible');
  });
  it('gates operations on both encoder and muxer', () => {
    const registry: Registry = {
      tools: [{ id: 'ffmpeg', available: true }],
      encoders: [{ id: 'flac', label: '', kind: 'audio', flags: '' }],
      decoders: [],
      formats: [],
      filters: [],
      diagnostics: [],
      scannedAt: '',
    };
    expect(availableOperations(registry)).toEqual([]);
    registry.formats.push({ id: 'flac', flags: 'DE', label: '', kind: 'other' });
    expect(availableOperations(registry).map((item) => item.id)).toEqual(['audio-flac']);
  });
  it('separates WebP lossless effort from lossy quality and gates the WebP muxer', () => {
    const image: Asset = { ...asset, kind: 'image' };
    const registry: Registry = {
      tools: [{ id: 'ffmpeg', available: true }],
      encoders: [{ id: 'libwebp', label: '', kind: 'video', flags: '' }],
      decoders: [],
      formats: [],
      filters: [],
      diagnostics: [],
      scannedAt: '',
    };
    expect(availableOperations(registry)).toEqual([]);
    registry.formats.push({ id: 'webp', flags: ' E', label: '', kind: 'other' });
    const operations = availableOperations(registry);
    expect(operations.map((item) => item.id)).toEqual(['image-webp-lossy', 'image-webp-lossless']);
    for (const lossless of [false, true]) {
      const operationId = `image-webp-${lossless ? 'lossless' : 'lossy'}`;
      const normalized = validateOperation({ assetId: image.id, operationId, values: {} }, image, operations);
      const args = buildArguments(image, normalized.schema, normalized.values, 'new.webp');
      expect(args[args.indexOf('-lossless') + 1]).toBe(lossless ? '1' : '0');
      expect(args[args.indexOf('-pix_fmt') + 1]).toBe(lossless ? 'bgra' : 'yuv420p');
      expect(args[args.indexOf('-quality') + 1]).toBe(lossless ? '100' : '75');
    }
    expect(() =>
      validateOperation(
        { assetId: image.id, operationId: 'image-webp-lossy', values: { quality: 101 } },
        image,
        operations,
      ),
    ).toThrow('rango');
    expect(() =>
      validateOperation(
        { assetId: image.id, operationId: 'image-webp-lossless', values: { quality: 75 } },
        image,
        operations,
      ),
    ).toThrow('desconocida');
  });
});
