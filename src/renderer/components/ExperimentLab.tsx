import { useMemo, useState } from 'react';
import { ChartScatter, Download, FlaskConical, Play, Square } from 'lucide-react';
import type { Asset, OperationSchema, Registry } from '../../shared/contracts';
import {
  MAX_EXPERIMENT_CASES,
  parseSweepValues,
  type ExperimentCase,
  type ExperimentReport,
  type ExperimentRequest,
} from '../../shared/experiments';
import { formatBytes } from './Inspector';
import '../comparison.css';
import '../experiments.css';

const colors = ['#56d2e2', '#e7bc79', '#9fcf93', '#bdacf2', '#ef9fab'];
const states: Record<ExperimentCase['state'] | ExperimentReport['state'], string> = {
  queued: 'En cola',
  encoding: 'Codificando',
  measuring: 'Midiendo',
  running: 'En ejecución',
  completed: 'Completado',
  failed: 'Con errores',
  cancelled: 'Cancelado',
};
const number = (value: number, digits = 3) =>
  value !== 0 && Math.abs(value) < 10 ** -digits
    ? value.toExponential(2).replace('.', ',')
    : value.toLocaleString('es-ES', { maximumFractionDigits: digits });
const psnr = (value: number | null) => (value === null ? '∞' : number(value, 2));
const message = (cause: unknown) =>
  cause instanceof Error
    ? cause.message.replace(/^Error invoking remote method '[^']+': Error: /, '')
    : String(cause);
const parameter = (operation: OperationSchema) =>
  operation.options.find((option) => option.id === 'quality') ??
  operation.options.find((option) => option.id === 'compression');
const defaultPoints = (operation: OperationSchema) => {
  const points: Record<string, string> = {
    'image-png': '0, 9',
    'image-jpeg': '2, 8, 20',
    'image-webp-lossy': '25, 60, 90',
    'image-webp-lossless': '0, 6',
  };
  return points[operation.id] ?? String(parameter(operation)?.default ?? '');
};
const caseValues = (item: ExperimentCase) =>
  Object.entries(item.values)
    .map(([key, value]) => `${key}=${value}`)
    .join(' · ');

