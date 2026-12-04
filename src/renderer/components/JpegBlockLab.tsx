import { useEffect, useMemo, useRef, useState } from 'react';
import { ArrowRight, ChartScatter, Lightbulb } from 'lucide-react';
import {
  createJpegModel,
  dctBasis,
  inspectJpegBlock,
  jpegExampleNames,
  ZIGZAG,
  type JpegExample,
} from '../../shared/jpeg-blocks';
import { containedImagePoint } from '../../shared/image-coordinates';
import '../comparison.css';
import '../academy.css';
import '../jpeg-blocks.css';

type Stage = 'observe' | 'transform' | 'quantize' | 'reconstruct';
type MatrixKind = 'dct' | 'table' | 'quantized' | 'dequantized';
const number = (value: number, digits = 3) =>
  Math.abs(value) < 1e-10 ? '0' : value.toLocaleString('es-ES', { maximumFractionDigits: digits });
const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value));
const toRgb = (gray: ArrayLike<number>) => {
  const rgb = new Uint8Array(gray.length * 3);
  for (let i = 0; i < gray.length; i++) rgb.fill(clamp(Math.round(gray[i]), 0, 255), i * 3, i * 3 + 3);
  return rgb;
};

function PixelImage({
  rgb,
  width,
  height,
  title,
  testId,
  select,
  block,
  grid = false,
}: {
  rgb: Uint8Array;
  width: number;
  height: number;
  title: string;
  testId: string;
  select?: (x: number, y: number) => void;
  block?: { x: number; y: number };
  grid?: boolean;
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
  const path = useMemo(() => {
    const lines = [];
    for (let x = 8; x < width; x += 8) lines.push(`M${x} 0V${height}`);
    for (let y = 8; y < height; y += 8) lines.push(`M0 ${y}H${width}`);
    return lines.join('');
  }, [width, height]);
  return (
    <figure className="jpeg-image">
      <figcaption>
        <strong>{title}</strong>
        <span>
          {width} × {height}
        </span>
      </figcaption>
      <div className="jpeg-image-frame">
        <canvas
          ref={canvas}
          width={width}
          height={height}
          data-testid={testId}
          role="img"
          aria-label={title}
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
                  if (point) select(Math.floor(point.x / 8), Math.floor(point.y / 8));
                }
              : undefined
          }
        />
        {(grid || block) && (
          <svg className="jpeg-overlay" viewBox={`0 0 ${width} ${height}`} aria-hidden="true">
            {grid && <path d={path} className="jpeg-block-grid" />}
            {block && <rect x={block.x} y={block.y} width={8} height={8} className="jpeg-selected-block" />}
          </svg>
        )}
      </div>
    </figure>
  );
}

