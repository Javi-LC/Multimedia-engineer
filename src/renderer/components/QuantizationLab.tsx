import { useEffect, useMemo, useRef, useState } from 'react';
import { ArrowRight, Lightbulb } from 'lucide-react';
import { createQuantizationModel, type DitherMode, type QuantizationModel } from '../../shared/quantization';
import '../comparison.css';
import '../academy.css';

const number = (value: number, digits = 3) =>
  value.toLocaleString('es-ES', { maximumFractionDigits: digits });
const signed = (value: number) => `${value > 0 ? '+' : ''}${value}`;
type Stage = 'predict' | 'observe' | 'explain';

function RampImage({
  model,
  kind,
  gain,
  selected,
  selectedY,
  select,
}: {
  model: QuantizationModel;
  kind: 'original' | 'quantized' | 'error';
  gain: number;
  selected: number;
  selectedY: number;
  select: (x: number, y: number) => void;
}) {
  const canvas = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const context = canvas.current?.getContext('2d');
    if (!context) return;
    const output = context.createImageData(model.width, model.height);
    for (let pixel = 0; pixel < model.width * model.height; pixel++) {
      for (let channel = 0; channel < 3; channel++) {
        const offset = pixel * 3 + channel;
        output.data[pixel * 4 + channel] =
          kind === 'original'
            ? model.originalRgb[offset]
            : kind === 'quantized'
              ? model.reconstructedRgb[offset]
              : Math.min(255, Math.abs(model.originalRgb[offset] - model.reconstructedRgb[offset]) * gain);
      }
      output.data[pixel * 4 + 3] = 255;
    }
    context.putImageData(output, 0, 0);
  }, [model, kind, gain]);
  const label =
    kind === 'original'
      ? 'A / Degradado original'
      : kind === 'quantized'
        ? 'B / Reconstrucción cuantizada'
        : `|B − A| / Error absoluto ×${gain}`;
  return (
    <figure className="academy-ramp">
      <figcaption>
        <strong>{label}</strong>
        <span>
          {kind === 'error' ? 'negro = igualdad' : `${kind === 'original' ? 256 : model.levels} niveles`}
        </span>
      </figcaption>
      <div className="academy-ramp-frame">
        <canvas
          ref={canvas}
          width={model.width}
          height={model.height}
          data-testid={`academy-${kind}`}
          role="img"
          aria-label={label}
          onClick={(event) => {
            const rect = event.currentTarget.getBoundingClientRect();
            select(
              Math.max(0, Math.min(255, Math.floor(((event.clientX - rect.left) / rect.width) * 256))),
              Math.max(
                0,
                Math.min(
                  model.height - 1,
                  Math.floor(((event.clientY - rect.top) / rect.height) * model.height),
                ),
              ),
            );
          }}
        />
        <span className="academy-ramp-marker" style={{ left: `${((selected + 0.5) / 256) * 100}%` }} />
        <span
          className="academy-ramp-row-marker"
          style={{ top: `${((selectedY + 0.5) / model.height) * 100}%` }}
        />
      </div>
    </figure>
  );
}

