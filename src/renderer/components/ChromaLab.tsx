import { useEffect, useMemo, useRef, useState } from 'react';
import { ArrowRight, Lightbulb } from 'lucide-react';
import {
  createChromaModel,
  inspectChromaPixel,
  type ChromaMode,
  type ChromaExample,
} from '../../shared/chroma';
import { containedImagePoint } from '../../shared/image-coordinates';
import '../comparison.css';
import '../academy.css';
import '../chroma.css';

type Model = ReturnType<typeof createChromaModel>;
type Point = { x: number; y: number };
type Stage = 'predict' | 'observe' | 'explain';
const number = (value: number, digits = 2) =>
  value.toLocaleString('es-ES', { maximumFractionDigits: digits });
const signed = (value: number) => `${value > 0 ? '+' : ''}${number(value)}`;
const clamp = (value: number, min: number, max: number) => Math.max(min, Math.min(max, value));
const formatMode = (mode: ChromaMode) => mode.split('').join(':');

function planeImage(values: Float64Array, offset = 0) {
  const rgb = new Uint8Array(values.length * 3);
  for (let i = 0; i < values.length; i++) {
    const value = clamp(Math.round(values[i] + offset), 0, 255);
    rgb.set([value, value, value], i * 3);
  }
  return rgb;
}

function PixelImage({
  rgb,
  width,
  height,
  title,
  caption,
  testId,
  select,
  footprint,
}: {
  rgb: Uint8Array;
  width: number;
  height: number;
  title: string;
  caption?: string;
  testId: string;
  select?: (point: Point) => void;
  footprint?: { x: number; y: number; width: number; height: number };
}) {
  const canvas = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const context = canvas.current?.getContext('2d');
    if (!context) return;
    const output = context.createImageData(width, height);
    for (let i = 0; i < width * height; i++) {
      output.data.set(rgb.subarray(i * 3, i * 3 + 3), i * 4);
      output.data[i * 4 + 3] = 255;
    }
    context.putImageData(output, 0, 0);
  }, [rgb, width, height]);
  return (
    <figure className="chroma-image">
      <figcaption>
        <strong>{title}</strong>
        <span>{caption ?? `${width} × ${height}`}</span>
      </figcaption>
      <div className="chroma-image-frame">
        <canvas
          ref={canvas}
          width={width}
          height={height}
          role="img"
          aria-label={title}
          data-testid={testId}
          onClick={
            select
              ? (event) => {
                  const rect = event.currentTarget.getBoundingClientRect();
                  const point = containedImagePoint(
                    event.clientX - rect.left,
                    event.clientY - rect.top,
                    rect.width,
                    rect.height,
                    width,
                    height,
                  );
                  if (point) select(point);
                }
              : undefined
          }
        />
        {footprint && (
          <svg className="chroma-footprint" viewBox={`0 0 ${width} ${height}`} aria-hidden="true">
            <rect x={footprint.x} y={footprint.y} width={footprint.width} height={footprint.height} />
          </svg>
        )}
      </div>
    </figure>
  );
}

