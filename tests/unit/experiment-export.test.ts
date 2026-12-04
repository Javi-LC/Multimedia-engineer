import { describe, expect, it } from 'vitest';
import type { ExperimentReport } from '../../src/shared/experiments';
import type { ComparisonReport } from '../../src/shared/comparison';
import { experimentCsv } from '../../src/main/storage/experiment-export';

/** Small CSV reader for independent field/row assertions, including embedded quotes and newlines. */
function csvRows(csv: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [],
    value = '',
    quoted = false;
  csv = csv.replace(/^\uFEFF/, '');
  for (let i = 0; i < csv.length; i++) {
    const char = csv[i];
    if (char === '"') {
      if (quoted && csv[i + 1] === '"') {
        value += '"';
        i++;
      } else quoted = !quoted;
    } else if (char === ',' && !quoted) {
      row.push(value);
      value = '';
    } else if (char === '\r' && csv[i + 1] === '\n' && !quoted) {
      row.push(value);
      rows.push(row);
      row = [];
      value = '';
      i++;
    } else value += char;
  }
  return rows;
}

const report = (): ExperimentReport => ({
  schemaVersion: 1,
  id: 'experiment',
  state: 'failed',
  startedAt: '2026-11-09T00:00:00Z',
  referenceId: 'reference',
  referenceName: '=HYPERLINK("untrusted")',
  directory: 'C:\\output',
  referenceIdentity: { sha256: 'abc', bytes: 100, modified: '2026-11-09T00:00:00Z' },
  engine: { path: 'ffmpeg', version: 'observed version' },
  probeEngine: { path: 'ffprobe', version: 'observed probe version' },
  environment: { platform: 'win32', arch: 'x64', node: 'test', applicationVersion: 'test' },
  warnings: ['Scope RGB8'],
  cases: [
    {
      id: 'case',
      label: 'JPEG',
      operationId: 'image-jpeg',
      encoder: 'mjpeg',
      values: { quality: 4 },
      state: 'failed',
      error: 'Error with "quotes", commas\nand newline',
      log: '@formula',
    },
  ],
});

describe('research CSV export', () => {
  it('preserves quoted fields and failure status without manufacturing missing measurements', () => {
    const rows = csvRows(experimentCsv(report()));
    expect(rows).toHaveLength(2);
    expect(rows[0]).toHaveLength(rows[1].length);
    const values = Object.fromEntries(rows[0].map((key, i) => [key, rows[1][i]]));
    expect(values.reference_name).toBe('\'=HYPERLINK("untrusted")');
    expect(values.error).toBe('Error with "quotes", commas\nand newline');
    expect(values.log).toBe("'@formula");
    expect(values.case_state).toBe('failed');
    expect(values.reference_sha256).toBe('abc');
    expect(values.reference_bytes).toBe('100');
    expect(values.parameters_json).toBe('{"quality":4}');
    for (const field of ['mse_rgb8', 'mae_rgb8', 'psnr_db', 'candidate_bytes', 'encode_wall_ms'])
      expect(values[field]).toBe('');
  });

  it('represents measured infinite PSNR explicitly and preserves numeric negative reductions', () => {
    const input = report();
    const source = {
      assetId: 'ref',
      name: 'ref',
      bytes: 100,
      modified: '',
      sha256: 'a',
      width: 2,
      height: 2,
      codec: 'png',
      pixelFormat: 'rgb24',
      colorSpace: 'unknown',
      colorRange: 'unknown',
      colorTransfer: 'unknown',
      colorPrimaries: 'unknown',
    };
    const comparison: ComparisonReport = {
      schemaVersion: 1,
      id: 'comparison',
      createdAt: '',
      engine: input.engine,
      reference: source,
      candidate: { ...source, assetId: 'candidate', bytes: 200, sha256: 'b' },
      metrics: {
        mse: 0,
        mae: 0,
        psnrDb: null,
        maxAbsoluteError: 0,
        changedPixels: 0,
        totalPixels: 4,
        channels: [],
      },
      storage: { ratio: 0.5, reductionPercent: -100, candidateBitsPerPixel: 400 },
      method: {
        domain: 'rgb24',
        peak: 255,
        frame: 0,
        description: '',
        warnings: [],
        commands: [
          ['-i', 'a'],
          ['-i', 'b'],
        ],
      },
    };
    input.cases[0] = { ...input.cases[0], state: 'completed', comparison, encodeMs: 12.34 };
    const rows = csvRows(experimentCsv(input));
    const values = Object.fromEntries(rows[0].map((key, i) => [key, rows[1][i]]));
    expect(values.psnr_db).toBe('Infinity');
    expect(values.mse_rgb8).toBe('0');
    expect(values.reduction_percent).toBe('-100');
    expect(values.encode_wall_ms).toBe('12.34');
    expect(values.domain).toBe('rgb24');
    expect(values.ffprobe_version).toBe('observed probe version');
    expect(JSON.parse(values.decode_arguments_json)).toEqual(comparison.method.commands);
  });
});
