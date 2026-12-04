import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createHash, randomUUID } from 'node:crypto';
import { writeFileSync } from 'node:fs';
import { copyFile, mkdtemp, readFile, readdir, rm, writeFile } from 'node:fs/promises';
import path from 'node:path';
import os from 'node:os';
import type { Asset, Registry } from '../../src/shared/contracts';
import type { ExperimentRequest } from '../../src/shared/experiments';
import { inspectFile } from '../../src/main/adapters/ffprobe';
import { discoverTools, localToolDirectories } from '../../src/main/capabilities/registry';
import { ExperimentService, validateExperiment } from '../../src/main/execution/experiments';
import { runProcess } from '../../src/main/execution/process';

let directory: string, registry: Registry, source: Asset;
const hash = (data: Buffer) => createHash('sha256').update(data).digest('hex');
const plan = (reference: Asset): ExperimentRequest => ({
  referenceId: reference.id,
  cases: [
    { operationId: 'image-png', values: { compression: 3, stripMetadata: true } },
    { operationId: 'image-jpeg', values: { quality: 4 } },
    { operationId: 'image-jpeg', values: { quality: 24 } },
  ],
});

beforeAll(async () => {
  directory = await mkdtemp(path.join(os.tmpdir(), 'me-experiments-'));
  registry = await discoverTools(await localToolDirectories(process.cwd()));
  const ffmpeg = registry.tools.find((tool) => tool.id === 'ffmpeg' && tool.available)?.path;
  const ffprobe = registry.tools.find((tool) => tool.id === 'ffprobe' && tool.available)?.path;
  if (!ffmpeg || !ffprobe) return;
  const rgb = Buffer.alloc(64 * 48 * 3);
  for (let y = 0; y < 48; y++)
    for (let x = 0; x < 64; x++) {
      const i = (y * 64 + x) * 3;
      rgb[i] = x * 4;
      rgb[i + 1] = y * 5;
      rgb[i + 2] = (x + y) % 2 ? 255 : 0;
    }
  const ppm = path.join(directory, 'patrón académico.ppm');
  await writeFile(ppm, Buffer.concat([Buffer.from('P6\n64 48\n255\n'), rgb]));
  const png = path.join(directory, 'referencia — RGB.png');
  await runProcess(ffmpeg, ['-v', 'error', '-i', ppm, '-frames:v', '1', '-update', '1', png]);
  source = await inspectFile(png, ffprobe);
});
afterAll(async () => {
  await rm(directory, { recursive: true, force: true });
});

