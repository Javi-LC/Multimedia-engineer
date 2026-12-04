import { useEffect, useMemo, useRef, useState } from 'react';
import { Download, ScanSearch } from 'lucide-react';
import type { ComparisonRegion, ComparisonRegionRequest, ComparisonResult } from '../../shared/comparison';
import '../microscope.css';

type Point = { x: number; y: number };
type Zoom = 'fit' | '4' | '8' | '16';
const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value));
const number = (value: number, digits = 4) =>
  value !== 0 && Math.abs(value) < 10 ** -digits
    ? value.toExponential(3).replace('.', ',')
    : value.toLocaleString('es-ES', { maximumFractionDigits: digits });
const errorMessage = (cause: unknown) =>
  cause instanceof Error
    ? cause.message.replace(/^Error invoking remote method '[^']+': Error: /, '')
    : String(cause);
const decode = (value: string) => Uint8Array.from(atob(value), (character) => character.charCodeAt(0));

function NativeCanvas({
  rgb,
  width,
  height,
  title,
  testId,
  grid,
  selected,
  select,
  zoom,
  synchronize,
  frameRef,
}: {
  rgb: Uint8Array;
  width: number;
  height: number;
  title: string;
  testId: string;
  grid: boolean;
  selected: Point;
  select: (point: Point) => void;
  zoom: Zoom;
  synchronize: (element: HTMLDivElement) => void;
  frameRef: (element: HTMLDivElement | null) => void;
}) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const frame = useRef<HTMLDivElement>(null);
  const [fitScale, setFitScale] = useState(1);
  useEffect(() => {
    const element = frame.current;
    if (!element) return;
    const resize = () =>
      setFitScale(Math.max(1, Math.min(element.clientWidth / width, element.clientHeight / height)));
    const observer = new ResizeObserver(resize);
    observer.observe(element);
    resize();
    return () => observer.disconnect();
  }, [width, height]);
  const scale = zoom === 'fit' ? fitScale : Number(zoom);
  useEffect(() => {
    const element = frame.current;
    if (!element) return;
    const left = selected.x * scale,
      right = (selected.x + 1) * scale;
    const top = selected.y * scale,
      bottom = (selected.y + 1) * scale;
    if (left < element.scrollLeft) element.scrollLeft = left;
    else if (right > element.scrollLeft + element.clientWidth)
      element.scrollLeft = right - element.clientWidth;
    if (top < element.scrollTop) element.scrollTop = top;
    else if (bottom > element.scrollTop + element.clientHeight)
      element.scrollTop = bottom - element.clientHeight;
  }, [selected.x, selected.y, scale]);
  useEffect(() => {
    const context = canvas.current?.getContext('2d');
    if (!context) return;
    const pixels = context.createImageData(width, height);
    for (let index = 0; index < width * height; index++) {
      pixels.data.set(rgb.subarray(index * 3, index * 3 + 3), index * 4);
      pixels.data[index * 4 + 3] = 255;
    }
    context.putImageData(pixels, 0, 0);
  }, [rgb, width, height]);
  const gridPath = useMemo(() => {
    const segments = [];
    for (let x = 1; x < width; x++) segments.push(`M${x} 0V${height}`);
    for (let y = 1; y < height; y++) segments.push(`M0 ${y}H${width}`);
    return segments.join('');
  }, [width, height]);
  return (
    <figure className="microscope-view">
      <figcaption>{title}</figcaption>
      <div
        className="microscope-frame"
        ref={(element) => {
          frame.current = element;
          frameRef(element);
        }}
        onScroll={(event) => synchronize(event.currentTarget)}
      >
        <div className="microscope-image" style={{ width: width * scale }}>
          <canvas
            ref={canvas}
            width={width}
            height={height}
            data-testid={testId}
            role="img"
            aria-label={`${title}; selecciona un píxel con clic o flechas`}
            tabIndex={0}
            onClick={(event) => {
              const rect = event.currentTarget.getBoundingClientRect();
              select({
                x: clamp(Math.floor(((event.clientX - rect.left) / rect.width) * width), 0, width - 1),
                y: clamp(Math.floor(((event.clientY - rect.top) / rect.height) * height), 0, height - 1),
              });
            }}
            onKeyDown={(event) => {
              const offsets: Record<string, Point> = {
                ArrowLeft: { x: -1, y: 0 },
                ArrowRight: { x: 1, y: 0 },
                ArrowUp: { x: 0, y: -1 },
                ArrowDown: { x: 0, y: 1 },
              };
              const offset = offsets[event.key];
              if (!offset) return;
              event.preventDefault();
              select({
                x: clamp(selected.x + offset.x, 0, width - 1),
                y: clamp(selected.y + offset.y, 0, height - 1),
              });
            }}
          />
          <svg className="microscope-overlay" viewBox={`0 0 ${width} ${height}`} aria-hidden="true">
            {grid && <path d={gridPath} className="microscope-grid" />}
            <rect
              x={selected.x + 0.05}
              y={selected.y + 0.05}
              width={0.9}
              height={0.9}
              className="microscope-pixel-outline"
            />
          </svg>
        </div>
      </div>
    </figure>
  );
}

