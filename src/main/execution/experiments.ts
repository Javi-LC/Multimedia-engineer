import { createHash, randomUUID } from 'node:crypto';
import { createReadStream } from 'node:fs';
import { link, mkdir, rename, rm, stat, writeFile } from 'node:fs/promises';
import path from 'node:path';
import type { Asset, Registry } from '../../shared/contracts';
import {
  experimentRequestSchema,
  type ExperimentReport,
  type ExperimentRequest,
} from '../../shared/experiments';
import { inspectFile } from '../adapters/ffprobe';
import {
  compareImagePixels,
  MAX_COMPARISON_FILE_BYTES,
  MAX_COMPARISON_PIXELS,
} from '../adapters/image-comparison';
import { availableOperations, buildArguments, validateOperation } from '../operations/schemas';
import { runProcess } from './process';

const errorText = (error: unknown) => (error instanceof Error ? error.message : String(error));
const checkAbort = (signal: AbortSignal) => {
  if (signal.aborted) throw new Error('Experimento cancelado o tiempo máximo agotado.');
};
class ReferenceChangedError extends Error {}

/** Called both before the native directory dialog and again when starting the job. */
export function validateExperiment(raw: unknown, reference: Asset, registry: Registry) {
  const request = experimentRequestSchema.parse(raw);
  if (request.referenceId !== reference.id || reference.kind !== 'image' || reference.status !== 'ready')
    throw new Error('Selecciona una imagen inspeccionada como referencia del experimento.');
  const stream = reference.probe?.streams.find((row) => row.codec_type === 'video');
  const width = Number(stream?.width),
    height = Number(stream?.height);
  if (
    !Number.isSafeInteger(width) ||
    !Number.isSafeInteger(height) ||
    width < 1 ||
    height < 1 ||
    !Number.isSafeInteger(width * height) ||
    width * height > MAX_COMPARISON_PIXELS
  )
    throw new Error('El experimento requiere dimensiones válidas y admite como máximo 16 777 216 píxeles.');
  if (
    !Number.isSafeInteger(reference.bytes) ||
    reference.bytes < 1 ||
    reference.bytes > MAX_COMPARISON_FILE_BYTES
  )
    throw new Error('El experimento admite imágenes de hasta 512 MiB, no archivos vacíos.');
  const engine = registry.tools.find((tool) => tool.id === 'ffmpeg' && tool.available && tool.path);
  const probe = registry.tools.find((tool) => tool.id === 'ffprobe' && tool.available && tool.path);
  if (!engine?.path || !probe?.path)
    throw new Error('Configura FFmpeg y FFprobe para ejecutar experimentos.');
  const missing = [];
  if (!registry.encoders.some((row) => row.id === 'rawvideo')) missing.push('encoder rawvideo');
  if (!registry.formats.some((row) => row.id === 'rawvideo' && row.flags.includes('E')))
    missing.push('muxer rawvideo');
  for (const id of ['format', 'scale'])
    if (!registry.filters.some((row) => row.id === id)) missing.push(`filtro ${id}`);
  if (missing.length) throw new Error(`Esta compilación de FFmpeg no ofrece: ${missing.join(', ')}.`);
  const operations = availableOperations(registry).filter((operation) => operation.kind === 'image');
  const cases = request.cases.map((variant) =>
    validateOperation({ ...variant, assetId: reference.id }, reference, operations),
  );
  return {
    request,
    cases,
    engine: { path: engine.path, version: engine.version ?? 'versión desconocida' },
    probe: { path: probe.path, version: probe.version ?? 'versión desconocida' },
  };
}

async function referenceHash(reference: Asset, signal: AbortSignal, expected?: string) {
  const verify = async () => {
    checkAbort(signal);
    const file = await stat(reference.path);
    if (!file.isFile() || file.size !== reference.bytes || file.mtime.toISOString() !== reference.modified)
      throw new ReferenceChangedError(
        'La referencia ha cambiado. Vuelve a inspeccionarla y crea otro experimento.',
      );
  };
  await verify();
  const hash = createHash('sha256');
  let bytes = 0;
  const input = createReadStream(reference.path, { signal });
  try {
    for await (const chunk of input) {
      checkAbort(signal);
      bytes += (chunk as Buffer).length;
      if (bytes > reference.bytes || bytes > MAX_COMPARISON_FILE_BYTES)
        throw new ReferenceChangedError('La referencia ha cambiado durante la lectura.');
      hash.update(chunk as Buffer);
    }
  } finally {
    input.destroy();
  }
  if (bytes !== reference.bytes)
    throw new ReferenceChangedError('La referencia ha cambiado durante la lectura.');
  const digest = hash.digest('hex');
  await verify();
  if (expected && expected !== digest)
    throw new ReferenceChangedError(
      'La huella de la referencia ha cambiado. Los casos restantes no se ejecutarán.',
    );
  return digest;
}