function TransferChart({
  model,
  selected,
  selectedY,
  select,
}: {
  model: QuantizationModel;
  selected: number;
  selectedY: number;
  select: (value: number) => void;
}) {
  const chart = { left: 48, top: 15, width: 560, height: 152 };
  const x = (value: number) => chart.left + (value / 255) * chart.width;
  const y = (value: number) => chart.top + (1 - value / 255) * chart.height;
  const rowSamples = model.rows[selectedY];
  const path = rowSamples
    .map((sample, index) => `${index ? `H ${x(index)} V` : `M ${x(index)}`} ${y(sample.reconstructed)}`)
    .join(' ');
  const sample = rowSamples[selected];
  return (
    <figure className="academy-transfer">
      <figcaption>
        <strong>Perfil de niveles · fila {selectedY}</strong>
        <span>
          <i />
          A: original <b />
          B: reconstruido
        </span>
      </figcaption>
      <svg
        viewBox="0 0 640 210"
        role="img"
        aria-label="Perfil de cuantización: original y escalones reconstruidos"
        onClick={(event) => {
          const transform = event.currentTarget.getScreenCTM();
          if (!transform) return;
          const point = new DOMPoint(event.clientX, event.clientY).matrixTransform(transform.inverse());
          if (
            point.x < chart.left ||
            point.x > chart.left + chart.width ||
            point.y < chart.top ||
            point.y > chart.top + chart.height
          )
            return;
          select(Math.max(0, Math.min(255, Math.round(((point.x - chart.left) / chart.width) * 255))));
        }}
      >
        <title>La precisión cambia; las 256 columnas permanecen.</title>
        <desc>
          La diagonal muestra A, los escalones muestran B. La línea vertical sigue la muestra seleccionada.
          Usa el control Muestra seleccionada para explorar con teclado.
        </desc>
        {[0, 64, 128, 192, 255].map((value) => (
          <g key={value}>
            <line
              className="academy-chart-grid"
              x1={x(value)}
              x2={x(value)}
              y1={chart.top}
              y2={chart.top + chart.height}
            />
            <line
              className="academy-chart-grid"
              x1={chart.left}
              x2={chart.left + chart.width}
              y1={y(value)}
              y2={y(value)}
            />
            <text x={x(value)} y={185} textAnchor="middle">
              {value}
            </text>
            <text x={38} y={y(value) + 3} textAnchor="end">
              {value}
            </text>
          </g>
        ))}
        <text x={328} y={204} textAnchor="middle">
          Columna / nivel original A
        </text>
        <text x={12} y={91} textAnchor="middle" transform="rotate(-90 12 91)">
          Nivel RGB8 (0–255)
        </text>
        <path className="academy-original-path" d={`M ${x(0)} ${y(0)} L ${x(255)} ${y(255)}`} />
        <path className="academy-quantized-path" data-testid="academy-staircase" d={path} />
        <line
          className="academy-selected-line"
          x1={x(selected)}
          x2={x(selected)}
          y1={chart.top}
          y2={chart.top + chart.height}
        />
        <circle cx={x(selected)} cy={y(selected)} r={4} className="academy-original-point" />
        <circle cx={x(selected)} cy={y(sample.reconstructed)} r={4} className="academy-quantized-point" />
      </svg>
    </figure>
  );
}