describe('sequential image experiments with generated media', () => {
  it('measures real PNG and JPEG variants, imports matching IDs and durably saves provenance without previews', async (context) => {
    if (!source)
      return context.skip('FFmpeg/FFprobe not installed; actual experiment execution not verified');
    const imported: Asset[] = [];
    const states: string[][] = [];
    const service = new ExperimentService(
      () => {
        const current = service.reports[0];
        if (current) states.push(current.cases.map((item) => item.state));
      },
      async (asset) => {
        imported.push(asset);
      },
      'test-version',
    );
    const original = await readFile(source.path);
    const report = service.start(plan(source), source, registry, directory);
    expect(service.busy).toBe(true);
    expect(() => service.start(plan(source), source, registry, directory)).toThrow('ejecución');
    await service.wait();
    expect(service.busy).toBe(false);
    expect(report.state, report.error).toBe('completed');
    expect(report.finishedAt).toBeTruthy();
    expect(report.cases.map((item) => item.state)).toEqual(['completed', 'completed', 'completed']);
    expect(report.cases[0].comparison?.metrics).toMatchObject({
      mse: 0,
      psnrDb: null,
      changedPixels: 0,
      totalPixels: 64 * 48,
    });
    expect(report.cases[1].comparison!.metrics.mse).toBeGreaterThan(0);
    expect(report.cases[2].comparison!.metrics.mse).toBeGreaterThan(0);
    expect(imported).toHaveLength(3);
    expect(report.referenceIdentity?.sha256).toBe(hash(original));
    expect(report.probeEngine?.version).toMatch(/^ffprobe version/);
    expect(report.engine.version).toMatch(/^ffmpeg version/);
    expect(report.environment).toMatchObject({
      applicationVersion: 'test-version',
      platform: process.platform,
    });
    for (const [index, item] of report.cases.entries()) {
      expect(item.encodeMs).toBeGreaterThan(0);
      expect(item.values.stripMetadata).toBe(index === 0);
      expect(item.command).toContain('-noautorotate');
      expect(item.command).toContain('-max_pixels');
      expect(item.comparison).not.toHaveProperty('preview');
      expect(item.comparison!.candidate.assetId).toBe(imported[index].id);
      expect(item.comparison!.candidate.sha256).toBe(hash(await readFile(item.outputPath!)));
      expect(item.comparison!.reference.sha256).toBe(hash(original));
      expect(item.comparison!.storage.candidateBitsPerPixel).toBe(
        (8 * item.comparison!.candidate.bytes) / (64 * 48),
      );
    }
    expect(states.some((row) => row[0] === 'measuring' && row[1] === 'queued')).toBe(true);
    expect(
      states.every((row) => row.filter((state) => state === 'encoding' || state === 'measuring').length <= 1),
    ).toBe(true);
    expect(await readdir(report.directory)).toEqual(
      expect.arrayContaining(['report.json', '01-image-png.png', '02-image-jpeg.jpg', '03-image-jpeg.jpg']),
    );
    expect(await readdir(report.directory)).not.toContain('.staging');
    expect(JSON.parse(await readFile(path.join(report.directory, 'report.json'), 'utf8'))).toEqual(report);
    expect(await readFile(source.path)).toEqual(original);
    expect(service.report(report.id)).toBe(report);
    await service.shutdown();
  });

  it('cancels an active encoder and its queued cases, persists their status and leaves the service reusable', async (context) => {
    if (!source) return context.skip('FFmpeg/FFprobe not installed; experiment cancellation not verified');
    let cancelledOnce = false;
    const service = new ExperimentService(
      () => {
        const current = service.reports[0];
        if (!cancelledOnce && current?.cases[0].state === 'encoding') {
          cancelledOnce = true;
          // execute() synchronously spawns the child after this notification; abort at the next microtask.
          queueMicrotask(() => service.cancel(current.id));
        }
      },
      async () => {},
      'test',
    );
    const report = service.start(plan(source), source, registry, directory);
    await service.wait();
    expect(cancelledOnce).toBe(true);
    expect(report.state).toBe('cancelled');
    expect(report.cases.every((item) => item.state === 'cancelled' && !item.comparison)).toBe(true);
    expect(report.cases[0].command).toBeDefined();
    expect(report.cases[0].encodeMs).toBeGreaterThan(0);
    expect(report.cases[1].command).toBeUndefined();
    expect(await readdir(report.directory)).toEqual(['report.json']);
    expect(JSON.parse(await readFile(path.join(report.directory, 'report.json'), 'utf8')).state).toBe(
      'cancelled',
    );
    expect(service.busy).toBe(false);
    const next = service.start(
      { referenceId: source.id, cases: [{ operationId: 'image-png', values: {} }] },
      source,
      registry,
      directory,
    );
    await service.wait();
    expect(next.state, next.error).toBe('completed');
    expect(next.directory).not.toBe(report.directory);
    await service.shutdown();
  });

  it('does not overwrite a destination created during encoding and continues the remaining cases', async (context) => {
    if (!source) return context.skip('FFmpeg/FFprobe not installed; exclusive publication not verified');
    let collided = false;
    const service = new ExperimentService(
      () => {
        const report = service.reports[0];
        if (!collided && report?.cases[0].state === 'encoding') {
          collided = true;
          writeFileSync(path.join(report.directory, '01-image-png.png'), 'keep existing content', {
            flag: 'wx',
          });
        }
      },
      async () => {},
      'test',
    );
    const report = service.start(plan(source), source, registry, directory);
    await service.wait();
    expect(report.state).toBe('failed');
    expect(report.cases.map((item) => item.state)).toEqual(['failed', 'completed', 'completed']);
    expect(report.cases[0].comparison).toBeUndefined();
    expect(report.cases[0].error).toMatch(/EEXIST|exist/i);
    expect(await readFile(path.join(report.directory, '01-image-png.png'), 'utf8')).toBe(
      'keep existing content',
    );
    expect(await readdir(report.directory)).not.toContain('.staging');
    await service.shutdown();
  });

  it('stops the queue when its reference changes between completed cases', async (context) => {
    if (!source) return context.skip('FFmpeg/FFprobe not installed; reference mutation not verified');
    const copy = path.join(directory, 'mutable.png');
    await copyFile(source.path, copy);
    const mutable = await inspectFile(
      copy,
      registry.tools.find((tool) => tool.id === 'ffprobe')?.path,
      randomUUID(),
    );
    let imports = 0;
    const service = new ExperimentService(
      () => {},
      async () => {
        imports++;
        await writeFile(copy, 'reference changed during experiment');
      },
      'test',
    );
    const report = service.start(plan(mutable), mutable, registry, directory);
    await service.wait();
    expect(report.state).toBe('failed');
    expect(report.error).toContain('referencia ha cambiado');
    expect(report.cases.map((item) => item.state)).toEqual(['completed', 'failed', 'failed']);
    expect(imports).toBe(1);
    expect(report.cases[1].comparison).toBeUndefined();
    expect(report.cases[2].command).toBeUndefined();
    expect(await readdir(report.directory)).not.toContain('.staging');
    expect(JSON.parse(await readFile(path.join(report.directory, 'report.json'), 'utf8')).state).toBe(
      'failed',
    );
    await service.shutdown();
  });

  it('validates every case and measurement capability before creating a job', (context) => {
    if (!source)
      return context.skip('FFmpeg/FFprobe not installed; experiment capability preflight not verified');
    const service = new ExperimentService(
      () => {},
      async () => {},
      'test',
    );
    const invalid: ExperimentRequest = {
      ...plan(source),
      cases: [
        { operationId: 'image-png', values: {} },
        { operationId: 'image-jpeg', values: { quality: 999 } },
      ],
    };
    expect(() => service.start(invalid, source, registry, directory)).toThrow('rango');
    expect(service.reports).toHaveLength(0);
    expect(service.busy).toBe(false);
    expect(() => validateExperiment(plan(source), source, { ...registry, filters: [] })).toThrow('filtro');
    expect(() =>
      validateExperiment(plan(source), source, {
        ...registry,
        tools: registry.tools.filter((tool) => tool.id !== 'ffprobe'),
      }),
    ).toThrow('FFprobe');
    expect(() =>
      validateExperiment(
        { referenceId: source.id, cases: [{ operationId: 'audio-wav', values: {} }] },
        source,
        registry,
      ),
    ).toThrow('disponible');
    expect(() =>
      validateExperiment(
        {
          referenceId: source.id,
          cases: Array.from({ length: 25 }, () => ({ operationId: 'image-png', values: {} })),
        },
        source,
        registry,
      ),
    ).toThrow();
  });
});
