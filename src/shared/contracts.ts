import type {
  ComparisonRequest,
  ComparisonResult,
  ComparisonRegionRequest,
  ComparisonRegion,
} from './comparison';
import type { ExperimentRequest, ExperimentReport } from './experiments';
import type { JpegExample } from './jpeg-blocks';
export type MediaKind = 'image' | 'audio' | 'video' | 'unknown';
export type Json = null | boolean | number | string | Json[] | { [key: string]: Json };
export interface Asset {
  id: string;
  path: string;
  name: string;
  bytes: number;
  modified: string;
  kind: MediaKind;
  status: 'ready' | 'error' | 'uninspected';
  error?: string;
  probe?: { streams: Record<string, Json>[]; format: Record<string, Json>; chapters: Json[] };
  previewUrl?: string;
  duration?: number;
}
export interface Capability {
  id: string;
  label: string;
  kind: 'video' | 'audio' | 'subtitle' | 'other';
  flags: string;
}
export interface ToolInfo {
  id: 'ffmpeg' | 'ffprobe';
  available: boolean;
  path?: string;
  version?: string;
  error?: string;
}
export interface Registry {
  tools: ToolInfo[];
  encoders: Capability[];
  decoders: Capability[];
  formats: Capability[];
  filters: Capability[];
  diagnostics: string[];
  scannedAt: string;
}
export type OptionType =
  'boolean' | 'integer' | 'number' | 'rational' | 'enum' | 'string' | 'path' | 'flags' | 'list';
export interface OptionSchema {
  id: string;
  label: string;
  description: string;
  type: OptionType;
  origin: string;
  default: string | number | boolean;
  min?: number;
  max?: number;
  choices?: { value: string; label: string }[];
  unit?: string;
  category: string;
  complexity: 'basic' | 'expert';
  state: 'available' | 'disabled' | 'incompatible' | 'unavailable';
  requires?: string[];
}
export interface OperationSchema {
  id: string;
  label: string;
  kind: MediaKind;
  encoder: string;
  muxer: string;
  extension: string;
  description: string;
  options: OptionSchema[];
}
export interface OperationRequest {
  assetId: string;
  operationId: string;
  values: Record<string, string | number | boolean>;
}
export interface Task {
  id: string;
  name: string;
  state: 'running' | 'completed' | 'failed' | 'cancelled';
  progress?: number;
  startedAt: string;
  elapsedMs?: number;
  output?: string;
  command: string;
  log: string;
  error?: string;
  outputBytes?: number;
}
export interface Snapshot {
  assets: Asset[];
  registry: Registry;
  tasks: Task[];
  operations: OperationSchema[];
  experiments: ExperimentReport[];
}
export interface WaveformBucket {
  samples: number;
  peaks: [number, number][];
}
export interface WaveformData {
  engine: 'ffmpeg';
  sampleRate: number;
  sourceChannels: number;
  channels: number;
  sampleCount: number;
  duration: number;
  buckets: WaveformBucket[];
}
export interface Bridge {
  snapshot(): Promise<Snapshot>;
  importFiles(): Promise<Asset[]>;
  reinspect(id: string): Promise<Asset>;
  removeAsset(id: string): Promise<void>;
  scanTools(): Promise<Registry>;
  configureTools(): Promise<Registry | null>;
  preview(request: OperationRequest): Promise<string>;
  run(request: OperationRequest): Promise<Task | null>;
  cancel(id: string): Promise<void>;
  exportMetadata(id: string): Promise<boolean>;
  waveform(id: string, requestId: string): Promise<WaveformData>;
  cancelWaveform(requestId: string): Promise<void>;
  compareImages(request: ComparisonRequest): Promise<ComparisonResult>;
  cancelComparison(requestId: string): Promise<void>;
  exportComparison(id: string): Promise<boolean>;
  comparisonRegion(request: ComparisonRegionRequest): Promise<ComparisonRegion>;
  exportComparisonRegion(request: ComparisonRegionRequest): Promise<boolean>;
  startExperiment(request: ExperimentRequest): Promise<ExperimentReport | null>;
  prepareJpegExperiment(example: JpegExample): Promise<Asset>;
  cancelExperiment(id: string): Promise<void>;
  exportExperiment(id: string, format: 'json' | 'csv'): Promise<boolean>;
  onChanged(callback: () => void): () => void;
  onImportRequested(callback: () => void): () => void;
}
declare global {
  interface Window {
    engineer: Bridge;
  }
}