export function QuantizationLab() {
  const [bits, setBits] = useState(3);
  const [dither, setDither] = useState<DitherMode>('none');
  const [gain, setGain] = useState(4);
  const [selected, setSelected] = useState(128);
  const [selectedY, setSelectedY] = useState(0);
  const [stage, setStage] = useState<Stage>('predict');
  const [prediction, setPrediction] = useState('');
  const [conclusion, setConclusion] = useState('');
  const model = useMemo(() => createQuantizationModel(bits, dither), [bits, dither]);
  const sample = model.rows[selectedY][selected];
  const selectPixel = (x: number, y: number) => {
    setSelected(x);
    setSelectedY(y);
  };
  const selectProfileSample = (x: number) => {
    setSelected(x);
    setSelectedY(0);
  };
  const guidance: Record<Stage, { title: string; description: string }> = {
    predict: {
      title: '¿Qué ocurrirá al reducir los niveles?',
      description:
        'Antes de mover el control, predice si aparecerán bandas, si cambiará el número de columnas y si desaparecerá el error al volver a 8 bits.',
    },
    observe: {
      title: `${bits} bits → ${model.levels} niveles; la imagen sigue midiendo 256 × 48`,
      description: `Compara el degradado y sus escalones. La columna ${selected} pasa de ${selected} a ${sample.reconstructed}; su error firmado es ${signed(sample.error)} niveles. Haz clic en una imagen o usa el control de muestra.`,
    },
    explain: {
      title:
        bits === 8 ? 'Cada entrada conserva su propio nivel' : 'Varias entradas comparten una reconstrucción',
      description:
        bits === 8
          ? 'Con 8 bits hay 256 niveles: cada entrada de esta rampa RGB8 conserva su valor y el error es cero. Al bajar los bits se reduce la precisión; las 256 columnas permanecen.'
          : `El cuantizador escoge uno de ${model.levels} niveles y pierde las diferencias entre entradas que caen en el mismo escalón. Al volver a 8 bits hay 256 niveles y esta rampa RGB8 se reconstruye exactamente. Esto modifica precisión, no resolución espacial.`,
    },
  };
  return (
    <section className="pane academy-lab" aria-label="Academy de cuantización">
      <div className="comparison-scroll academy-scroll">
        <div className="lab-heading">
          <h1>Cuantización</h1>
          <span>Modelo didáctico</span>
        </div>
        <p className="lab-prompt">Baja los bits. Activa el dithering y mira cómo cambia el patrón.</p>
        <div className="academy-controls">
          <label className="academy-bits">
            Bits por canal
            <input
              aria-label="Bits por canal"
              type="range"
              min={1}
              max={8}
              step={1}
              value={bits}
              onChange={(event) => {
                setBits(Number(event.target.value));
                setStage('observe');
              }}
            />
            <output data-testid="academy-bits">{bits} bits</output>
          </label>
          <div className="academy-dither" role="group" aria-label="Dithering">
            <span>Dithering</span>
            {(
              [
                ['none', 'Sin dithering'],
                ['ordered', 'Con dithering'],
              ] as const
            ).map(([value, label]) => (
              <button
                key={value}
                type="button"
                aria-pressed={dither === value}
                className={dither === value ? 'selected' : ''}
                onClick={() => {
                  setDither(value);
                  setStage('observe');
                }}
              >
                {label}
              </button>
            ))}
          </div>
        </div>
        <div className="quantization-stage">
          <div className="academy-ramp-stack">
            <RampImage
              model={model}
              kind="original"
              gain={gain}
              selected={selected}
              selectedY={selectedY}
              select={selectPixel}
            />
            <RampImage
              model={model}
              kind="quantized"
              gain={gain}
              selected={selected}
              selectedY={selectedY}
              select={selectPixel}
            />
          </div>
          <TransferChart
            model={model}
            selected={selected}
            selectedY={selectedY}
            select={selectProfileSample}
          />
        </div>
        <div className="academy-metrics" aria-label="Resultados del modelo de cuantización">
          <div>
            <span>Niveles reconstruidos</span>
            <strong data-testid="academy-levels">{model.palette.length}</strong>
            <small>2ᵇ niveles por canal</small>
          </div>
          <div>
            <span>MSE RGB8</span>
            <strong data-testid="academy-mse">{number(model.metrics.mse, 4)}</strong>
            <small>niveles² · todos los píxeles</small>
          </div>
          <div>
            <span>PSNR</span>
            <strong data-testid="academy-psnr">
              {model.metrics.psnrDb === null ? '∞' : number(model.metrics.psnrDb, 2)} <small>dB</small>
            </strong>
            <small>
              {model.metrics.mse === 0 ? 'Igualdad RGB8' : `Error máximo: ${model.metrics.maxAbsoluteError}`}
            </small>
          </div>
        </div>
        <label className="academy-sample-control">
          Muestra seleccionada
          <input
            aria-label="Muestra seleccionada"
            type="range"
            min={0}
            max={255}
            step={1}
            value={selected}
            onChange={(event) => setSelected(Number(event.target.value))}
          />
          <output>{selected}</output>
        </label>
        <div
          className="academy-pipeline"
          role="group"
          aria-label="Recorrido de la muestra seleccionada"
          data-testid="academy-sample-detail"
        >
          <div>
            <span>A / Entrada RGB8</span>
            <i style={{ background: `rgb(${selected} ${selected} ${selected})` }} />
            <strong>{selected}</strong>
            <small>
              Píxel ({selected}, {selectedY})
            </small>
          </div>
          <ArrowRight className="academy-arrow" aria-hidden="true" size={20} />
          <div>
            <span>Elegir índice</span>
            <strong>
              {sample.index} <small>/ {model.levels - 1}</small>
            </strong>
            <small>{number((sample.index * 255) / (model.levels - 1), 4)} ideal</small>
          </div>
          <ArrowRight className="academy-arrow" aria-hidden="true" size={20} />
          <div>
            <span>B / Redondear a RGB8</span>
            <i
              style={{
                background: `rgb(${sample.reconstructed} ${sample.reconstructed} ${sample.reconstructed})`,
              }}
            />
            <strong>{sample.reconstructed}</strong>
            <small>Δ = {signed(sample.error)}</small>
          </div>
        </div>
        <div className="academy-palette" aria-label="Paleta de niveles reconstruidos">
          <div>
            {model.palette.map((value) => (
              <i
                key={value}
                title={`Nivel ${value}`}
                style={{ background: `rgb(${value} ${value} ${value})` }}
              />
            ))}
          </div>
          <p>
            {model.levels} niveles RGB8 reconstruidos · salto ideal {number(model.idealStep, 4)} · extremos 0
            y 255
          </p>
        </div>
        <details className="lab-disclosure">
          <summary>Mapa de error</summary>
          <div className="academy-controls">
            <label>
              Ganancia del error{' '}
              <select
                aria-label="Ganancia del error"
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
          <RampImage
            model={model}
            kind="error"
            gain={gain}
            selected={selected}
            selectedY={selectedY}
            select={selectPixel}
          />
          <p className="comparison-measure-note">
            {dither === 'ordered'
              ? 'Se usa una matriz Bayer 4 × 4 antes de cuantizar. A y B mantienen los mismos niveles. El perfil sigue la fila 0; las métricas recorren las 48 filas.'
              : 'El mapa muestra min(255, |B − A| × ganancia). La ganancia solo modifica el dibujo.'}
          </p>
        </details>
        <details className="lab-disclosure">
          <summary>Práctica guiada</summary>
          <nav className="academy-steps" aria-label="Pasos de la práctica">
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
          <div className="academy-guidance" aria-live="polite">
            <Lightbulb size={18} />
            <div>
              <strong>{guidance[stage].title}</strong>
              <p>{guidance[stage].description}</p>
            </div>
          </div>
          {stage === 'predict' && (
            <label className="academy-note">
              Mi predicción{' '}
              <input
                aria-label="Mi predicción"
                value={prediction}
                maxLength={500}
                onChange={(event) => setPrediction(event.target.value)}
                placeholder="Creo que al bajar a 2 bits…"
              />
            </label>
          )}
          {stage === 'explain' && (
            <label className="academy-note">
              Mi conclusión{' '}
              <textarea
                aria-label="Mi conclusión"
                value={conclusion}
                maxLength={1500}
                onChange={(event) => setConclusion(event.target.value)}
                placeholder="Las bandas aparecen porque…"
              />
              <small>
                Las notas se mantienen mientras esta práctica permanece abierta; todavía no se guardan como
                proyecto.
              </small>
            </label>
          )}
        </details>
        <details className="comparison-details">
          <summary>Modelo, fórmulas y límites</summary>
          <p>
            Con b bits, L = 2ᵇ. Índice k = round(A × (L − 1) / 255); nivel ideal = 255k / (L − 1). Para
            representar la imagen RGB8, B = round(nivel ideal). Se cuantizan valores de código; no se
            transforma a luz lineal.
          </p>
          <p>
            Las métricas y el perfil usan los mismos valores enteros B que las imágenes: MSE = Σ(A − B)² /
            (3WH); PSNR = 10 log₁₀(255² / MSE), infinito cuando MSE = 0. MAE = {number(model.metrics.mae, 4)}{' '}
            niveles. La entrada repite la rampa en sus {model.height} filas. Sin dithering, B tambiÃ©n se
            repite; con dithering ordenado, una matriz Bayer 4 Ã— 4 modifica el umbral segÃºn la posiciÃ³n
            antes de cuantizar. El perfil muestra la fila seleccionada y todas sus muestras forman parte de
            las mÃ©tricas.
          </p>
          <p>
            Este es un cuantizador uniforme didáctico, no una simulación de todo el algoritmo JPEG ni un
            cambio real de formato de archivo. Reducir bits aquí no mide tamaño comprimido. El canvas y los
            buffers siguen siendo RGB8; la pantalla y su gestión de color pueden cambiar la apariencia
            percibida. MSE y PSNR no miden por sí solos calidad perceptual.
          </p>
        </details>
      </div>
    </section>
  );
}