export function PixelMicroscope({ result, focus }: { result: ComparisonResult; focus?: Point }) {
  const nativeWidth = result.reference.width;
  const nativeHeight = result.reference.height;
  const [centerX, setCenterX] = useState(String(Math.floor(nativeWidth / 2)));
  const [centerY, setCenterY] = useState(String(Math.floor(nativeHeight / 2)));
  const [edge, setEdge] = useState(16);
  const [zoom, setZoom] = useState<Zoom>('fit');
  const [grid, setGrid] = useState(false);
  const [gain, setGain] = useState(4);
  const [localPoint, setLocalPoint] = useState<Point>();
  const [loaded, setLoaded] = useState<{ key: string; data: ComparisonRegion }>();
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [revision, setRevision] = useState(0);
  const [exporting, setExporting] = useState(false);
  const frames = useRef<(HTMLDivElement | null)[]>([]);
  const latestKey = useRef('');

  useEffect(() => {
    if (!focus) return;
    setCenterX(String(clamp(Math.floor(focus.x), 0, nativeWidth - 1)));
    setCenterY(String(clamp(Math.floor(focus.y), 0, nativeHeight - 1)));
    setLocalPoint(undefined);
  }, [focus, nativeWidth, nativeHeight]);

  const cx = Number(centerX),
    cy = Number(centerY);
  const valid =
    centerX.trim() !== '' &&
    centerY.trim() !== '' &&
    Number.isInteger(cx) &&
    Number.isInteger(cy) &&
    cx >= 0 &&
    cx < nativeWidth &&
    cy >= 0 &&
    cy < nativeHeight;
  const regionWidth = Math.min(edge, nativeWidth),
    regionHeight = Math.min(edge, nativeHeight);
  const request: ComparisonRegionRequest = {
    comparisonId: result.id,
    x: clamp(cx - Math.floor(regionWidth / 2), 0, nativeWidth - regionWidth),
    y: clamp(cy - Math.floor(regionHeight / 2), 0, nativeHeight - regionHeight),
    width: regionWidth,
    height: regionHeight,
  };
  const key = JSON.stringify([request, valid, revision]);
  latestKey.current = key;
  const data = loaded?.key === key ? loaded.data : undefined;
  const pending = valid && !data && !error;

  useEffect(() => {
    setLoaded(undefined);
    setError('');
    setNotice('');
    setLocalPoint(undefined);
    if (!valid) return;
    let disposed = false;
    void window.engineer
      .comparisonRegion(request)
      .then((next) => {
        if (!disposed && latestKey.current === key) setLoaded({ key, data: next });
      })
      .catch((cause) => {
        if (!disposed && latestKey.current === key) setError(errorMessage(cause));
      });
    return () => {
      disposed = true;
    };
  }, [key]);

  const samples = useMemo(() => {
    if (!data) return undefined;
    const reference = decode(data.referenceRgb),
      candidate = decode(data.candidateRgb);
    const difference = Uint8Array.from(reference, (value, index) =>
      Math.min(255, Math.abs(value - candidate[index]) * gain),
    );
    return [reference, candidate, difference];
  }, [data, gain]);
  const selected: Point = localPoint ?? {
    x: clamp(cx - request.x, 0, regionWidth - 1),
    y: clamp(cy - request.y, 0, regionHeight - 1),
  };
  const pixelOffset = (selected.y * regionWidth + selected.x) * 3;
  const referencePixel = samples?.[0].slice(pixelOffset, pixelOffset + 3);
  const candidatePixel = samples?.[1].slice(pixelOffset, pixelOffset + 3);
  const synchronize = (origin: HTMLDivElement) => {
    for (const frame of frames.current) {
      if (!frame || frame === origin) continue;
      if (frame.scrollLeft !== origin.scrollLeft) frame.scrollLeft = origin.scrollLeft;
      if (frame.scrollTop !== origin.scrollTop) frame.scrollTop = origin.scrollTop;
    }
  };
  const exportRegion = async () => {
    if (!data || exporting) return;
    const exportKey = key;
    const savedRequest = { comparisonId: data.comparisonId, ...data.region };
    setExporting(true);
    setError('');
    try {
      const saved = await window.engineer.exportComparisonRegion(savedRequest);
      if (latestKey.current === exportKey)
        setNotice(saved ? 'Informe de región guardado.' : 'Exportación cancelada.');
    } catch (cause) {
      if (latestKey.current === exportKey) setError(errorMessage(cause));
    } finally {
      setExporting(false);
    }
  };
  return (
    <section className="microscope" aria-label="Microscopio de píxeles nativos">
      <div className="comparison-section-title">
        <span>
          <ScanSearch size={13} /> MICROSCOPIO / REGIÓN NATIVA
        </span>
        <span>Píxeles nativos · RGB8 normalizado</span>
      </div>
      <p className="comparison-measure-note">
        Selecciona un punto en la vista general o indica sus coordenadas. Las tres lupas muestran los mismos
        píxeles medidos, sin reducir la región. Origen (0, 0): esquina superior izquierda.
      </p>
      <div className="microscope-controls">
        <label>
          Centro X
          <input
            type="number"
            aria-label="Centro X"
            min={0}
            max={nativeWidth - 1}
            step={1}
            value={centerX}
            onChange={(event) => {
              setCenterX(event.target.value);
              setLocalPoint(undefined);
            }}
          />
        </label>
        <label>
          Centro Y
          <input
            type="number"
            aria-label="Centro Y"
            min={0}
            max={nativeHeight - 1}
            step={1}
            value={centerY}
            onChange={(event) => {
              setCenterY(event.target.value);
              setLocalPoint(undefined);
            }}
          />
        </label>
        <label>
          Lado de la región
          <select
            aria-label="Lado de la región"
            value={edge}
            onChange={(event) => setEdge(Number(event.target.value))}
          >
            {[8, 16, 32, 64, 128].map((value) => (
              <option key={value} value={value}>
                {value} píxeles
              </option>
            ))}
          </select>
        </label>
        <label>
          Escala de la lupa
          <select
            aria-label="Escala de la lupa"
            value={zoom}
            onChange={(event) => setZoom(event.target.value as Zoom)}
          >
            <option value="fit">Ajustar región</option>
            {[4, 8, 16].map((value) => (
              <option key={value} value={value}>
                {value}× por píxel
              </option>
            ))}
          </select>
        </label>
        <label>
          Ganancia de la lupa
          <select
            aria-label="Ganancia de la lupa"
            value={gain}
            onChange={(event) => setGain(Number(event.target.value))}
          >
            {[1, 4, 16].map((value) => (
              <option key={value} value={value}>
                {value}× diferencia
              </option>
            ))}
          </select>
        </label>
        <label className="microscope-grid-control">
          <input type="checkbox" checked={grid} onChange={(event) => setGrid(event.target.checked)} />
          Cuadrícula
        </label>
      </div>
      {!valid && (
        <p className="comparison-alert" role="alert">
          Introduce coordenadas enteras: X entre 0 y {nativeWidth - 1}, Y entre 0 y {nativeHeight - 1}.
        </p>
      )}
      {error && (
        <div className="comparison-alert error-text" role="alert">
          {error} <button onClick={() => setRevision((value) => value + 1)}>Reintentar región</button>
        </div>
      )}
      <p className="microscope-status" role="status" aria-live="polite">
        {pending ? 'Leyendo la región de las muestras medidas…' : notice}
      </p>
      {data && samples && referencePixel && candidatePixel && (
        <>
          <div className="microscope-region-heading">
            <code data-testid="roi-coordinates">
              x={data.region.x}, y={data.region.y} · {data.region.width} × {data.region.height} píxeles
            </code>
            <button disabled={exporting} onClick={() => void exportRegion()}>
              <Download size={12} /> Exportar región JSON
            </button>
          </div>
          <div className="microscope-views">
            {(['A · referencia', 'B · candidato', '|A − B| · diferencia'] as const).map((title, index) => (
              <NativeCanvas
                key={title}
                title={title}
                testId={['microscope-a', 'microscope-b', 'microscope-difference'][index]}
                rgb={samples[index]}
                width={data.region.width}
                height={data.region.height}
                grid={grid}
                selected={selected}
                select={setLocalPoint}
                zoom={zoom}
                synchronize={synchronize}
                frameRef={(element) => {
                  frames.current[index] = element;
                }}
              />
            ))}
          </div>
          <p className="comparison-measure-note">
            Clic o flechas en cualquiera de las lupas seleccionan el mismo píxel en las tres. Cuadrícula y
            ganancia modifican solo la vista; diferencia = min(255, |A − B| × {gain}).
          </p>
          <div className="microscope-readout" data-testid="pixel-values">
            <strong>
              Píxel ({data.region.x + selected.x}, {data.region.y + selected.y})
            </strong>
            <span>A RGB: {[...referencePixel].join(', ')}</span>
            <span>B RGB: {[...candidatePixel].join(', ')}</span>
            <span>
              Δ B − A:{' '}
              {[...candidatePixel]
                .map((value, index) => {
                  const delta = value - referencePixel[index];
                  return delta > 0 ? `+${delta}` : String(delta);
                })
                .join(', ')}
            </span>
            <span>
              |Δ|:{' '}
              {[...candidatePixel].map((value, index) => Math.abs(value - referencePixel[index])).join(', ')}
            </span>
          </div>
          <div className="microscope-metrics" aria-label="Métricas de la región RGB8">
            <div>
              <span>MSE de región</span>
              <strong data-testid="roi-mse">{number(data.metrics.mse)}</strong>
              <small>niveles² · menor error ↓</small>
            </div>
            <div>
              <span>MAE de región</span>
              <strong>{number(data.metrics.mae)}</strong>
              <small>niveles de código</small>
            </div>
            <div>
              <span>PSNR de región</span>
              <strong data-testid="roi-psnr">
                {data.metrics.psnrDb === null ? '∞' : number(data.metrics.psnrDb, 2)} <small>dB</small>
              </strong>
              <small>Pico 255 · mayor relación ↑</small>
            </div>
          </div>
          <p className="comparison-measure-note">
            Región: {data.metrics.totalPixels} píxeles; {data.metrics.changedPixels} con algún canal distinto;
            máximo |Δ| = {data.metrics.maxAbsoluteError}. Estas métricas corresponden solo al rectángulo
            indicado, no a la imagen completa.
          </p>
        </>
      )}
      <details className="comparison-details microscope-limits">
        <summary>Dominio y conservación de la región</summary>
        <p>
          Son muestras RGB8 del análisis realizado, no necesariamente la profundidad original del archivo. Se
          excluye alfa, ICC y HDR. Solo la última comparación conserva sus píxeles nativos en memoria; repetir
          un análisis sustituye esas muestras. La región conserva los valores medidos aunque cambie el archivo
          después: vuelve a calcular la comparación para analizar su estado actual.
        </p>
      </details>
    </section>
  );
}
