import type { Asset, Registry } from '../../shared/contracts';
import {
  comparisonRegionRequestSchema,
  type ComparisonRegion,
  type ComparisonReport,
  type ComparisonResult,
} from '../../shared/comparison';
import { compareImagePixels, measureRgb, type NativeComparisonPixels } from '../adapters/image-comparison';

/** One bounded image job, one native pair for the microscope, and lightweight reports for export. */
export class ComparisonService {
  private readonly jobs = new Map<
    string,
    { controller: AbortController; promise: Promise<ComparisonResult> }
  >();
  private readonly reports = new Map<string, ComparisonReport>();
  private native?: { id: string; pixels: NativeComparisonPixels };

  request(
    reference: Asset,
    candidate: Asset,
    registry: Registry,
    requestId: string,
  ): Promise<ComparisonResult> {
    if (this.jobs.has(requestId)) return Promise.reject(new Error('Identificador de comparación duplicado.'));
    if (this.jobs.size) return Promise.reject(new Error('Espera a que termine la comparación anterior.'));
    // Keep at most one native RGB pair (~96 MiB at the pixel limit); older reports stay lightweight.
    this.native = undefined;
    let captured: NativeComparisonPixels | undefined;
    const controller = new AbortController();
    // Bound hashing, both decodes and analysis together, including slow local/network-mounted disks.
    const timeout = setTimeout(() => controller.abort(), 120_000);
    const promise = this.analyze(reference, candidate, registry, controller.signal, (pixels) => {
      captured = pixels;
    })
      .then((result) => {
        const { preview: _preview, ...report } = result;
        this.reports.set(report.id, report);
        if (captured) this.native = { id: report.id, pixels: captured };
        if (this.reports.size > 8) this.reports.delete(this.reports.keys().next().value!);
        return result;
      })
      .finally(() => {
        clearTimeout(timeout);
        this.jobs.delete(requestId);
      });
    this.jobs.set(requestId, { controller, promise });
    return promise;
  }

  cancel(requestId: string) {
    this.jobs.get(requestId)?.controller.abort();
  }

  report(id: string): ComparisonReport {
    const report = this.reports.get(id);
    if (!report) throw new Error('El informe ya no está disponible. Repite la comparación para exportarlo.');
    return report;
  }

  async region(raw: unknown): Promise<ComparisonRegion> {
    const { comparisonId, x, y, width, height } = comparisonRegionRequestSchema.parse(raw);
    const cached = this.native;
    if (!cached || cached.id !== comparisonId)
      throw new Error(
        'Los píxeles nativos ya no están disponibles. Repite la comparación para usar la lupa.',
      );
    const pixels = cached.pixels;
    if (x + width > pixels.width || y + height > pixels.height)
      throw new Error('La región debe quedar dentro de las dimensiones nativas de la comparación.');
    const left = Buffer.alloc(width * height * 3);
    const right = Buffer.alloc(width * height * 3);
    for (let row = 0; row < height; row++) {
      const start = ((y + row) * pixels.width + x) * 3;
      pixels.referenceRgb.copy(left, row * width * 3, start, start + width * 3);
      pixels.candidateRgb.copy(right, row * width * 3, start, start + width * 3);
    }
    return {
      comparisonId,
      region: { x, y, width, height },
      domain: 'rgb24',
      peak: 255,
      referenceRgb: left.toString('base64'),
      candidateRgb: right.toString('base64'),
      metrics: await measureRgb(left, right),
    };
  }

  async shutdown() {
    for (const job of this.jobs.values()) job.controller.abort();
    await Promise.allSettled([...this.jobs.values()].map((job) => job.promise));
    this.native = undefined;
  }

  private async analyze(
    reference: Asset,
    candidate: Asset,
    registry: Registry,
    signal: AbortSignal,
    capture: (pixels: NativeComparisonPixels) => void,
  ) {
    const engine = registry.tools.find((tool) => tool.id === 'ffmpeg' && tool.available);
    if (!engine?.path)
      throw new Error('FFmpeg no está disponible. Configura los motores para comparar imágenes.');
    const missing: string[] = [];
    if (!registry.encoders.some((row) => row.id === 'rawvideo')) missing.push('encoder rawvideo');
    if (!registry.formats.some((row) => row.id === 'rawvideo' && row.flags.includes('E')))
      missing.push('muxer rawvideo');
    for (const name of ['format', 'scale'])
      if (!registry.filters.some((row) => row.id === name)) missing.push(`filtro ${name}`);
    if (missing.length) throw new Error(`Esta compilación de FFmpeg no ofrece: ${missing.join(', ')}.`);
    return compareImagePixels(
      reference,
      candidate,
      {
        path: engine.path,
        version: engine.version ?? 'versión desconocida',
      },
      signal,
      capture,
    );
  }
}
