import { useEffect, useMemo, useRef, useState } from 'react';
import { ArrowLeftRight, Download, FlaskConical, Play, Square } from 'lucide-react';
import type { Asset, Registry } from '../../shared/contracts';
import type { ComparisonResult } from '../../shared/comparison';
import { formatBytes } from './Inspector';
import { PixelMicroscope } from './PixelMicroscope';
import { containedImagePoint, sampleToNative } from '../../shared/image-coordinates';
import '../comparison.css';

type ViewMode = 'split' | 'reference' | 'candidate' | 'difference';
type ViewZoom = 'fit' | '1' | '2' | '4';
const number = (value: number, digits = 4) =>
  value !== 0 && Math.abs(value) < 10 ** -digits
    ? value.toExponential(digits).replace('.', ',')
    : value.toLocaleString('es-ES', {
        maximumFractionDigits: digits,
        minimumFractionDigits: digits,
        useGrouping: false,
      });
const psnr = (value: number | null) => (value === null ? '∞' : number(value, 2));
const errorMessage = (cause: unknown) =>
  cause instanceof Error
    ? cause.message.replace(/^Error invoking remote method '[^']+': Error: /, '')
    : String(cause);
const fingerprint = (asset?: Asset) =>
  asset && [asset.id, asset.bytes, asset.modified, asset.status, asset.probe];

function comparisonAvailability(registry: Registry): string | undefined {
  if (!registry.tools.some((tool) => tool.id === 'ffmpeg' && tool.available && tool.path))
    return 'Configura FFmpeg en Motores y capacidades para medir diferencias.';
  const missing: string[] = [];
  if (!registry.encoders.some((row) => row.id === 'rawvideo')) missing.push('encoder rawvideo');
  if (!registry.formats.some((row) => row.id === 'rawvideo' && row.flags.includes('E')))
    missing.push('muxer rawvideo');
  for (const id of ['format', 'scale'])
    if (!registry.filters.some((row) => row.id === id)) missing.push(`filtro ${id}`);
  return missing.length ? `Esta compilación de FFmpeg no ofrece: ${missing.join(', ')}.` : undefined;
}

function ComparisonCanvas({
  result,
  mode,
  split,
  gain,
  zoom,
  onInspect,
}: {
  result: ComparisonResult;
  mode: ViewMode;
  split: number;
  gain: number;
  zoom: ViewZoom;
  onInspect: (point: { x: number; y: number }) => void;
}) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const decoded = useMemo(() => {
    const decode = (value: string) => Uint8Array.from(atob(value), (character) => character.charCodeAt(0));
    return [decode(result.preview.referenceRgb), decode(result.preview.candidateRgb)];
  }, [result]);
  useEffect(() => {
    const context = canvas.current?.getContext('2d');
    if (!context) return;
    const { width, height } = result.preview;
    const output = context.createImageData(width, height);
    const [reference, candidate] = decoded;
    for (let pixel = 0; pixel < width * height; pixel++) {
      const source =
        mode === 'candidate' || (mode === 'split' && pixel % width >= (width * split) / 100)
          ? candidate
          : reference;
      for (let channel = 0; channel < 3; channel++) {
        const offset = pixel * 3 + channel;
        output.data[pixel * 4 + channel] =
          mode === 'difference'
            ? Math.min(255, Math.abs(reference[offset] - candidate[offset]) * gain)
            : source[offset];
      }
      output.data[pixel * 4 + 3] = 255;
    }
    if (mode === 'split' && split > 0 && split < 100) {
      const boundary = Math.floor((width * split) / 100);
      for (let row = 0; row < height; row++) {
        const offset = (row * width + boundary) * 4;
        output.data.set([67, 201, 218, 255], offset);
      }
    }
    context.putImageData(output, 0, 0);
  }, [decoded, result, mode, split, gain]);
  const description =
    mode === 'difference'
      ? `Diferencia absoluta RGB amplificada ${gain} veces; negro representa igualdad en los píxeles mostrados.`
      : mode === 'split'
        ? `Referencia A a la izquierda (${split} %), candidato B a la derecha.`
        : mode === 'reference'
          ? 'Referencia A.'
          : 'Candidato B.';
  return (
    <figure className="comparison-figure">
      <div className={`comparison-stage ${zoom === 'fit' ? 'comparison-fit' : ''}`}>
        <div className="comparison-canvas-frame">
          <canvas
            ref={canvas}
            width={result.preview.width}
            height={result.preview.height}
            style={
              zoom === 'fit'
                ? undefined
                : {
                    width: result.preview.width * Number(zoom),
                    height: result.preview.height * Number(zoom),
                  }
            }
            data-testid="comparison-canvas"
            role="img"
            aria-label={description}
            title="Haz clic en la imagen para centrar la lupa de píxeles nativos"
            onClick={(event) => {
              const box = event.currentTarget.getBoundingClientRect();
              const point = containedImagePoint(
                event.clientX - box.left,
                event.clientY - box.top,
                box.width,
                box.height,
                result.preview.width,
                result.preview.height,
              );
              if (point)
                onInspect({
                  x: sampleToNative(point.x, result.reference.width, result.preview.width),
                  y: sampleToNative(point.y, result.reference.height, result.preview.height),
                });
            }}
          />
        </div>
      </div>
      <figcaption>
        {mode === 'split' && <span>A · Referencia</span>}
        {(result.preview.width !== result.reference.width ||
          result.preview.height !== result.reference.height) && (
          <span>
            Vista reducida · {result.preview.width} × {result.preview.height} muestras
          </span>
        )}
        {mode === 'split' && <span>B · Candidato</span>}
      </figcaption>
    </figure>
  );
}

