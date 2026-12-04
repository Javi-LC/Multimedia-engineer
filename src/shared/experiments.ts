import { z } from 'zod';
import type { ComparisonReport } from './comparison';
import type { OperationRequest } from './contracts';

export const MAX_EXPERIMENT_CASES = 24;
export const experimentRequestSchema = z
  .object({
    referenceId: z.string().uuid(),
    cases: z
      .array(
        z
          .object({
            operationId: z.string().min(1).max(80),
            values: z.record(
              z.string().max(80),
              z.union([z.number().finite(), z.boolean(), z.string().max(1024)]),
            ),
          })
          .strict(),
      )
      .min(1)
      .max(MAX_EXPERIMENT_CASES),
  })
  .strict();
export type ExperimentRequest = z.infer<typeof experimentRequestSchema>;

export interface ExperimentCase {
  id: string;
  label: string;
  operationId: string;
  encoder: string;
  values: OperationRequest['values'];
  state: 'queued' | 'encoding' | 'measuring' | 'completed' | 'failed' | 'cancelled';
  /** Wall time of the encoder process, including startup and file I/O; excludes analysis. */
  encodeMs?: number;
  command?: string[];
  log?: string;
  outputPath?: string;
  comparison?: ComparisonReport;
  error?: string;
}

export interface ExperimentReport {
  schemaVersion: 1;
  id: string;
  state: 'running' | 'completed' | 'failed' | 'cancelled';
  startedAt: string;
  finishedAt?: string;
  referenceId: string;
  referenceName: string;
  referenceIdentity?: { sha256: string; bytes: number; modified: string };
  directory: string;
  engine: { path: string; version: string };
  probeEngine?: { path: string; version: string };
  environment: {
    platform: string;
    arch: string;
    node: string;
    electron?: string;
    applicationVersion: string;
  };
  warnings: string[];
  cases: ExperimentCase[];
  error?: string;
  storageError?: string;
}

/** Deliberately no inferred range or cross-codec quality scale. Explicit integer points only. */
export function parseSweepValues(text: string, min: number, max: number): number[] {
  const parts = text.split(/[,;\s]+/).filter(Boolean);
  if (!parts.length || parts.length > MAX_EXPERIMENT_CASES)
    throw new Error(`Indica entre 1 y ${MAX_EXPERIMENT_CASES} valores separados por comas.`);
  const values = parts.map((part) => {
    if (!/^-?\d+$/.test(part)) throw new Error('El barrido admite solo valores enteros explícitos.');
    const value = Number(part);
    if (!Number.isSafeInteger(value) || value < min || value > max)
      throw new Error(`Cada valor debe estar entre ${min} y ${max}.`);
    return value;
  });
  if (new Set(values).size !== values.length) throw new Error('No repitas valores en la misma serie.');
  return values;
}