export function JpegBlockLab({
  onExperiment,
  experimentBusy,
}: {
  onExperiment: (example: JpegExample) => void;
  experimentBusy: boolean;
}) {
  const [example, setExample] = useState<JpegExample>('edge');
  const [scaleText, setScaleText] = useState('1');
  const [quantize, setQuantize] = useState(true);
  const [gain, setGain] = useState(4);
  const [grid, setGrid] = useState(true);
  const [bxText, setBxText] = useState('7');
  const [byText, setByText] = useState('3');
  const [coefficient, setCoefficient] = useState(1);
  const [matrixKind, setMatrixKind] = useState<MatrixKind>('dct');
  const [stage, setStage] = useState<Stage>('observe');
  const [prediction, setPrediction] = useState('');
  const [conclusion, setConclusion] = useState('');
  const buttons = useRef<(HTMLButtonElement | null)[]>([]);
  const scale = Number(scaleText);
  const validScale =
    scaleText.trim() !== '' &&
    Number.isFinite(scale) &&
    scale >= 0.25 &&
    scale <= 4 &&
    Number.isInteger(scale * 4);
  const model = useMemo(
    () => createJpegModel(example, { scale: validScale ? scale : 1, quantize }),
    [example, scale, validScale, quantize],
  );
  const bx = Number(bxText),
    by = Number(byText);
  const validBlock =
    bxText.trim() !== '' &&
    byText.trim() !== '' &&
    Number.isInteger(bx) &&
    Number.isInteger(by) &&
    bx >= 0 &&
    bx < model.width / 8 &&
    by >= 0 &&
    by < model.height / 8;
  const block = inspectJpegBlock(model, validBlock ? bx : 0, validBlock ? by : 0);
  const u = coefficient % 8,
    v = Math.floor(coefficient / 8);
  const basis = useMemo(() => dctBasis(u, v), [u, v]);
  const basisRgb = useMemo(
    () => toRgb(Float64Array.from(basis, (value) => 128 + (127 * value) / 0.25)),
    [basis],
  );
  const globalError = useMemo(
    () =>
      Uint8Array.from(model.originalRgb, (value, i) =>
        Math.min(255, Math.abs(value - model.reconstructedRgb[i]) * gain),
      ),
    [model, gain],
  );
  const blockViews = useMemo(
    () => ({
      original: toRgb(block.samples),
      reconstructed: toRgb(block.reconstructed),
      error: toRgb(
        Uint8Array.from(block.samples, (value, i) =>
          Math.min(255, Math.abs(value - block.reconstructed[i]) * gain),
        ),
      ),
    }),
    [block, gain],
  );
  const matrix =
    matrixKind === 'dct'
      ? block.coefficients
      : matrixKind === 'table'
        ? model.table
        : matrixKind === 'quantized'
          ? block.quantized
          : block.dequantized;
  const peak = matrix ? Math.max(1, ...Array.from(matrix, (value) => Math.abs(value))) : 1;
  const F = block.coefficients[coefficient],
    Q = model.table[coefficient],
    n = block.quantized?.[coefficient],
    restored = block.dequantized[coefficient];
  const zigzagPosition = ZIGZAG.indexOf(coefficient);
  const selectBlock = (x: number, y: number) => {
    setBxText(String(x));
    setByText(String(y));
  };
  const guidance: Record<Stage, { title: string; text: string }> = {
    observe: {
      title: '¿Qué detalle desaparecerá al cuantizar?',
      text: 'Predice qué ocurrirá en el borde y en la textura. Cada imagen se divide en bloques independientes de 8 × 8; selecciona uno para seguir sus 64 muestras.',
    },
    transform: {
      title: 'La DCT cambia la representación',
      text: 'Las 64 muestras centradas se combinan en 64 coeficientes. u recorre la frecuencia horizontal y v la vertical. La DCT sola conserva la información salvo error numérico.',
    },
    quantize: {
      title: !validScale
        ? 'Introduce un factor de cuantización válido'
        : quantize
          ? `F / Q → entero → entero × Q · factor ${number(scale)}`
          : 'Cuantización desactivada',
      text: quantize
        ? 'La tabla didáctica asigna pasos crecientes a las frecuencias. Valores cercanos pueden terminar en el mismo entero; un coeficiente pequeño puede convertirse en cero.'
        : 'F pasa directamente a la inversa. No existen enteros cuantizados en esta ruta; la reconstrucción RGB8 del ejemplo debe coincidir con A.',
    },
    reconstruct: {
      title: 'Reconstruir permite localizar la pérdida',
      text: 'Se aplica la DCT inversa, se suma 128 y se redondea y limita a RGB8. Compara el bloque y el error local con las medidas globales; cuenta coeficientes sin atribuirles bytes de archivo.',
    },
  };
  return (
    <section className="pane academy-lab jpeg-lab" aria-label="Academy de JPEG por bloques">
      <div className="comparison-scroll academy-scroll">
        <div className="lab-heading">
          <h1>JPEG por bloques</h1>
          <button disabled={experimentBusy} onClick={() => onExperiment(example)}>
            <ChartScatter size={14} /> Probar PNG y JPEG reales
          </button>
        </div>
        <p className="lab-prompt">
          Modelo didáctico · cambia el factor y pulsa un bloque para ver la pérdida.
        </p>
        <div className="jpeg-controls">
          <label>
            Ejemplo
            <select
              aria-label="Ejemplo JPEG"
              value={example}
              onChange={(event) => setExample(event.target.value as JpegExample)}
            >
              {Object.entries(jpegExampleNames).map(([id, label]) => (
                <option key={id} value={id}>
                  {label}
                </option>
              ))}
            </select>
          </label>
          <label className="jpeg-check">
            <input
              type="checkbox"
              aria-label="Aplicar cuantización JPEG"
              checked={quantize}
              onChange={(event) => setQuantize(event.target.checked)}
            />
            Aplicar cuantización
          </label>
          <label>
            Factor de cuantización
            <input
              type="number"
              aria-label="Factor de cuantización JPEG"
              min={0.25}
              max={4}
              step={0.25}
              value={scaleText}
              onChange={(event) => setScaleText(event.target.value)}
            />
          </label>
          <label className="jpeg-check">
            <input
              type="checkbox"
              aria-label="Cuadrícula de bloques JPEG"
              checked={grid}
              onChange={(event) => setGrid(event.target.checked)}
            />
            Cuadrícula 8×8
          </label>
        </div>
        {!validScale ? (
          <p className="comparison-alert" role="alert">
            Introduce un factor entre 0,25 y 4 en pasos de 0,25.
          </p>
        ) : (
          <>
            <div className="lesson-image-stage">
              <div className="jpeg-image-row">
                <PixelImage
                  rgb={model.originalRgb}
                  width={model.width}
                  height={model.height}
                  title="A / Ejemplo gris RGB8"
                  testId="jpeg-original"
                  grid={grid}
                  block={validBlock ? block : undefined}
                  select={selectBlock}
                />
                <PixelImage
                  rgb={model.reconstructedRgb}
                  width={model.width}
                  height={model.height}
                  title="B / Reconstrucción"
                  testId="jpeg-reconstructed"
                  grid={grid}
                  block={validBlock ? block : undefined}
                  select={selectBlock}
                />
              </div>
              {validBlock && (
                <div className="lesson-loupe">
                  <h2 className="lab-subheading">
                    Bloque ({bx}, {by})
                  </h2>
                  <div className="jpeg-image-row jpeg-block-images">
                    <PixelImage
                      rgb={blockViews.original}
                      width={8}
                      height={8}
                      title="A · Original"
                      testId="jpeg-block-original"
                    />
                    <PixelImage
                      rgb={blockViews.reconstructed}
                      width={8}
                      height={8}
                      title="B · Resultado"
                      testId="jpeg-block-reconstructed"
                    />
                  </div>
                </div>
              )}
            </div>
            <div className="academy-metrics" aria-label="Resultados globales del modelo JPEG">
              <div>
                <span>MSE global RGB8</span>
                <strong data-testid="jpeg-mse">{number(model.metrics.mse, 4)}</strong>
                <small>{model.width * model.height} píxeles · niveles²</small>
              </div>
              <div>
                <span>PSNR global</span>
                <strong data-testid="jpeg-psnr">
                  {model.metrics.psnrDb === null ? '∞' : number(model.metrics.psnrDb, 2)} <small>dB</small>
                </strong>
                <small>Máximo |Δ| = {model.metrics.maxAbsoluteError}</small>
              </div>
              <div>
                <span>Coeficientes enteros no nulos</span>
                <strong data-testid="jpeg-nonzero">
                  {model.nonzeroQuantized === null ? '—' : model.nonzeroQuantized}
                </strong>
                <small>
                  {quantize
                    ? `de ${model.blocks.length * 64} coeficientes · no bytes`
                    : 'No aplica: sin cuantización'}
                </small>
              </div>
            </div>
            <details className="lab-disclosure">
              <summary>Mapa de error</summary>
              <div className="jpeg-controls">
                <label>
                  Ganancia del error JPEG
                  <select
                    aria-label="Ganancia del error JPEG"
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
                  rgb={globalError}
                  width={model.width}
                  height={model.height}
                  title={`|B − A| / Error ×${gain}`}
                  testId="jpeg-error"
                  grid={grid}
                  block={validBlock ? block : undefined}
                  select={selectBlock}
                />
              </div>
              {validBlock && (
                <div className="jpeg-image-row jpeg-block-images">
                  <PixelImage
                    rgb={blockViews.error}
                    width={8}
                    height={8}
                    title={`Error de bloque ×${gain}`}
                    testId="jpeg-block-error"
                  />
                </div>
              )}
            </details>
            <details className="lab-disclosure">
              <summary>Coordenadas del bloque</summary>
              <div className="jpeg-controls jpeg-block-controls">
                <label>
                  Columna de bloque JPEG
                  <input
                    type="number"
                    aria-label="Columna de bloque JPEG"
                    min={0}
                    max={model.width / 8 - 1}
                    step={1}
                    value={bxText}
                    onChange={(event) => setBxText(event.target.value)}
                  />
                </label>
                <label>
                  Fila de bloque JPEG
                  <input
                    type="number"
                    aria-label="Fila de bloque JPEG"
                    min={0}
                    max={model.height / 8 - 1}
                    step={1}
                    value={byText}
                    onChange={(event) => setByText(event.target.value)}
                  />
                </label>
              </div>
            </details>
            {!validBlock ? (
              <p className="comparison-alert" role="alert">
                Introduce índices enteros de bloque: columna 0–{model.width / 8 - 1}, fila 0–
                {model.height / 8 - 1}.
              </p>
            ) : (
              <>
                <p className="jpeg-block-location" data-testid="jpeg-block-location">
                  Bloque ({bx}, {by}) · píxeles ({block.x}, {block.y}) a ({block.x + 7}, {block.y + 7})
                </p>
                <details className="lab-disclosure">
                  <summary>Ver coeficientes</summary>
                  <div className="jpeg-spatial-flow" role="group" aria-label="Recorrido de las 64 muestras">
                    <span>64 valores A</span>
                    <ArrowRight size={15} aria-hidden="true" />
                    <span>
                      A − 128
                      <br />
                      <small>centrar en cero</small>
                    </span>
                    <ArrowRight size={15} aria-hidden="true" />
                    <span>DCT → 64 F(u,v)</span>
                    <ArrowRight size={15} aria-hidden="true" />
                    <span>
                      inversa + 128
                      <br />
                      <small>redondear y limitar a RGB8</small>
                    </span>
                  </div>
                  <p className="comparison-measure-note">
                    MSE de este bloque:{' '}
                    <strong data-testid="jpeg-block-mse">{number(block.metrics.mse, 4)}</strong> niveles². La
                    DCT combina todo el bloque: un coeficiente de frecuencia no corresponde a un píxel
                    individual.
                  </p>
                  <div className="comparison-section-title">
                    <span>Frecuencias y cuantización</span>
                    <span>Columna u: horizontal · fila v: vertical</span>
                  </div>
                  <div className="jpeg-matrix-toolbar">
                    <label>
                      Matriz JPEG
                      <select
                        aria-label="Matriz JPEG"
                        value={matrixKind}
                        onChange={(event) => setMatrixKind(event.target.value as MatrixKind)}
                      >
                        <option value="dct">F / DCT original</option>
                        <option value="table">Q / Pasos de cuantización</option>
                        <option value="quantized">n / Enteros cuantizados</option>
                        <option value="dequantized">F̂ / Dequantización</option>
                      </select>
                    </label>
                    <span>Usa clic o flechas para elegir (u, v).</span>
                  </div>
                  <div className="jpeg-frequency-layout">
                    <div className="jpeg-matrix-wrap">
                      {matrix ? (
                        <div className="jpeg-matrix" role="group" aria-label="Matriz de frecuencias JPEG">
                          {Array.from(matrix, (value, index) => (
                            <button
                              key={index}
                              ref={(element) => {
                                buttons.current[index] = element;
                              }}
                              type="button"
                              aria-label={`Coeficiente u=${index % 8}, v=${Math.floor(index / 8)}`}
                              aria-pressed={index === coefficient}
                              tabIndex={index === coefficient ? 0 : -1}
                              title={`u=${index % 8}, v=${Math.floor(index / 8)}: ${value}`}
                              className={index === coefficient ? 'selected' : ''}
                              style={{
                                background:
                                  value < 0
                                    ? `rgba(213,158,82,${0.08 + (0.5 * Math.abs(value)) / peak})`
                                    : `rgba(72,180,201,${0.06 + (0.5 * Math.abs(value)) / peak})`,
                              }}
                              onClick={() => setCoefficient(index)}
                              onKeyDown={(event) => {
                                const moves: Record<string, number> = {
                                  ArrowLeft: -1,
                                  ArrowRight: 1,
                                  ArrowUp: -8,
                                  ArrowDown: 8,
                                  Home: -index,
                                  End: 63 - index,
                                };
                                const movement = moves[event.key];
                                if (movement === undefined) return;
                                event.preventDefault();
                                const next = clamp(index + movement, 0, 63);
                                setCoefficient(next);
                                buttons.current[next]?.focus();
                              }}
                            >
                              <small>
                                {index % 8},{Math.floor(index / 8)}
                              </small>
                              <span>
                                {number(value, matrixKind === 'dct' || matrixKind === 'dequantized' ? 1 : 0)}
                              </span>
                            </button>
                          ))}
                        </div>
                      ) : (
                        <p className="comparison-alert">
                          No hay enteros cuantizados: F pasa directamente a la inversa.
                        </p>
                      )}
                      <p className="comparison-measure-note">
                        Escala visual automática por matriz: ±{number(peak)} (mínimo 1). Cian: positivo;
                        ámbar: negativo. Números redondeados solo en la vista; el cálculo conserva precisión.
                      </p>
                    </div>
                    <div className="jpeg-basis-panel">
                      <PixelImage
                        rgb={basisRgb}
                        width={8}
                        height={8}
                        title={`Base DCT (u=${u}, v=${v})`}
                        testId="jpeg-basis"
                      />
                      <p>
                        Patrón espacial de una frecuencia. Gris 128 = cero; escala fija ±0,25. La amplitud de
                        la base no es un nivel RGB de la imagen.
                      </p>
                      <strong>
                        {coefficient === 0
                          ? 'DC / componente constante del bloque'
                          : `AC / variación horizontal ${u}, vertical ${v}`}
                      </strong>
                    </div>
                  </div>
                  <div
                    className="jpeg-coefficient-detail"
                    data-testid="jpeg-coefficient-detail"
                    data-u={u}
                    data-v={v}
                    data-coefficient={F}
                    data-step={Q}
                    data-integer={n}
                    data-dequantized={restored}
                  >
                    <strong>
                      Coeficiente (u={u}, v={v}) · posición zigzag {zigzagPosition}
                    </strong>
                    <div className="jpeg-quant-flow">
                      <div>
                        <span>F / DCT</span>
                        <b data-testid="jpeg-coefficient-raw">{number(F, 4)}</b>
                      </div>
                      <ArrowRight size={16} aria-hidden="true" />
                      <div>
                        <span>Dividir por Q</span>
                        <b>{quantize ? number(F / Q, 4) : '—'}</b>
                        <small>
                          Q = <span data-testid="jpeg-coefficient-step">{Q}</span>
                        </small>
                      </div>
                      <ArrowRight size={16} aria-hidden="true" />
                      <div>
                        <span>n / Entero</span>
                        <b data-testid="jpeg-coefficient-quantized">{n === undefined ? '—' : n}</b>
                        <small>{quantize ? 'empates: alejarse de cero' : 'sin cuantización'}</small>
                      </div>
                      <ArrowRight size={16} aria-hidden="true" />
                      <div>
                        <span>F̂ / Recuperado</span>
                        <b data-testid="jpeg-coefficient-restored">{number(restored, 4)}</b>
                        <small>{quantize ? 'n × Q' : 'F sin modificar'}</small>
                      </div>
                    </div>
                    <p>
                      Error de este coeficiente F̂ − F = {number(restored - F, 5)}. Para reconstruir se suman
                      las aportaciones de las 64 bases; esta selección no elimina las demás.
                    </p>
                  </div>
                  <details className="comparison-details jpeg-zigzag">
                    <summary>Recorrido zigzag de los 64 enteros del bloque</summary>
                    {block.quantized ? (
                      <ol start={0} aria-label="Coeficientes en orden zigzag">
                        {ZIGZAG.map((index, position) => (
                          <li
                            key={index}
                            className={index === coefficient ? 'selected' : ''}
                            title={`Posición ${position}: u=${index % 8}, v=${Math.floor(index / 8)}`}
                          >
                            <small>{position}</small>
                            {block.quantized![index]}
                          </li>
                        ))}
                      </ol>
                    ) : (
                      <p>No aplica en la ruta sin cuantización.</p>
                    )}
                    <p>
                      El recorrido solo reordena. No se calculan predicción DC, longitudes de rachas ni
                      códigos de entropía; contar ceros no mide bytes.
                    </p>
                  </details>
                </details>
              </>
            )}
          </>
        )}
        <details className="lab-disclosure">
          <summary>Práctica guiada</summary>
          <nav className="academy-steps jpeg-steps" aria-label="Pasos de JPEG">
            {(
              [
                ['observe', '1 / Observar'],
                ['transform', '2 / Transformar'],
                ['quantize', '3 / Cuantizar'],
                ['reconstruct', '4 / Reconstruir'],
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
              <p>{guidance[stage].text}</p>
            </div>
          </div>
          {stage === 'observe' && (
            <label className="academy-note">
              Mi predicción JPEG
              <input
                aria-label="Mi predicción JPEG"
                maxLength={500}
                value={prediction}
                onChange={(event) => setPrediction(event.target.value)}
                placeholder="Creo que al aumentar el factor…"
              />
            </label>
          )}
          {stage === 'reconstruct' && (
            <label className="academy-note">
              Mi explicación JPEG
              <textarea
                aria-label="Mi explicación JPEG"
                maxLength={1500}
                value={conclusion}
                onChange={(event) => setConclusion(event.target.value)}
                placeholder="La reconstrucción cambia porque…"
              />
              <small>
                Notas temporales mientras Aprender siga abierto; todavía no se guardan como proyecto.
              </small>
            </label>
          )}
        </details>
        <details className="comparison-details">
          <summary>Modelo, normalización y límites</summary>
          <p>
            Ejemplos grises de 128 × 64 píxeles. Se resta 128 a cada bloque 8×8, se aplica una DCT-II
            ortonormal, se cuantiza cada coeficiente cuando está activado y se reconstruye mediante la
            inversa. La reconstrucción final suma 128, redondea y limita a 0–255.
          </p>
          <p>
            Tabla didáctica propia: Q(u,v) = clamp(round(factor × (8 + 4(u+v))), 1, 255). Los enteros n se
            obtienen por redondeo al más próximo, alejándose de cero en los empates. No se supone que un
            codificador real utilice esta tabla, factor o redondeo.
          </p>
          <p>
            Se muestran los mismos RGB8 que se miden, con MSE = Σ(A−B)²/(3WH) y PSNR = 10 log₁₀(255²/MSE),
            infinito cuando MSE es cero. La base se visualiza como clamp(round(128 + 127 × base/0,25)); su
            escala es ilustrativa y está separada de las muestras de la imagen.
          </p>
          <p>
            Este instrumento explica etapas de JPEG, no analiza coeficientes de un JPEG importado ni genera un
            bitstream. No incluye crominancia, predicción DC, rachas, Huffman, cabeceras o tamaño de archivo.
            No evalúa alfa, ICC/HDR ni calidad perceptual.
          </p>
        </details>
      </div>
    </section>
  );
}