/** One sequential, cancellable queue. Large decoded previews never enter history or snapshots. */
export class ExperimentService {
  readonly reports: ExperimentReport[] = [];
  private current?: { id: string; controller: AbortController };
  private settling?: Promise<void>;

  constructor(
    private readonly changed: () => void,
    private readonly imported: (asset: Asset) => Promise<void>,
    private readonly applicationVersion: string,
  ) {}

  get busy() {
    return Boolean(this.current);
  }

  start(
    request: ExperimentRequest,
    reference: Asset,
    registry: Registry,
    outputDirectory: string,
  ): ExperimentReport {
    if (this.busy) throw new Error('Ya hay un experimento en ejecución. Espera o cancélalo.');
    const plan = validateExperiment(request, reference, registry);
    if (!path.isAbsolute(outputDirectory))
      throw new Error('El destino debe ser una carpeta autorizada con ruta absoluta.');
    const id = randomUUID();
    const report: ExperimentReport = {
      schemaVersion: 1,
      id,
      state: 'running',
      startedAt: new Date().toISOString(),
      referenceId: reference.id,
      referenceName: reference.name,
      directory: path.join(outputDirectory, `experimento-${id}`),
      engine: plan.engine,
      probeEngine: plan.probe,
      environment: {
        platform: process.platform,
        arch: process.arch,
        node: process.versions.node,
        electron: process.versions.electron,
        applicationVersion: this.applicationVersion,
      },
      warnings: [
        'Cada caso parte de la misma referencia y mide el primer fotograma sobre RGB8 nativo, sin redimensionar ni autorrotar. Se excluye alfa y no hay gestión ICC, HDR ni evaluación perceptual.',
        'Las escalas de calidad de JPEG y WebP no son equivalentes. Compara tamaños y errores observados, no sus parámetros numéricos.',
        'MSE y MAE son errores de valores de código; PSNR usa pico 255. PSNR infinito se guarda como null únicamente cuando MSE es cero.',
        'Los tamaños y bits/píxel incluyen el archivo completo. El error incluye conversión de color, profundidad y decodificación además de compresión.',
        'El tiempo de codificación es una sola medida de tiempo de pared del proceso, con arranque y E/S; excluye inspección y métricas. Sin calentamiento, repeticiones ni control de carga: no constituye un benchmark de velocidad.',
        'Los casos se ejecutan en el orden solicitado. Límite de 24 casos, 120 s para codificar cada caso, 120 s para medirlo y 30 minutos para el experimento completo.',
        'Los argumentos y registros pueden contener rutas locales. Conserva referencia, salidas e informe y revisa estos datos antes de compartirlos.',
        'Se comprueban metadatos y SHA-256 antes de cada codificación y después de medir. La referencia no es una captura inmutable frente a modificaciones simultáneas.',
      ],
      cases: plan.cases.map(({ schema, values }) => ({
        id: randomUUID(),
        label: schema.label,
        operationId: schema.id,
        encoder: schema.encoder,
        values,
        state: 'queued',
      })),
    };
    const controller = new AbortController();
    this.current = { id, controller };
    this.reports.push(report);
    if (this.reports.length > 8) this.reports.shift();
    this.changed();
    this.settling = this.execute(report, reference, plan, controller);
    return report;
  }

  report(id: string) {
    const report = this.reports.find((item) => item.id === id);
    if (!report) throw new Error('El experimento ya no está en memoria. Conserva el informe de su carpeta.');
    return report;
  }

  cancel(id: string) {
    if (this.current?.id === id) this.current.controller.abort();
  }
  async wait() {
    await this.settling;
  }
  async shutdown() {
    this.current?.controller.abort();
    await this.wait();
  }

  private async persist(report: ExperimentReport) {
    const temporary = path.join(report.directory, `.informe-${randomUUID()}.tmp`);
    try {
      await writeFile(temporary, JSON.stringify(report, null, 2), { flag: 'wx' });
      await rename(temporary, path.join(report.directory, 'report.json'));
    } catch (error) {
      report.storageError = `No se pudo guardar el informe automático: ${errorText(error)}`;
      throw error;
    } finally {
      await rm(temporary, { force: true }).catch(() => {});
    }
  }