function ScatterPlot({
  cases,
  selectedId,
  select,
}: {
  cases: ExperimentCase[];
  selectedId?: string;
  select: (id: string) => void;
}) {
  const [metric, setMetric] = useState<'mse' | 'psnr'>('mse');
  const [sizeScale, setSizeScale] = useState<'linear' | 'log'>('linear');
  const measured = cases.filter((item) => item.state === 'completed' && item.comparison);
  const series = [...new Set(measured.map((item) => item.operationId))];
  const finite = measured.filter(
    (item) =>
      (metric === 'mse' || item.comparison!.metrics.psnrDb !== null) &&
      (sizeScale === 'linear' || item.comparison!.storage.candidateBitsPerPixel > 0),
  );
  const infinities = measured.filter((item) => item.comparison!.metrics.mse === 0);
  const value = (item: ExperimentCase) =>
    metric === 'mse' ? item.comparison!.metrics.mse : item.comparison!.metrics.psnrDb!;
  const maxX = Math.max(1, ...measured.map((item) => item.comparison!.storage.candidateBitsPerPixel)) * 1.1;
  const positiveSizes = measured
    .map((item) => item.comparison!.storage.candidateBitsPerPixel)
    .filter((value) => value > 0);
  const minX = positiveSizes.length ? Math.min(...positiveSizes) / 1.1 : 1;
  const logMin = Math.log10(minX);
  const logRange = Math.log10(maxX) - logMin;
  const sizeFraction = (value: number) =>
    sizeScale === 'log' ? (Math.log10(value) - logMin) / logRange : value / maxX;
  const sizeTick = (fraction: number) =>
    sizeScale === 'log' ? 10 ** (logMin + fraction * logRange) : fraction * maxX;
  const maxY = Math.max(1, ...finite.map(value)) * 1.1;
  const chart = { width: 650, height: 256, left: 68, right: 22, top: 16, bottom: 47 };
  const plotW = chart.width - chart.left - chart.right;
  const plotH = chart.height - chart.top - chart.bottom;
  const color = (item: ExperimentCase) => colors[series.indexOf(item.operationId) % colors.length];
  return (
    <figure className="experiment-chart">
      <div className="experiment-chart-toolbar">
        <figcaption>Tamaño y error</figcaption>
        <label>
          Escala del tamaño
          <select
            aria-label="Escala del tamaño"
            value={sizeScale}
            onChange={(event) => setSizeScale(event.target.value as 'linear' | 'log')}
          >
            <option value="linear">Lineal</option>
            <option value="log">Logarítmica · base 10</option>
          </select>
        </label>
        <label>
          Métrica del gráfico
          <select
            aria-label="Métrica del gráfico"
            value={metric}
            onChange={(event) => setMetric(event.target.value as 'mse' | 'psnr')}
          >
            <option value="mse">MSE · menor error ↓</option>
            <option value="psnr">PSNR · mayor relación ↑</option>
          </select>
        </label>
      </div>
      {!measured.length ? (
        <div className="experiment-chart-empty">
          <ChartScatter size={28} strokeWidth={1.2} />
          <p>Los puntos aparecerán cuando terminen la codificación y la medida.</p>
          <span>Eje X: bits/píxel del archivo completo · Eje Y: error RGB8</span>
        </div>
      ) : (
        <>
          <svg
            viewBox={`0 0 ${chart.width} ${chart.height}`}
            role="group"
            aria-label={`Gráfico de bits por píxel frente a ${metric === 'mse' ? 'MSE' : 'PSNR'}`}
          >
            <title>Tamaño frente a {metric === 'mse' ? 'error cuadrático RGB8' : 'PSNR RGB8'}</title>
            <desc>
              Un punto por caso completado. Selecciona un punto con clic o teclado. Los datos también están en
              la tabla. No se interpolan curvas.
            </desc>
            {Array.from({ length: 5 }, (_, i) => {
              const fraction = i / 4;
              const x = chart.left + fraction * plotW;
              const y = chart.top + (1 - fraction) * plotH;
              return (
                <g key={i}>
                  <line x1={x} x2={x} y1={chart.top} y2={chart.top + plotH} />
                  <line x1={chart.left} x2={chart.left + plotW} y1={y} y2={y} />
                  <text x={x} y={chart.top + plotH + 18} textAnchor="middle">
                    {number(sizeTick(fraction), 2)}
                  </text>
                  <text x={chart.left - 8} y={y + 4} textAnchor="end">
                    {number(fraction * maxY, 2)}
                  </text>
                </g>
              );
            })}
            <text
              className="experiment-axis-title"
              x={chart.left + plotW / 2}
              y={chart.height - 5}
              textAnchor="middle"
            >
              Bits/píxel · archivo completo{sizeScale === 'log' ? ' · escala log₁₀' : ', incluida sobrecarga'}
            </text>
            <text
              className="experiment-axis-title"
              x={17}
              y={chart.top + plotH / 2}
              textAnchor="middle"
              transform={`rotate(-90 17 ${chart.top + plotH / 2})`}
            >
              {metric === 'mse' ? 'MSE (niveles²)' : 'PSNR (dB)'}
            </text>
            {finite.map((item) => {
              const comparison = item.comparison!;
              const index = cases.indexOf(item) + 1;
              const label = `Caso ${index}: ${item.label}, ${number(comparison.storage.candidateBitsPerPixel)} bits por píxel, ${metric === 'mse' ? `${number(comparison.metrics.mse)} MSE` : `${psnr(comparison.metrics.psnrDb)} dB`}`;
              return (
                <g key={item.id}>
                  <circle
                    role="button"
                    tabIndex={0}
                    aria-label={label}
                    aria-pressed={item.id === selectedId}
                    cx={chart.left + sizeFraction(comparison.storage.candidateBitsPerPixel) * plotW}
                    cy={chart.top + (1 - value(item) / maxY) * plotH}
                    r={item.id === selectedId ? 7 : 5}
                    fill={color(item)}
                    stroke={item.id === selectedId ? '#effaff' : '#152128'}
                    strokeWidth={2}
                    onClick={() => select(item.id)}
                    onKeyDown={(event) => {
                      if (event.key === 'Enter' || event.key === ' ') {
                        event.preventDefault();
                        select(item.id);
                      }
                    }}
                  >
                    <title>
                      {label} · {caseValues(item)}
                    </title>
                  </circle>
                </g>
              );
            })}
          </svg>
          <div className="experiment-legend">
            {series.map((id, i) => (
              <span key={id}>
                <i style={{ backgroundColor: colors[i % colors.length] }} />
                {measured.find((item) => item.operationId === id)!.label}
              </span>
            ))}
          </div>
          {metric === 'psnr' && !!infinities.length && (
            <p className="experiment-infinity" data-testid="experiment-infinity">
              PSNR = ∞ / MSE = 0: {infinities.map((item) => `caso ${cases.indexOf(item) + 1}`).join(', ')}.
              Igualdad RGB8; estos casos se excluyen del eje finito. Consulta su tamaño en la tabla o cambia a
              MSE.
            </p>
          )}
        </>
      )}
    </figure>
  );
}