function SamplingGrid({ model, point }: { model: Model; point: Point }) {
  const x0 = Math.floor(point.x / 4) * 4;
  const y0 = Math.floor(point.y / 2) * 2;
  const groups = [
    {
      title: 'Y′ · 8 muestras',
      start: 12,
      stepX: 1,
      stepY: 1,
      plane: model.planes.y,
      width: model.width,
      offset: 0,
    },
    {
      title: `Cb · ${8 / (model.sampling.stepX * model.sampling.stepY)} muestras`,
      start: 232,
      stepX: model.sampling.stepX,
      stepY: model.sampling.stepY,
      plane: model.reduced.cb,
      width: model.reduced.width,
      offset: 128,
    },
    {
      title: `Cr · ${8 / (model.sampling.stepX * model.sampling.stepY)} muestras`,
      start: 452,
      stepX: model.sampling.stepX,
      stepY: model.sampling.stepY,
      plane: model.reduced.cr,
      width: model.reduced.width,
      offset: 128,
    },
  ];
  return (
    <figure className="chroma-sampling">
      <figcaption>
        Quién comparte color · ventana de 4 × 2 píxeles en ({x0}, {y0})
      </figcaption>
      <svg
        viewBox="0 0 652 153"
        role="img"
        aria-label="Cuadrícula de muestras Y prima Cb y Cr"
        data-testid="chroma-grid"
      >
        <desc>
          Y prima conserva ocho muestras. Los rectángulos Cb y Cr abarcan los píxeles que comparten una media
          de crominancia.
        </desc>
        {groups.map((group) => (
          <g key={group.title}>
            <text x={group.start + 90} y={17} textAnchor="middle" className="chroma-grid-title">
              {group.title}
            </text>
            {Array.from({ length: 2 / group.stepY }, (_, row) =>
              Array.from({ length: 4 / group.stepX }, (_, col) => {
                const px = col * group.stepX,
                  py = row * group.stepY;
                const value =
                  group.plane[
                    Math.floor((y0 + py) / group.stepY) * group.width + Math.floor((x0 + px) / group.stepX)
                  ];
                const gray = clamp(Math.round(value + group.offset), 0, 255);
                const active =
                  point.x >= x0 + px &&
                  point.x < x0 + px + group.stepX &&
                  point.y >= y0 + py &&
                  point.y < y0 + py + group.stepY;
                return (
                  <g key={`${col}-${row}`}>
                    <rect
                      x={group.start + px * 45}
                      y={31 + py * 36}
                      width={group.stepX * 45}
                      height={group.stepY * 36}
                      fill={`rgb(${gray} ${gray} ${gray})`}
                      stroke={active ? '#49e2f4' : '#71838c'}
                      strokeWidth={active ? 2 : 0.7}
                    />
                    <text
                      x={group.start + (px + group.stepX / 2) * 45}
                      y={35 + (py + group.stepY / 2) * 36}
                      textAnchor="middle"
                      style={{ fill: gray >= 140 ? '#122029' : '#f1f8fa' }}
                    >
                      {number(value, 1)}
                    </text>
                  </g>
                );
              }),
            )}
            <text x={group.start + 90} y={123} textAnchor="middle">
              {group.stepX} × {group.stepY} píxeles por muestra
            </text>
          </g>
        ))}
        <text x={326} y={147} textAnchor="middle" className="chroma-grid-note">
          El contorno cian sigue el píxel elegido; cada número es una muestra calculada.
        </text>
      </svg>
    </figure>
  );
}