export function ComparisonLab({
  assets,
  registry,
  initialPair,
}: {
  assets: Asset[];
  registry: Registry;
  initialPair?: { referenceId: string; candidateId: string };
}) {
  const images = assets.filter((asset) => asset.kind === 'image' && asset.status === 'ready');
  const [referenceId, setReferenceId] = useState(initialPair?.referenceId ?? '');
  const [candidateId, setCandidateId] = useState(initialPair?.candidateId ?? '');
  const reference = images.find((asset) => asset.id === referenceId) ?? images[0];
  const candidate = images.find((asset) => asset.id === candidateId) ?? images[1] ?? images[0];
  const pairKey = JSON.stringify([fingerprint(reference), fingerprint(candidate), registry.tools]);
  const latestKey = useRef(pairKey);
  latestKey.current = pairKey;
  const job = useRef<{ id: string; key: string } | undefined>(undefined);
  const [pending, setPending] = useState(false);
  const [stored, setStored] = useState<{ key: string; result: ComparisonResult }>();
  const result = stored?.key === pairKey ? stored.result : undefined;
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [exporting, setExporting] = useState(false);
  const [mode, setMode] = useState<ViewMode>('split');
  const [split, setSplit] = useState(50);
  const [gain, setGain] = useState(4);
  const [zoom, setZoom] = useState<ViewZoom>('fit');
  const [inspection, setInspection] = useState<{ comparisonId: string; x: number; y: number }>();
  const [microscopeId, setMicroscopeId] = useState<string>();
  const microscope = useRef<HTMLDivElement>(null);
  const unavailable = comparisonAvailability(registry);

  useEffect(() => {
    setStored(undefined);
    setPending(false);
    setError('');
    setNotice('');
    setExporting(false);
    return () => {
      const active = job.current;
      job.current = undefined;
      if (active) void window.engineer.cancelComparison(active.id).catch(() => {});
    };
  }, [pairKey]);

  const calculate = async () => {
    if (!reference || !candidate || unavailable || job.current) return;
    const active = { id: crypto.randomUUID(), key: pairKey };
    job.current = active;
    setPending(true);
    setStored(undefined);
    setError('');
    setNotice('');
    try {
      const data = await window.engineer.compareImages({
        referenceId: reference.id,
        candidateId: candidate.id,
        requestId: active.id,
      });
      if (job.current === active && latestKey.current === active.key) {
        setStored({ key: active.key, result: data });
      }
    } catch (cause) {
      if (job.current === active && latestKey.current === active.key) setError(errorMessage(cause));
    } finally {
      if (job.current === active) {
        job.current = undefined;
        setPending(false);
      }
    }
  };
  const runInitialComparison = useRef(calculate);
  runInitialComparison.current = calculate;
  useEffect(() => {
    if (!initialPair) return;
    if (reference?.id !== initialPair.referenceId || candidate?.id !== initialPair.candidateId) {
      setError('Alguno de los archivos del caso ya no está disponible.');
      return;
    }
    const timer = window.setTimeout(() => void runInitialComparison.current(), 0);
    return () => window.clearTimeout(timer);
  }, [initialPair]);

  const inspect = (id: string, point?: { x: number; y: number }) => {
    if (point) setInspection({ comparisonId: id, ...point });
    setMicroscopeId(id);
    requestAnimationFrame(() => microscope.current?.scrollIntoView({ block: 'nearest' }));
  };

  const cancel = () => {
    const active = job.current;
    if (!active) return;
    job.current = undefined;
    setPending(false);
    setNotice('Análisis cancelado.');
    void window.engineer.cancelComparison(active.id).catch((cause) => {
      if (latestKey.current === active.key) setError(errorMessage(cause));
    });
  };
  const exportReport = async () => {
    if (!result || exporting) return;
    const key = pairKey;
    setExporting(true);
    setError('');
    try {
      const saved = await window.engineer.exportComparison(result.id);
      if (latestKey.current === key) setNotice(saved ? 'Informe JSON guardado.' : 'Exportación cancelada.');
    } catch (cause) {
      if (latestKey.current === key) setError(errorMessage(cause));
    } finally {
      if (latestKey.current === key) setExporting(false);
    }
  };

  return (
    <section className="pane comparison-lab" aria-label="Laboratorio de imágenes">
      <div className="comparison-scroll">
        <div className="lab-heading">
          <h1>Comparar imágenes</h1>
          <span>Medición RGB8</span>
        </div>
        <div className="comparison-inputs">
          <label>
            Referencia A
            <select
              aria-label="Referencia A"
              value={reference?.id ?? ''}
              onChange={(event) => setReferenceId(event.target.value)}
            >
              {!images.length && <option value="">Importa una imagen</option>}
              {images.map((asset) => (
                <option key={asset.id} value={asset.id}>
                  {asset.name}
                </option>
              ))}
            </select>
          </label>
          <button
            title="Intercambiar referencia y candidato"
            aria-label="Intercambiar referencia y candidato"
            disabled={!reference || !candidate}
            onClick={() => {
              setReferenceId(candidate?.id ?? '');
              setCandidateId(reference?.id ?? '');
            }}
          >
            <ArrowLeftRight size={15} />
          </button>
          <label>
            Candidato B
            <select
              aria-label="Candidato B"
              value={candidate?.id ?? ''}
              onChange={(event) => setCandidateId(event.target.value)}
            >
              {!images.length && <option value="">Importa una imagen</option>}
              {images.map((asset) => (
                <option key={asset.id} value={asset.id}>
                  {asset.name}
                </option>
              ))}
            </select>
          </label>
        </div>
        <div className="comparison-actions">
          {pending ? (
            <button className="comparison-cancel" onClick={cancel}>
              <Square size={12} /> Cancelar análisis
            </button>
          ) : (
            <button
              className="primary"
              disabled={!reference || !candidate || !!unavailable}
              onClick={() => void calculate()}
            >
              <Play size={12} /> Calcular métricas
            </button>
          )}
          {result && (
            <button disabled={exporting} onClick={() => void exportReport()}>
              <Download size={13} /> {exporting ? 'Exportando…' : 'Exportar informe'}
            </button>
          )}
        </div>
        {unavailable && <p className="comparison-alert">{unavailable}</p>}
        {error && (
          <p className="comparison-alert error-text" role="alert">
            {error}
          </p>
        )}
        <p
          className={`comparison-status ${pending ? 'amber' : ''}`}
          hidden={!pending && !notice}
          role="status"
          aria-live="polite"
          data-testid="comparison-status"
        >
          {pending ? 'Decodificando y midiendo las dos imágenes…' : notice}
        </p>
        {!result && !pending && (
          <div className="comparison-empty">
            <FlaskConical size={28} strokeWidth={1.2} />
            <h2>{images.length ? 'Prepara una comparación' : 'Importa imágenes para empezar'}</h2>
            {images.length > 0 && <p>Elige A y B y pulsa Calcular métricas.</p>}
          </div>
        )}
        {result && (
          <>
            <div className="comparison-visual-controls">
              <div className="comparison-view-modes" role="group" aria-label="Modo de comparación">
                {(
                  [
                    ['split', 'A/B'],
                    ['reference', 'Solo A'],
                    ['candidate', 'Solo B'],
                    ['difference', 'Diferencias'],
                  ] as const
                ).map(([value, label]) => (
                  <button
                    key={value}
                    aria-pressed={mode === value}
                    className={mode === value ? 'selected' : ''}
                    onClick={() => setMode(value)}
                  >
                    {label}
                  </button>
                ))}
              </div>
              <label className="comparison-zoom">
                Escala de vista
                <select
                  aria-label="Escala de vista"
                  value={zoom}
                  onChange={(event) => setZoom(event.target.value as ViewZoom)}
                >
                  <option value="fit">Ajustar</option>
                  <option value="1">1× por muestra</option>
                  <option value="2">2× por muestra</option>
                  <option value="4">4× por muestra</option>
                </select>
              </label>
            </div>
            <ComparisonCanvas
              result={result}
              mode={mode}
              split={split}
              gain={gain}
              zoom={zoom}
              onInspect={(point) => inspect(result.id, point)}
            />
            {mode === 'split' && (
              <label className="comparison-slider">
                Corte A/B
                <input
                  aria-label="Corte A/B"
                  type="range"
                  min={0}
                  max={100}
                  value={split}
                  onChange={(event) => setSplit(Number(event.target.value))}
                />
                <output>{split} %</output>
              </label>
            )}
            {mode === 'difference' && (
              <div className="comparison-gain">
                <label>
                  Ganancia de diferencia{' '}
                  <select
                    aria-label="Ganancia de diferencia"
                    value={gain}
                    onChange={(event) => setGain(Number(event.target.value))}
                  >
                    {[1, 4, 16].map((value) => (
                      <option key={value} value={value}>
                        {value}×
                      </option>
                    ))}
                  </select>
                </label>
                <span>Negro = igualdad. La ganancia solo cambia la vista.</span>
              </div>
            )}
            <div className="comparison-metrics comparison-summary" aria-label="Resumen de error RGB8">
              <div>
                <span>
                  MSE <small>↓</small>
                </span>
                <strong data-testid="comparison-mse">{number(result.metrics.mse)}</strong>
                <small>niveles² · pico 255</small>
              </div>
              <div>
                <span>
                  MAE <small>↓</small>
                </span>
                <strong>{number(result.metrics.mae)}</strong>
                <small>niveles de código</small>
              </div>
              <div>
                <span>
                  PSNR <small>↑</small>
                </span>
                <strong data-testid="comparison-psnr">
                  {psnr(result.metrics.psnrDb)} <small>dB</small>
                </strong>
                <small>
                  {result.metrics.psnrDb === null ? 'Igualdad de muestras RGB8' : 'Pico fijo: 255'}
                </small>
              </div>
            </div>
            <div className="comparison-microscope-toggle">
              <button
                aria-expanded={microscopeId === result.id}
                onClick={() => {
                  if (microscopeId === result.id) setMicroscopeId(undefined);
                  else inspect(result.id);
                }}
              >
                Microscopio
              </button>
              <span>Pulsa un píxel en la imagen para ampliar esa zona.</span>
            </div>
            <div ref={microscope}>
              {microscopeId === result.id && (
                <PixelMicroscope
                  key={result.id}
                  result={result}
                  focus={inspection?.comparisonId === result.id ? inspection : undefined}
                />
              )}
            </div>
            <details className="lab-disclosure">
              <summary>Métricas por canal y tamaño de archivos</summary>
              <div className="comparison-section-title">
                <span>Error por canal</span>
                <span>
                  {result.reference.width} × {result.reference.height} píxeles nativos
                </span>
              </div>
              <table className="comparison-table" aria-label="Error por canal">
                <thead>
                  <tr>
                    <th scope="col">Canal</th>
                    <th scope="col">MSE</th>
                    <th scope="col">MAE</th>
                    <th scope="col">PSNR (dB)</th>
                    <th scope="col">Máx. |Δ|</th>
                  </tr>
                </thead>
                <tbody>
                  {result.metrics.channels.map((channel) => (
                    <tr key={channel.channel}>
                      <th scope="row">{channel.channel}</th>
                      <td>{number(channel.mse)}</td>
                      <td>{number(channel.mae)}</td>
                      <td>{psnr(channel.psnrDb)}</td>
                      <td>{channel.maxAbsoluteError}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
              <p className="comparison-measure-note">
                Píxeles con algún canal distinto: {result.metrics.changedPixels.toLocaleString('es-ES')} /{' '}
                {result.metrics.totalPixels.toLocaleString('es-ES')} (
                {number((100 * result.metrics.changedPixels) / result.metrics.totalPixels, 2)} %). Error
                absoluto máximo: {result.metrics.maxAbsoluteError} niveles.
              </p>
              <div className="comparison-section-title">
                <span>Tamaño de archivos</span>
                <span>Tamaño observado · relaciones derivadas</span>
              </div>
              <div className="comparison-storage">
                <div>
                  <span>Referencia A</span>
                  <strong>{formatBytes(result.reference.bytes)}</strong>
                  <small>{result.reference.bytes.toLocaleString('es-ES')} bytes</small>
                </div>
                <div>
                  <span>Candidato B</span>
                  <strong>{formatBytes(result.candidate.bytes)}</strong>
                  <small>{result.candidate.bytes.toLocaleString('es-ES')} bytes</small>
                </div>
                <div>
                  <span>Relación A/B</span>
                  <strong>{number(result.storage.ratio, 3)}×</strong>
                  <small>bytes de A / bytes de B</small>
                </div>
                <div>
                  <span>Reducción frente a A</span>
                  <strong>{number(result.storage.reductionPercent, 2)} %</strong>
                  <small>
                    {result.storage.reductionPercent < 0 ? 'B ocupa más que A' : '100 × (1 − B/A)'}
                  </small>
                </div>
                <div>
                  <span>Bits por píxel de B</span>
                  <strong>{number(result.storage.candidateBitsPerPixel, 3)}</strong>
                  <small>archivo completo, con cabeceras</small>
                </div>
              </div>
              <p className="comparison-measure-note">
                La relación A/B compara archivos codificados completos; no usa un tamaño teórico sin
                comprimir.
              </p>
            </details>
            <details className="comparison-details" open={result.method.warnings.length > 0}>
              <summary>Metodología y límites de la medida</summary>
              <p>{result.method.description}</p>
              <p>
                Se comparan todos los canales RGB de todos los píxeles nativos. MSE = Σ(A − B)² / (3WH); MAE =
                Σ|A − B| / (3WH); PSNR = 10 log₁₀(255² / MSE). Si MSE = 0, PSNR = ∞ (null en JSON).
              </p>
              <p>
                El primer fotograma se convierte a RGB de 8 bits. No se evalúa alfa; no se aplica gestión de
                perfiles ICC ni una transformación a luz lineal. La vista usa muestras por vecino más próximo;
                las métricas conservan la resolución nativa.
              </p>
              <p>
                Un error cero demuestra igualdad en este dominio de medida, no identidad del archivo ni de sus
                datos originales. PSNR y MSE no miden por sí solos la calidad percibida. Elige una referencia
                de calidad conocida; el laboratorio no demuestra que B proceda de A.
              </p>
              {!!result.method.warnings.length && (
                <ul className="comparison-warnings">
                  {result.method.warnings.map((warning, index) => (
                    <li key={index}>{warning}</li>
                  ))}
                </ul>
              )}
            </details>
            <details className="comparison-details">
              <summary>Procedencia y reproducibilidad</summary>
              <dl className="comparison-provenance">
                <dt>Motor observado</dt>
                <dd>{result.engine.version}</dd>
                <dt>Ejecutable</dt>
                <dd>{result.engine.path}</dd>
                <dt>Medición</dt>
                <dd>{result.createdAt}</dd>
                <dt>Referencia A</dt>
                <dd>
                  {result.reference.name} · {result.reference.pixelFormat}
                  <br />
                  SHA-256: {result.reference.sha256}
                </dd>
                <dt>Candidato B</dt>
                <dd>
                  {result.candidate.name} · {result.candidate.pixelFormat}
                  <br />
                  SHA-256: {result.candidate.sha256}
                </dd>
              </dl>
              <p>
                El informe JSON conserva las huellas de los archivos, los metadatos observados, el motor, los
                argumentos de decodificación, el método y las métricas calculadas.
              </p>
            </details>
          </>
        )}
      </div>
    </section>
  );
}
