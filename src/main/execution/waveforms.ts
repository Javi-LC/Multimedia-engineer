import { stat } from 'node:fs/promises';
import type { Asset, Registry, WaveformData } from '../../shared/contracts';
import { analyzeWaveform } from '../adapters/waveform';

export class WaveformService {
  private readonly jobs = new Map<string, { controller: AbortController; promise: Promise<WaveformData> }>();
  private readonly cache = new Map<string, WaveformData>();

  request(asset: Asset, registry: Registry, requestId: string): Promise<WaveformData> {
    if (this.jobs.has(requestId)) return Promise.reject(new Error('Identificador de análisis duplicado'));
    if ([...this.jobs.values()].filter((job) => !job.controller.signal.aborted).length >= 4)
      return Promise.reject(new Error('Espera a que termine el análisis de audio anterior'));
    const controller = new AbortController();
    const promise = this.analyze(asset, registry, controller.signal).finally(() =>
      this.jobs.delete(requestId),
    );
    this.jobs.set(requestId, { controller, promise });
    return promise;
  }

  cancel(requestId: string) {
    this.jobs.get(requestId)?.controller.abort();
  }

  async shutdown() {
    for (const job of this.jobs.values()) job.controller.abort();
    await Promise.allSettled([...this.jobs.values()].map((job) => job.promise));
  }

  private async analyze(asset: Asset, registry: Registry, signal: AbortSignal) {
    const tool = registry.tools.find((tool) => tool.id === 'ffmpeg' && tool.available);
    if (!tool?.path)
      throw new Error(
        'FFmpeg no está disponible para calcular las ondas. Configura su carpeta en Motores y capacidades.',
      );
    const required = ['aformat', 'asetnsamples', 'astats', 'ametadata'];
    if (Number(asset.probe?.streams.find((item) => item.codec_type === 'audio')?.channels) > 2)
      required.push('pan');
    const missing = required.filter((id) => !registry.filters.some((filter) => filter.id === id));
    if (missing.length)
      throw new Error(`Esta compilación de FFmpeg no ofrece los filtros de análisis: ${missing.join(', ')}`);
    const file = await stat(asset.path);
    if (file.size !== asset.bytes || file.mtime.toISOString() !== asset.modified)
      throw new Error('El archivo ha cambiado. Vuelve a inspeccionarlo para calcular sus ondas.');
    if (signal.aborted) throw new Error('Análisis cancelado');
    const key = JSON.stringify([asset.path, file.size, file.mtimeMs, tool.path, tool.version]);
    const cached = this.cache.get(key);
    if (cached) return cached;
    const result = await analyzeWaveform(asset, tool.path, signal);
    if (signal.aborted) throw new Error('Análisis cancelado');
    this.cache.set(key, result);
    if (this.cache.size > 6) this.cache.delete(this.cache.keys().next().value!);
    return result;
  }
}