export function ChromaLab() {
  const [mode, setMode] = useState<ChromaMode>('444');
  const [example, setExample] = useState<ChromaExample>('color-edges');
  const [gain, setGain] = useState(4);
  const [stage, setStage] = useState<Stage>('predict');
  const [xText, setXText] = useState('97');
  const [yText, setYText] = useState('47');
  const [prediction, setPrediction] = useState('');
  const [conclusion, setConclusion] = useState('');
  const model = useMemo(() => createChromaModel(example, mode), [example, mode]);
  const x = Number(xText),
    y = Number(yText);
  const valid =
    xText.trim() !== '' &&
    yText.trim() !== '' &&
    Number.isInteger(x) &&
    Number.isInteger(y) &&
    x >= 0 &&
    x < model.width &&
    y >= 0 &&
    y < model.height;
  const point = { x: valid ? x : 0, y: valid ? y : 0 };
  const trace = inspectChromaPixel(model, point.x, point.y);
  const select = (next: Point) => {
    setXText(String(next.x));
    setYText(String(next.y));
  };
  const difference = useMemo(
    () =>
      Uint8Array.from(model.originalRgb, (value, index) =>
        Math.min(255, Math.abs(value - model.reconstructedRgb[index]) * gain),
      ),
    [model, gain],
  );
  const displays = useMemo(
    () => ({
      y: planeImage(model.planes.y),
      cb: planeImage(model.reduced.cb, 128),
      cr: planeImage(model.reduced.cr, 128),
    }),
    [model],
  );
  const patch = useMemo(() => {
    const width = 16,
      height = 8;
    const left = clamp(point.x - 8, 0, model.width - width),
      top = clamp(point.y - 4, 0, model.height - height);
    const source = new Uint8Array(width * height * 3),
      reconstructed = new Uint8Array(source.length);
    for (let row = 0; row < height; row++) {
      const start = ((top + row) * model.width + left) * 3;
      source.set(model.originalRgb.subarray(start, start + width * 3), row * width * 3);
      reconstructed.set(model.reconstructedRgb.subarray(start, start + width * 3), row * width * 3);
    }
    return { width, height, left, top, source, reconstructed };
  }, [model, point.x, point.y]);
  const footprint = {
    x: trace.footprint.x - patch.left,
    y: trace.footprint.y - patch.top,
    width: trace.footprint.width,
    height: trace.footprint.height,
  };
  const guidance: Record<Stage, { title: string; text: string }> = {
    predict: {
      title: '¿Qué bordes necesitan más detalle de color?',
      text: 'Predice qué cambiará al compartir crominancia entre vecinos. Compara después líneas de color, texto y un ejemplo en gris; observa si el tamaño de la imagen cambia.',
    },
    observe: {
      title: `${formatMode(mode)}: un par Cb/Cr por ${model.sampling.stepX} × ${model.sampling.stepY} píxeles`,
      text: `Y′ conserva sus ${model.width} × ${model.height} muestras. Cb y Cr tienen ${model.reduced.width} × ${model.reduced.height} cada uno. Selecciona un borde y sigue la misma región en las imágenes, las lupas y la cuadrícula.`,
    },
    explain: {
      title:
        mode === '444'
          ? 'Sin compartir crominancia entre píxeles'
          : 'Los vecinos conservan Y′, pero comparten crominancia media',
      text:
        mode === '444'
          ? 'La matriz y su inversa reconstruyen esta entrada RGB8 sin error. Al pasar a 4:2:2 o 4:2:0 se promedian componentes de color, manteniendo las muestras Y′.'
          : 'El bloque seleccionado comparte un valor Cb y un valor Cr. Las variaciones de color dentro del bloque se pierden en este modelo. En gris, la crominancia es neutra y compartirla no introduce error.',
    },
  };
  return (
    <section className="pane academy-lab chroma-lab" aria-label="Academy de crominancia">
      <div className="comparison-scroll academy-scroll">
        <div className="lab-heading">
          <h1>Crominancia</h1>
          <span>Modelo didáctico</span>
        </div>
        <p className="lab-prompt">Cambia el muestreo y mira el mismo borde en ambas lupas.</p>
        <div className="chroma-controls">
          <label>
            Ejemplo
            <select
              aria-label="Ejemplo de crominancia"
              value={example}
              onChange={(event) => {
                setExample(event.target.value as ChromaExample);
                setStage('observe');
              }}
            >
              <option value="color-edges">Bordes y texto de color</option>
              <option value="grayscale">Detalle en gris</option>
              <option value="chroma-checker">Alternancia de color</option>
            </select>
          </label>
          <div className="chroma-mode-picker" role="group" aria-label="Submuestreo de crominancia">
            {(['444', '422', '420'] as const).map((value) => (
              <button
                key={value}
                aria-pressed={mode === value}
                onClick={() => {
                  setMode(value);
                  setStage('observe');
                }}
              >
                <svg width="32" height="20" viewBox="0 0 32 20" aria-hidden="true">
                  <path d="M0.5 0.5H31.5V19.5H0.5Z M16 0V20 M0 10H32" />
                  {(value === '444'
                    ? [
                        [8, 5],
                        [24, 5],
                        [8, 15],
                        [24, 15],
                      ]
                    : value === '422'
                      ? [
                          [16, 5],
                          [16, 15],
                        ]
                      : [[16, 10]]
                  ).map(([x, y]) => (
                    <circle key={`${x},${y}`} cx={x} cy={y} r="2.5" />
                  ))}
                </svg>
                {formatMode(value)}
              </button>
            ))}
          </div>
        </div>
        <div className="lesson-image-stage">
          <div className="chroma-main-images">
            <PixelImage
              rgb={model.originalRgb}
              width={model.width}
              height={model.height}
              title="A / Ejemplo RGB8"
              testId="chroma-original"
              select={select}
              footprint={valid ? trace.footprint : undefined}
            />
            <PixelImage
              rgb={model.reconstructedRgb}
              width={model.width}
              height={model.height}
              title={`B / Reconstrucción ${formatMode(mode)}`}
              testId="chroma-reconstructed"
              select={select}
              footprint={valid ? trace.footprint : undefined}
            />
          </div>
          {valid && (
            <div className="lesson-loupe">
              <h2 className="lab-subheading">Lupa</h2>
              <div className="chroma-zoom">
                <PixelImage
                  rgb={patch.source}
                  width={patch.width}
                  height={patch.height}
                  title="A · Original"
                  testId="chroma-zoom-original"
                  footprint={footprint}
                />
                <PixelImage
                  rgb={patch.reconstructed}
                  width={patch.width}
                  height={patch.height}
                  title="B · Resultado"
                  testId="chroma-zoom-reconstructed"
                  footprint={footprint}
                />
              </div>
            </div>
          )}
        </div>
        {example === 'chroma-checker' && (
          <p className="comparison-measure-note">
            Izquierda: alternancia horizontal. Derecha: alternancia vertical.
          </p>
        )}
        <div className="academy-metrics" aria-label="Resultados del modelo de crominancia">
          <div>
            <span>MSE RGB8</span>
            <strong data-testid="chroma-mse">{number(model.metrics.mse, 4)}</strong>
            <small>Todos los píxeles · niveles²</small>
          </div>
          <div>
            <span>PSNR RGB8</span>
            <strong data-testid="chroma-psnr">
              {model.metrics.psnrDb === null ? '∞' : number(model.metrics.psnrDb)} <small>dB</small>
            </strong>
            <small>{model.metrics.changedPixels} píxeles distintos</small>
          </div>
          <div>
            <span>Muestras de componentes</span>
            <strong data-testid="chroma-samples">{number(model.samples.total, 0)}</strong>
            <small>{number(model.samples.relativeTo444 * 100, 1)} % de 4:4:4 · no bytes</small>
          </div>
        </div>
        <details className="lab-disclosure">
          <summary>Muestras del píxel seleccionado</summary>
          <div className="chroma-pixel-controls">
            <label>
              Píxel X de crominancia
              <input
                type="number"
                min={0}
                max={model.width - 1}
                step={1}
                aria-label="Píxel X de crominancia"
                value={xText}
                onChange={(event) => setXText(event.target.value)}
              />
            </label>
            <label>
              Píxel Y de crominancia
              <input
                type="number"
                min={0}
                max={model.height - 1}
                step={1}
                aria-label="Píxel Y de crominancia"
                value={yText}
                onChange={(event) => setYText(event.target.value)}
              />
            </label>
          </div>
          {!valid ? (
            <p role="alert" className="comparison-alert">
              Introduce coordenadas enteras dentro de {model.width} × {model.height}.
            </p>
          ) : (
            <>
              <div className="chroma-trace" data-testid="chroma-pixel-detail">
                <strong>
                  Píxel ({point.x}, {point.y}) · bloque ({trace.footprint.x}, {trace.footprint.y}),{' '}
                  {trace.footprint.width} × {trace.footprint.height}
                </strong>
                <div className="chroma-trace-values">
                  <span>A RGB: {trace.sourceRGB.join(', ')}</span>
                  <ArrowRight size={15} aria-hidden="true" />
                  <span>B RGB: {trace.reconstructedRGB.join(', ')}</span>
                  <span>Δ B − A: {trace.errorRGB.map(signed).join(', ')}</span>
                </div>
                <dl>
                  <dt>Y′ / se conserva</dt>
                  <dd>
                    {number(trace.sourceYCbCr[0])} → {number(trace.retainedYCbCr[0])}
                  </dd>
                  <dt>Cb / media del bloque</dt>
                  <dd>
                    {signed(trace.sourceYCbCr[1])} → {signed(trace.retainedYCbCr[1])}
                  </dd>
                  <dt>Cr / media del bloque</dt>
                  <dd>
                    {signed(trace.sourceYCbCr[2])} → {signed(trace.retainedYCbCr[2])}
                  </dd>
                </dl>
              </div>
              <SamplingGrid model={model} point={point} />
            </>
          )}
        </details>
        <details className="lab-disclosure">
          <summary>Mapa de error y planos de color</summary>
          <div className="chroma-controls">
            <label>
              Ganancia del error cromático
              <select
                aria-label="Ganancia del error cromático"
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
          </div>
          <div className="lab-detail-image">
            <PixelImage
              rgb={difference}
              width={model.width}
              height={model.height}
              title={`|B − A| / Error ×${gain}`}
              caption="negro = igualdad"
              testId="chroma-error"
              select={select}
              footprint={valid ? trace.footprint : undefined}
            />
          </div>
          <div className="comparison-section-title">
            <span>Luma y crominancia</span>
            <span>Y′ permanece a resolución completa</span>
          </div>
          <div className="chroma-planes">
            <PixelImage
              rgb={displays.y}
              width={model.width}
              height={model.height}
              title="Y′ / Luma"
              testId="plane-y"
            />
            <PixelImage
              rgb={displays.cb}
              width={model.reduced.width}
              height={model.reduced.height}
              title="Cb / Diferencia azul"
              testId="plane-cb"
            />
            <PixelImage
              rgb={displays.cr}
              width={model.reduced.width}
              height={model.reduced.height}
              title="Cr / Diferencia roja"
              testId="plane-cr"
            />
          </div>
          <p className="comparison-measure-note">
            Los planos se amplían para verlos. Y′ se dibuja como gris 0–255; Cb y Cr son valores con signo y
            se dibujan como gris = clamp(round(componente + 128)). Gris 128 representa crominancia neutra. Y′
            es luma de códigos RGB, no luminancia física.
          </p>
          <div className="comparison-section-title">
            <span>02 / SIGUE UN PÍXEL Y SU BLOQUE</span>
            <span>Origen (0, 0): arriba a la izquierda</span>
          </div>
        </details>
        <details className="lab-disclosure">
          <summary>Práctica guiada</summary>
          <nav className="academy-steps" aria-label="Pasos de crominancia">
            {(
              [
                ['predict', '1 / Predecir'],
                ['observe', '2 / Observar'],
                ['explain', '3 / Explicar'],
              ] as const
            ).map(([value, label]) => (
              <button
                key={value}
                aria-pressed={stage === value}
                className={stage === value ? 'selected' : ''}
                onClick={() => setStage(value)}
              >
                {label}
              </button>
            ))}
          </nav>
          <div className="academy-guidance">
            <Lightbulb size={18} />
            <div>
              <strong>{guidance[stage].title}</strong>
              <p>{guidance[stage].text}</p>
            </div>
          </div>
          {stage === 'predict' && (
            <label className="academy-note">
              Mi predicción de crominancia
              <input
                aria-label="Mi predicción de crominancia"
                value={prediction}
                maxLength={500}
                onChange={(event) => setPrediction(event.target.value)}
                placeholder="Creo que las líneas finas de color…"
              />
            </label>
          )}
          {stage === 'explain' && (
            <label className="academy-note">
              Mi explicación de crominancia
              <textarea
                aria-label="Mi explicación de crominancia"
                value={conclusion}
                maxLength={1500}
                onChange={(event) => setConclusion(event.target.value)}
                placeholder="Los bordes cambian porque…"
              />
              <small>
                Las notas duran mientras esta práctica permanece abierta; todavía no se guardan como proyecto.
              </small>
            </label>
          )}
        </details>
        <details className="comparison-details">
          <summary>Matriz, muestreo y límites del modelo</summary>
          <p>
            Modelo didáctico de rango completo con coeficientes Kr = 0,299, Kb = 0,114, Kg = 0,587. Y′ = KrR′
            + KgG′ + KbB′; Cb = (B′ − Y′)/(2(1 − Kb)); Cr = (R′ − Y′)/(2(1 − Kr)). Las componentes son
            flotantes: no se cuantizan a enteros antes de reconstruir RGB8.
          </p>
          <p>
            Se promedian Cb y Cr en bloques alineados con (0, 0): 1 × 1, 2 × 1 o 2 × 2. La reconstrucción
            replica la media por vecino más próximo; Y′ se conserva. RGB se limita y redondea al final. Son
            coeficientes asociados a BT.601, sin implementar su codificación digital de rango limitado ni
            todos los posicionamientos y filtros de un códec real. Y′ se conserva como plano; el recorte y el
            redondeo del RGB8 final pueden cambiar la luma recalculada desde B.
          </p>
          <p>
            Las métricas usan los mismos RGB8 dibujados. El número de muestras describe componentes del
            modelo, no tamaño de archivo ni bitrate. No se ejecuta JPEG, no se aplica gestión ICC/HDR y no se
            evalúa calidad perceptual. El orden y el filtro elegidos influyen en el error.
          </p>
        </details>
      </div>
    </section>
  );
}
