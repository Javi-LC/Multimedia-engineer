import { z } from 'zod';

export const comparisonRequestSchema = z
  .object({
    referenceId: z.string().uuid(),
    candidateId: z.string().uuid(),
    requestId: z.string().uuid(),
  })
  .strict();
export type ComparisonRequest = z.infer<typeof comparisonRequestSchema>;

export const comparisonRegionRequestSchema = z
  .object({
    comparisonId: z.string().uuid(),
    x: z.number().int().min(0),
    y: z.number().int().min(0),
    width: z.number().int().min(1).max(128),
    height: z.number().int().min(1).max(128),
  })
  .strict();
export type ComparisonRegionRequest = z.infer<typeof comparisonRegionRequestSchema>;

export interface ComparisonRegion {
  comparisonId: string;
  region: { x: number; y: number; width: number; height: number };
  domain: 'rgb24';
  peak: 255;
  referenceRgb: string;
  candidateRgb: string;
  metrics: ComparisonMetrics;
}

export interface ComparisonSource {
  assetId: string;
  name: string;
  bytes: number;
  modified: string;
  sha256: string;
  width: number;
  height: number;
  codec: string;
  pixelFormat: string;
  colorSpace: string;
  colorRange: string;
  colorTransfer: string;
  colorPrimaries: string;
}

export interface ChannelError {
  channel: 'R' | 'G' | 'B';
  mse: number;
  mae: number;
  psnrDb: number | null;
  maxAbsoluteError: number;
}

export interface ComparisonMetrics {
  mse: number;
  mae: number;
  /** null denotes positive infinity for exactly identical decoded RGB samples. */
  psnrDb: number | null;
  maxAbsoluteError: number;
  changedPixels: number;
  totalPixels: number;
  channels: ChannelError[];
}

export interface ComparisonReport {
  schemaVersion: 1;
  id: string;
  createdAt: string;
  engine: { path: string; version: string };
  reference: ComparisonSource;
  candidate: ComparisonSource;
  metrics: ComparisonMetrics;
  storage: {
    ratio: number;
    reductionPercent: number;
    candidateBitsPerPixel: number;
  };
  method: {
    domain: 'rgb24';
    peak: 255;
    frame: 0;
    description: string;
    warnings: string[];
    commands: string[][];
  };
}

export interface ComparisonResult extends ComparisonReport {
  /** Nearest-neighbour samples for display only; metrics use all native pixels. */
  preview: {
    width: number;
    height: number;
    referenceRgb: string;
    candidateRgb: string;
  };
}