export function ExperimentLab({
  assets,
  operations,
  registry,
  experiments,
  lessonReferenceId,
  onCompare,
}: {
  assets: Asset[];
  operations: OperationSchema[];
  registry: Registry;
  experiments: ExperimentReport[];
  lessonReferenceId?: string;
  onCompare: (referenceId: string, candidateId: string) => void;
}) {
  const images = assets.filter((asset) => asset.kind === 'image' && asset.status === 'ready');
  const available = operations.filter((operation) => operation.kind === 'image' && parameter(operation));
  const [referenceId, setReferenceId] = useState(lessonReferenceId ?? '');
  const reference = referenceId ? images.find((asset) => asset.id === referenceId) : images[0];
  const [enabled, setEnabled] = useState<Record<string, boolean>>({ 'image-png': true, 'image-jpeg': true });
  const [points, setPoints] = useState<Record<string, string>>(
    lessonReferenceId ? { 'image-png': '0, 9', 'image-jpeg': '3, 25' } : {},
  );
  const [selectedReportId, setSelectedReportId] = useState('');
  const [selectedCaseId, setSelectedCaseId] = useState('');
  const [showPlan, setShowPlan] = useState(!!lessonReferenceId);
  const [pending, setPending] = useState(false);
  const [exporting, setExporting] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const report = experiments.find((item) => item.id === selectedReportId) ?? experiments.at(-1);
  const running = experiments.find((item) => item.state === 'running');
  const locked = pending || !!running;
  const plan = useMemo(() => {
    const cases: ExperimentRequest['cases'] = [];
    try {
      for (const operation of available) {
        if (!enabled[operation.id]) continue;
        const option = parameter(operation)!;
        const values = parseSweepValues(
          points[operation.id] ?? defaultPoints(operation),
          option.min!,
          option.max!,
        );
        for (const value of values) {
          cases.push({
            operationId: operation.id,
            values: {
              ...Object.fromEntries(operation.options.map((entry) => [entry.id, entry.default])),
              [option.id]: value,
            },
          });
        }
      }
      if (!cases.length) return { cases, error: 'Selecciona al menos una serie disponible.' };
      if (cases.length > MAX_EXPERIMENT_CASES)
        return { cases, error: `El límite es ${MAX_EXPERIMENT_CASES} casos por experimento.` };
      return { cases, error: '' };
    } catch (cause) {
      return { cases, error: message(cause) };
    }
  }, [available, enabled, points]);
  const prerequisites: string[] = [];
  for (const id of ['ffmpeg', 'ffprobe'])
    if (!registry.tools.some((tool) => tool.id === id && tool.available && tool.path)) prerequisites.push(id);
  if (!registry.encoders.some((row) => row.id === 'rawvideo')) prerequisites.push('encoder rawvideo');
  if (!registry.formats.some((row) => row.id === 'rawvideo' && row.flags.includes('E')))
    prerequisites.push('muxer rawvideo');
  for (const id of ['format', 'scale'])
    if (!registry.filters.some((row) => row.id === id)) prerequisites.push(`filtro ${id}`);
  const selectedCase =
    report?.cases.find((item) => item.id === selectedCaseId) ??
    report?.cases.find((item) => item.state === 'completed') ??
    report?.cases[0];
  const preview = assets.find(
    (asset) => asset.id === selectedCase?.comparison?.candidate.assetId,
  )?.previewUrl;
  const selectedOperation = available.find((operation) => operation.id === selectedCase?.operationId);
  const sweptOption = selectedOperation && parameter(selectedOperation);
  const settled =
    report?.cases.filter((item) => ['completed', 'failed', 'cancelled'].includes(item.state)).length ?? 0;
  const activeCase = report?.cases.find((item) => item.state === 'encoding' || item.state === 'measuring');

  const start = async () => {
    if (!reference || locked || plan.error || prerequisites.length) return;
    setPending(true);
    setError('');
    setNotice('Selecciona una carpeta para los resultados.');
    try {
      const created = await window.engineer.startExperiment({ referenceId: reference.id, cases: plan.cases });
      if (created) {
        setSelectedReportId(created.id);
        setSelectedCaseId('');
        setShowPlan(false);
        setNotice('');
      } else setNotice('Selección de carpeta cancelada.');
    } catch (cause) {
      setError(message(cause));
    } finally {
      setPending(false);
    }
  };
  const cancel = async () => {
    if (!running) return;
    setError('');
    try {
      await window.engineer.cancelExperiment(running.id);
      setNotice('Cancelación solicitada. Se conservan los casos terminados.');
    } catch (cause) {
      setError(message(cause));
    }
  };
  const exportReport = async (format: 'json' | 'csv') => {
    if (!report || exporting) return;
    setExporting(true);
    setError('');
    try {
      const saved = await window.engineer.exportExperiment(report.id, format);
      setNotice(saved ? `Informe ${format.toUpperCase()} guardado.` : 'Exportación cancelada.');
    } catch (cause) {
      setError(message(cause));
    } finally {
      setExporting(false);
    }
  };

  return (
    <section className="pane experiment-lab" aria-label="Laboratorio de tasa–distorsión">
      <div className="comparison-scroll experiment-scroll">
        <div className="lab-heading">
          <h1>Tasa–distorsión</h1>
          {report && (
            <button
              aria-expanded={showPlan}
              aria-controls="experiment-plan"
              onClick={() => setShowPlan(!showPlan)}
            >
              Configurar barrido
            </button>
          )}
        </div>
        <p className="lab-prompt">
          {lessonReferenceId && reference?.id === lessonReferenceId && (!report || showPlan)
            ? 'Compara PNG y JPEG sobre el original de la práctica.'
            : report
              ? 'Selecciona un punto para ver su tamaño y su error.'
              : 'Prueba varias compresiones sobre la misma imagen.'}
        </p>
        <div id="experiment-plan" className="experiment-plan" hidden={!!report && !showPlan}>
          <label className="experiment-source">
            Referencia del experimento
            <select
              aria-label="Referencia del experimento"
              disabled={locked}
              value={reference?.id ?? ''}
              onChange={(event) => setReferenceId(event.target.value)}
            >
              {!reference && (
                <option value="">
                  {images.length ? 'Selecciona una imagen' : 'Importa una imagen inspeccionada'}
                </option>
              )}
              {images.map((asset) => (
                <option key={asset.id} value={asset.id}>
                  {asset.name}
                </option>
              ))}
            </select>
          </label>
          <div className="experiment-series">
            {available.map((operation, index) => {
              const option = parameter(operation)!;
              const checked = !!enabled[operation.id];
              return (
                <div
                  className={`experiment-series-row ${checked ? 'enabled' : ''}`}
                  key={operation.id}
                  style={{ borderLeftColor: colors[index % colors.length] }}
                >
                  <label className="experiment-series-toggle">
                    <input
                      type="checkbox"
                      aria-label={`Incluir ${operation.label}`}
                      checked={checked}
                      disabled={locked}
                      onChange={(event) =>
                        setEnabled((old) => ({ ...old, [operation.id]: event.target.checked }))
                      }
                    />
                    <span>{operation.label}</span>
                  </label>
                  <label className="experiment-series-points">
                    {option.label} ({option.min}–{option.max})
                    <input
                      aria-label={`Valores de ${operation.label}`}
                      value={points[operation.id] ?? defaultPoints(operation)}
                      disabled={locked || !checked}
                      onChange={(event) =>
                        setPoints((old) => ({ ...old, [operation.id]: event.target.value }))
                      }
                      spellCheck={false}
                    />
                  </label>
                </div>
              );
            })}
            {!available.length && (
              <p className="comparison-alert">Configura un motor con operaciones de imagen disponibles.</p>
            )}
          </div>
          <p className="comparison-measure-note">
            Separa los valores con comas. Las escalas de calidad dependen del codificador.
          </p>
          <div className="comparison-actions">
            <button
              className="primary"
              disabled={locked || !reference || !!plan.error || !!prerequisites.length}
              onClick={() => void start()}
            >
              <Play size={12} />
              {pending ? 'Preparando…' : 'Ejecutar barrido…'}
            </button>
            <span className="comparison-scope">{plan.error || `${plan.cases.length} casos`}</span>
          </div>
        </div>
        {!!prerequisites.length && (
          <p className="comparison-alert">
            Requisitos no detectados: {prerequisites.join(', ')}. Consulta Motores y capacidades.
          </p>
        )}
        {error && (
          <p role="alert" className="comparison-alert error-text">
            {error}
          </p>
        )}
        <p className="comparison-status" role="status" aria-live="polite" hidden={!notice}>
          {notice}
        </p>
        {report && (
          <>
            <div
              className="experiment-progress"
              data-testid="experiment-progress"
              role="status"
              aria-live="polite"
            >
              <strong>
                {settled} / {report.cases.length}
              </strong>
              <span>casos</span>
              <span>
                {activeCase
                  ? `${states[activeCase.state]}: caso ${report.cases.indexOf(activeCase) + 1}`
                  : states[report.state]}
              </span>
              {running && (
                <button className="comparison-cancel" onClick={() => void cancel()}>
                  <Square size={12} />
                  Cancelar experimento
                </button>
              )}
            </div>
            {(report.error || report.storageError) && (
              <p className="comparison-alert error-text" role="alert">
                {report.error ?? report.storageError}
              </p>
            )}
            <div className="experiment-result-stage">
              <ScatterPlot cases={report.cases} selectedId={selectedCase?.id} select={setSelectedCaseId} />
              {selectedCase && (
                <div className="experiment-case-detail" data-testid="experiment-case-detail">
                  <div>
                    <strong>
                      Caso {report.cases.indexOf(selectedCase) + 1} · {selectedCase.label}
                    </strong>
                    <span>{states[selectedCase.state]}</span>
                  </div>
                  {sweptOption && (
                    <p className="experiment-case-setting">
                      {sweptOption.label} · {selectedCase.values[sweptOption.id]}
                    </p>
                  )}
                  {selectedCase.error && <p className="error-text">{selectedCase.error}</p>}
                  {selectedCase.comparison && (
                    <>
                      {preview && <img src={preview} alt="Imagen del caso seleccionado" />}
                      <div className="experiment-selected-metrics">
                        <span>{formatBytes(selectedCase.comparison.candidate.bytes)}</span>
                        <span>MSE {number(selectedCase.comparison.metrics.mse)}</span>
                        <span>PSNR {psnr(selectedCase.comparison.metrics.psnrDb)} dB</span>
                      </div>
                      <button
                        className="primary"
                        disabled={
                          locked ||
                          !assets.some((asset) => asset.id === selectedCase.comparison!.reference.assetId) ||
                          !assets.some((asset) => asset.id === selectedCase.comparison!.candidate.assetId)
                        }
                        onClick={() =>
                          onCompare(
                            selectedCase.comparison!.reference.assetId,
                            selectedCase.comparison!.candidate.assetId,
                          )
                        }
                      >
                        <FlaskConical size={12} />
                        Comparar A/B
                      </button>
                    </>
                  )}
                  <details>
                    <summary>Argumentos y mensajes del motor</summary>
                    <code>{caseValues(selectedCase)}</code>
                    <pre>
                      {JSON.stringify(selectedCase.command, null, 2) ?? 'El caso todavía no se ha ejecutado.'}
                    </pre>
                    {selectedCase.log && <pre>{selectedCase.log}</pre>}
                  </details>
                </div>
              )}
            </div>
            <details className="lab-disclosure">
              <summary>Tabla de resultados y exportación</summary>
              <div className="experiment-result-toolbar">
                <label>
                  Experimento visible
                  <select
                    aria-label="Experimento visible"
                    value={report.id}
                    onChange={(event) => {
                      setSelectedReportId(event.target.value);
                      setSelectedCaseId('');
                    }}
                  >
                    {experiments.map((item) => (
                      <option key={item.id} value={item.id}>
                        {item.referenceName} · {new Date(item.startedAt).toLocaleTimeString('es-ES')} ·{' '}
                        {states[item.state]}
                      </option>
                    ))}
                    {!experiments.some((item) => item.id === report.id) && (
                      <option value={report.id}>{report.referenceName}</option>
                    )}
                  </select>
                </label>
                <button disabled={exporting} onClick={() => void exportReport('json')}>
                  <Download size={12} />
                  Exportar JSON
                </button>
                <button disabled={exporting} onClick={() => void exportReport('csv')}>
                  <Download size={12} />
                  Exportar CSV
                </button>
              </div>
              <div className="experiment-table-scroll">
                <table className="comparison-table experiment-table" aria-label="Resultados del barrido">
                  <thead>
                    <tr>
                      <th scope="col">Caso / parámetros</th>
                      <th scope="col">Estado</th>
                      <th scope="col">Bytes</th>
                      <th scope="col">Bits/píxel</th>
                      <th scope="col">MSE</th>
                      <th scope="col">PSNR dB</th>
                      <th scope="col">Codif. ms</th>
                    </tr>
                  </thead>
                  <tbody>
                    {report.cases.map((item, index) => {
                      const comparison = item.state === 'completed' ? item.comparison : undefined;
                      return (
                        <tr
                          key={item.id}
                          className={selectedCase?.id === item.id ? 'selected' : ''}
                          data-testid="experiment-case-row"
                        >
                          <th scope="row">
                            <button
                              aria-label={`Seleccionar caso ${index + 1}`}
                              aria-pressed={selectedCase?.id === item.id}
                              onClick={() => setSelectedCaseId(item.id)}
                            >
                              <span>
                                {String(index + 1).padStart(2, '0')} · {item.label}
                              </span>
                              <small>{caseValues(item)}</small>
                            </button>
                          </th>
                          <td>{states[item.state]}</td>
                          <td>{comparison ? comparison.candidate.bytes.toLocaleString('es-ES') : '—'}</td>
                          <td>{comparison ? number(comparison.storage.candidateBitsPerPixel) : '—'}</td>
                          <td>{comparison ? number(comparison.metrics.mse) : '—'}</td>
                          <td>{comparison ? psnr(comparison.metrics.psnrDb) : '—'}</td>
                          <td>{item.encodeMs === undefined ? '—' : number(item.encodeMs, 1)}</td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
              <p className="comparison-measure-note">
                Bytes observados del archivo completo; bits/píxel y error derivados. Codificación: tiempo de
                pared de una ejecución, incluido arranque del proceso y E/S; excluye la medida. No es un
                benchmark estadístico.
              </p>
            </details>
            <details className="comparison-details">
              <summary>Condiciones, archivos y límites de interpretación</summary>
              <p>
                Referencia: {report.referenceName}
                <br />
                Carpeta: {report.directory}
                <br />
                Motor: {report.engine.version}
              </p>
              <p>
                RGB8 del primer fotograma, sin redimensionar, sin alfa ni gestión ICC/HDR. MSE = Σ(A − B)² /
                (3WH); PSNR = 10 log₁₀(255²/MSE), con PSNR infinito si MSE es cero. No mide calidad perceptual
                ni demuestra conservación de todas las propiedades originales.
              </p>
              <p>
                No equipares valores de calidad entre codificadores ni atribuyas todo el error al estándar:
                también influyen color, submuestreo y profundidad. Usa contenido representativo y examina los
                mapas de diferencias.
              </p>
              <ul className="comparison-warnings">
                {report.warnings.map((warning, index) => (
                  <li key={index}>{warning}</li>
                ))}
              </ul>
              <p>
                Los informes conservan parámetros y resultados parciales. JSON incluye procedencia detallada y
                puede contener rutas locales. Guarda los archivos junto a sus informes para repetir el
                estudio.
              </p>
            </details>
          </>
        )}
      </div>
    </section>
  );
}