  private async execute(
    report: ExperimentReport,
    reference: Asset,
    plan: ReturnType<typeof validateExperiment>,
    controller: AbortController,
  ) {
    const signal = controller.signal;
    const timeout = setTimeout(() => controller.abort(), 30 * 60 * 1000);
    let staging: string | undefined;
    let created = false;
    try {
      checkAbort(signal);
      // Never recursively create or reuse the directory: a collision must fail closed.
      await mkdir(report.directory);
      created = true;
      report.referenceIdentity = {
        sha256: await referenceHash(reference, signal),
        bytes: reference.bytes,
        modified: reference.modified,
      };
      await this.persist(report);
      staging = path.join(report.directory, '.staging');
      await mkdir(staging);
      for (let index = 0; index < report.cases.length; index++) {
        const item = report.cases[index];
        const { schema } = plan.cases[index];
        checkAbort(signal);
        const staged = path.join(staging, `${item.id}.${schema.extension}`);
        try {
          await referenceHash(reference, signal, report.referenceIdentity.sha256);
          item.state = 'encoding';
          const output = path.join(
            report.directory,
            `${String(index + 1).padStart(2, '0')}-${schema.id}.${schema.extension}`,
          );
          const args = buildArguments(reference, schema, item.values, staged);
          args.splice(args.indexOf('-i'), 0, '-noautorotate', '-max_pixels', String(MAX_COMPARISON_PIXELS));
          // Fixed image bounds also bound decoded frame allocation. -fs caps an unexpected encoded output.
          args.splice(args.length - 1, 0, '-fs', String(MAX_COMPARISON_FILE_BYTES));
          item.command = args;
          this.changed();
          const encodingStarted = performance.now();
          try {
            const result = await runProcess(plan.engine.path, args, {
              signal,
              timeoutMs: 120_000,
              maxBytes: 1024 * 1024,
            });
            item.log = result.stderr;
          } finally {
            item.encodeMs = performance.now() - encodingStarted;
          }
          checkAbort(signal);
          const file = await stat(staged);
          if (!file.size || file.size > MAX_COMPARISON_FILE_BYTES)
            throw new Error('El resultado está vacío o supera el límite de 512 MiB.');
          await referenceHash(reference, signal, report.referenceIdentity.sha256);
          // Publication refuses an existing destination, even if another process created it meanwhile.
          await link(staged, output);
          item.outputPath = output;
          await rm(staged);
          item.state = 'measuring';
          this.changed();
          const candidate = await inspectFile(output, plan.probe.path);
          checkAbort(signal);
          if (candidate.status !== 'ready' || candidate.kind !== 'image')
            throw new Error(candidate.error ?? 'El resultado no se reconoce como imagen inspeccionada.');
          const analysisController = new AbortController();
          const abortAnalysis = () => analysisController.abort();
          signal.addEventListener('abort', abortAnalysis, { once: true });
          const analysisTimeout = setTimeout(abortAnalysis, 120_000);
          try {
            checkAbort(signal);
            const { preview: _preview, ...comparison } = await compareImagePixels(
              reference,
              candidate,
              plan.engine,
              analysisController.signal,
            );
            checkAbort(signal);
            if (comparison.reference.sha256 !== report.referenceIdentity.sha256)
              throw new ReferenceChangedError(
                'La huella de referencia cambió durante la medida. No se conservarán métricas de este caso.',
              );
            await referenceHash(reference, signal, report.referenceIdentity.sha256);
            item.comparison = comparison;
          } finally {
            clearTimeout(analysisTimeout);
            signal.removeEventListener('abort', abortAnalysis);
          }
          try {
            await this.imported(candidate);
          } catch (error) {
            item.log = `${item.log ?? ''}\nSalida medida, pero no se pudo importar en la sesión: ${errorText(error)}`;
          }
          item.state = 'completed';
        } catch (error) {
          delete item.comparison;
          item.state = signal.aborted ? 'cancelled' : 'failed';
          item.error = errorText(error);
          if (error instanceof ReferenceChangedError) throw error;
          // Source mutation also invalidates an otherwise ordinary encoder/decoder failure.
          if (!signal.aborted) await referenceHash(reference, signal, report.referenceIdentity.sha256);
        } finally {
          await rm(staged, { force: true }).catch((error) => {
            item.log = `${item.log ?? ''}\nNo se pudo limpiar el temporal: ${errorText(error)}`;
          });
        }
        await this.persist(report);
        this.changed();
      }
      report.state = report.cases.some((item) => item.state === 'failed') ? 'failed' : 'completed';
    } catch (error) {
      report.state = signal.aborted ? 'cancelled' : 'failed';
      report.error = errorText(error);
    } finally {
      clearTimeout(timeout);
      if (signal.aborted) report.state = 'cancelled';
      for (const item of report.cases) {
        if (item.state === 'queued' || item.state === 'encoding' || item.state === 'measuring') {
          item.state = report.state === 'cancelled' ? 'cancelled' : 'failed';
          item.error = report.error ?? 'Caso no ejecutado porque el experimento se detuvo.';
        }
      }
      if (staging)
        await rm(staging, { recursive: true, force: true }).catch((error) => {
          report.storageError = `No se pudo limpiar el directorio temporal: ${errorText(error)}`;
        });
      report.finishedAt = new Date().toISOString();
      if (created) await this.persist(report).catch(() => {});
      this.current = undefined;
      this.changed();
    }
  }
}
