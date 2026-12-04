import { useEffect, useMemo, useRef, useState, type KeyboardEvent } from 'react';
import { ArrowRight, Clapperboard, Copy, MoveRight, Pause, Play, StepBack, StepForward } from 'lucide-react';
import { containedImagePoint } from '../../shared/image-coordinates';
import {
  createVideoLesson,
  VIDEO_BLOCK,
  VIDEO_COLUMNS,
  VIDEO_CUT_FRAME,
  VIDEO_DEMO_FPS,
  VIDEO_FIRST_DEMO_FRAME,
  VIDEO_FRAME_COUNT,
  VIDEO_HEIGHT,
  VIDEO_ROWS,
  VIDEO_SEARCH,
  VIDEO_WIDTH,
  type MotionVector,
} from '../../shared/video-learning';
import '../comparison.css';
import '../video-learning.css';

type Block = { column: number; row: number };
const firstBlock = { column: 5, row: 3 };
const lastFrame = VIDEO_FRAME_COUNT - 1;
const noMotion = { dx: 0, dy: 0 };
const number = (value: number) => value.toLocaleString('es-ES', { maximumFractionDigits: 2 });
function describeMotion({ dx, dy }: MotionVector) {
  const horizontal = dx ? `${Math.abs(dx)} px a la ${dx < 0 ? 'derecha' : 'izquierda'}` : '';
  const vertical = dy ? `${Math.abs(dy)} px hacia ${dy < 0 ? 'abajo' : 'arriba'}` : '';
  return [horizontal, vertical].filter(Boolean).join(' y ') || 'Misma posición';
}

function MotionFrame({
  rgb,
  label,
  testId,
  block,
  tone = '#70f3ee',
  vector,
  offset = noMotion,
  onSelect,
}: {
  rgb: Uint8Array;
  label: string;
  testId: string;
  block?: Block;
  tone?: string;
  vector?: MotionVector;
  offset?: MotionVector;
  onSelect?: (block: Block) => void;
}) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const overlay = useRef<HTMLCanvasElement>(null);
  const x = block && block.column * VIDEO_BLOCK + offset.dx;
  const y = block && block.row * VIDEO_BLOCK + offset.dy;
  useEffect(() => {
    const context = canvas.current?.getContext('2d');
    if (!context) return;
    const data = context.createImageData(VIDEO_WIDTH, VIDEO_HEIGHT);
    for (let pixel = 0; pixel < VIDEO_WIDTH * VIDEO_HEIGHT; pixel++) {
      const source = pixel * 3;
      const target = pixel * 4;
      data.data[target] = rgb[source];
      data.data[target + 1] = rgb[source + 1];
      data.data[target + 2] = rgb[source + 2];
      data.data[target + 3] = 255;
    }
    context.putImageData(data, 0, 0);
  }, [rgb]);
  useEffect(() => {
    const context = overlay.current?.getContext('2d');
    if (!context || x === undefined || y === undefined) return;
    context.clearRect(0, 0, VIDEO_WIDTH, VIDEO_HEIGHT);
    context.strokeStyle = '#152029';
    context.lineWidth = 2.8;
    context.strokeRect(x + 0.5, y + 0.5, VIDEO_BLOCK - 1, VIDEO_BLOCK - 1);
    context.strokeStyle = tone;
    context.lineWidth = 1.35;
    context.strokeRect(x + 0.5, y + 0.5, VIDEO_BLOCK - 1, VIDEO_BLOCK - 1);
    if (!vector || (!vector.dx && !vector.dy)) return;
    const sourceX = x + vector.dx + VIDEO_BLOCK / 2;
    const sourceY = y + vector.dy + VIDEO_BLOCK / 2;
    const targetX = x + VIDEO_BLOCK / 2;
    const targetY = y + VIDEO_BLOCK / 2;
    const angle = Math.atan2(targetY - sourceY, targetX - sourceX);
    context.strokeStyle = '#fff3b7';
    context.setLineDash([2, 1]);
    context.strokeRect(x + vector.dx + 0.5, y + vector.dy + 0.5, VIDEO_BLOCK - 1, VIDEO_BLOCK - 1);
    context.setLineDash([]);
    context.beginPath();
    context.moveTo(sourceX, sourceY);
    context.lineTo(targetX, targetY);
    for (const side of [-1, 1]) {
      context.moveTo(targetX, targetY);
      context.lineTo(
        targetX - 2.6 * Math.cos(angle + side * 0.6),
        targetY - 2.6 * Math.sin(angle + side * 0.6),
      );
    }
    context.strokeStyle = '#1a221e';
    context.lineWidth = 3.2;
    context.stroke();
    context.strokeStyle = '#fff3b7';
    context.lineWidth = 1.3;
    context.stroke();
  }, [x, y, tone, vector]);
  const stepBlock = (event: KeyboardEvent<HTMLCanvasElement>) => {
    const delta = {
      ArrowLeft: [-1, 0],
      ArrowRight: [1, 0],
      ArrowUp: [0, -1],
      ArrowDown: [0, 1],
    }[event.key];
    if (!delta || !onSelect || !block) return;
    event.preventDefault();
    onSelect({
      column: Math.max(0, Math.min(VIDEO_COLUMNS - 1, block.column + delta[0])),
      row: Math.max(0, Math.min(VIDEO_ROWS - 1, block.row + delta[1])),
    });
  };
  return (
    <figure className="motion-frame">
      <figcaption>{label}</figcaption>
      <div className="motion-frame-image">
        <canvas
          ref={canvas}
          width={VIDEO_WIDTH}
          height={VIDEO_HEIGHT}
          role="img"
          aria-label={label}
          tabIndex={onSelect ? 0 : undefined}
          className={onSelect ? 'motion-selectable' : undefined}
          data-testid={testId}
          onKeyDown={onSelect ? stepBlock : undefined}
          onClick={
            onSelect
              ? (event) => {
                  const rect = event.currentTarget.getBoundingClientRect();
                  const point = containedImagePoint(
                    event.clientX - rect.left,
                    event.clientY - rect.top,
                    rect.width,
                    rect.height,
                    VIDEO_WIDTH,
                    VIDEO_HEIGHT,
                  );
                  if (point)
                    onSelect({
                      column: Math.floor(point.x / VIDEO_BLOCK),
                      row: Math.floor(point.y / VIDEO_BLOCK),
                    });
                }
              : undefined
          }
        />
        {block && (
          <canvas
            ref={overlay}
            width={VIDEO_WIDTH}
            height={VIDEO_HEIGHT}
            aria-hidden="true"
            className="motion-overlay"
          />
        )}
      </div>
    </figure>
  );
}

export function VideoMotionLab() {
  const [frame, setFrame] = useState(VIDEO_FIRST_DEMO_FRAME);
  const [block, setBlock] = useState(firstBlock);
  const [compensate, setCompensate] = useState(false);
  const [withCut, setWithCut] = useState(false);
  const [playing, setPlaying] = useState(false);
  const pair = useMemo(() => createVideoLesson(frame, withCut), [frame, withCut]);
  const prediction = compensate ? pair.motion : pair.copy;
  const heatmap = useMemo(() => {
    const heat = new Uint8Array(prediction.difference.length);
    for (let i = 0; i < heat.length; i += 3) {
      const mean =
        (prediction.difference[i] + prediction.difference[i + 1] + prediction.difference[i + 2]) / 3;
      const intensity = Math.sqrt(mean / 255);
      heat[i] = Math.round(intensity * 255);
      heat[i + 1] = Math.round(intensity ** 1.5 * 221);
      heat[i + 2] = Math.round(intensity * 92);
    }
    return heat;
  }, [prediction]);
  const vector = compensate ? pair.vectors[block.row * VIDEO_COLUMNS + block.column] : noMotion;
  const x = block.column * VIDEO_BLOCK;
  const y = block.row * VIDEO_BLOCK;
  const errorLimit = Math.max(pair.copy.mae, pair.motion.mae, 1);
  const goTo = (next: number) => {
    setPlaying(false);
    setFrame(next);
  };
  useEffect(() => {
    if (!playing) return;
    if (frame === lastFrame) {
      setPlaying(false);
      return;
    }
    const timer = window.setTimeout(() => setFrame(frame + 1), 1000 / VIDEO_DEMO_FPS);
    return () => window.clearTimeout(timer);
  }, [playing, frame]);
  useEffect(() => () => setPlaying(false), []);

  return (
    <section className="pane motion-learning" aria-label="Aprender vídeo">
      <div className="comparison-scroll academy-scroll">
        <div className="lab-heading">
          <h1>¿Cómo se predice un fotograma?</h1>
          <span>Modelo didáctico</span>
        </div>
        <p className="lab-prompt">
          El punto de partida es el fotograma anterior. Lo que quede distinto habrá que corregirlo.
        </p>
        <div className="motion-mode-bar">
          <div className="motion-modes" role="group" aria-label="Método de predicción">
            <button aria-pressed={!compensate} onClick={() => setCompensate(false)}>
              <Copy size={15} /> Copiar tal cual
            </button>
            <button aria-pressed={compensate} onClick={() => setCompensate(true)}>
              <MoveRight size={16} /> Seguir el movimiento
            </button>
          </div>
          <button
            aria-pressed={withCut}
            className="motion-cut"
            onClick={() => {
              setWithCut(!withCut);
              goTo(withCut ? VIDEO_FIRST_DEMO_FRAME : VIDEO_CUT_FRAME);
              setBlock(withCut ? firstBlock : { column: 8, row: 3 });
            }}
          >
            <Clapperboard size={15} /> {withCut ? 'Volver a la pelota' : 'Probar un corte de escena'}
          </button>
        </div>
        <p className="motion-explanation" data-testid="motion-explanation">
          {pair.atCut
            ? 'Cambian el fondo y la pelota. Incluso buscando bloques, queda mucho por corregir.'
            : compensate
              ? 'Busca en la imagen anterior el bloque más parecido y cópialo donde corresponde en la actual.'
              : 'Copia la imagen anterior tal cual. La pelota queda en su posición anterior y aparece marcada en Diferencias.'}
        </p>
        <div className="motion-board">
          <section aria-label="Fotogramas de entrada y salida" className="motion-panel">
            <h2 className="lab-subheading">Fotogramas de la escena</h2>
            <div className="motion-stage">
              <MotionFrame
                rgb={pair.previous}
                label="A · Anterior"
                testId="motion-reference"
                block={block}
                offset={vector}
                tone="#ffd083"
              />
              <MotionFrame
                rgb={pair.current}
                label="B · Actual"
                testId="motion-current"
                block={block}
                vector={vector}
                onSelect={setBlock}
              />
            </div>
            <div className="motion-block" data-testid="motion-vector">
              <span className="motion-source">Bloque de A</span>
              <ArrowRight size={16} aria-hidden="true" />
              <span className="motion-destination">Posición en B</span>
              <strong>{pair.atCut ? 'Mejor coincidencia disponible' : describeMotion(vector)}</strong>
            </div>
            <small className="motion-hint">Pulsa B o usa las flechas para comparar otro bloque.</small>
          </section>
          <section aria-label="Resultado del modelo" className="motion-panel">
            <h2 className="lab-subheading">Predicción y error</h2>
            <div className="motion-stage">
              <MotionFrame rgb={prediction.rgb} label="Predicción" testId="motion-prediction" block={block} />
              <MotionFrame rgb={heatmap} label="Diferencias" testId="motion-difference" />
            </div>
            <div className="motion-result">
              <div>
                <span>
                  Error medio <small>RGB8</small>
                </span>
                <strong data-testid="motion-mae">{number(prediction.mae)}</strong>
              </div>
              <div>
                <span>Píxeles por corregir</span>
                <strong>{number(prediction.changedPixels)}</strong>
              </div>
            </div>
            <small className="motion-hint">
              Negro = igual al original. Cuanto más claro, mayor diferencia.
            </small>
          </section>
        </div>
        <div className="motion-after">
          <div className="motion-controls">
            <div className="motion-transport" role="group" aria-label="Controles de fotograma">
              <button
                disabled={frame === 1}
                onClick={() => goTo(frame - 1)}
                aria-label="Fotograma anterior"
                title="Fotograma anterior"
              >
                <StepBack size={15} />
              </button>
              <button
                onClick={() => {
                  if (!playing && frame === lastFrame) setFrame(1);
                  setPlaying(!playing);
                }}
              >
                {playing ? <Pause size={15} /> : <Play size={15} />}
                {playing ? 'Pausar' : 'Reproducir'}
              </button>
              <button
                disabled={frame === lastFrame}
                onClick={() => goTo(frame + 1)}
                aria-label="Fotograma siguiente"
                title="Fotograma siguiente"
              >
                <StepForward size={15} />
              </button>
            </div>
            <div className="motion-timeline">
              <input
                type="range"
                min={1}
                max={lastFrame}
                value={frame}
                aria-label="Fotograma actual"
                onChange={(event) => goTo(Number(event.target.value))}
              />
              <output>
                A {frame - 1} · B {frame}
              </output>
            </div>
          </div>
          <div className="motion-error-bars" aria-label="Error medio de los dos métodos">
            {(
              [
                ['Copiar tal cual', pair.copy.mae],
                ['Seguir el movimiento', pair.motion.mae],
              ] as const
            ).map(([label, error]) => (
              <div key={label}>
                <span>{label}</span>
                <span className="motion-error-track">
                  <i style={{ width: `${(error / errorLimit) * 100}%` }} />
                </span>
                <strong>{number(error)}</strong>
              </div>
            ))}
          </div>
        </div>
        <details className="lab-disclosure">
          <summary>Cómo se calcula la predicción</summary>
          <p>
            El modelo compara bloques RGB8 de {VIDEO_BLOCK} × {VIDEO_BLOCK}. Busca el bloque con menor error
            absoluto en el fotograma anterior, hasta ±{VIDEO_SEARCH} píxeles por eje. Sin compensación, copia
            A en la misma posición.
          </p>
          <p>
            El bloque de A empieza en ({x + vector.dx}, {y + vector.dy}) y se coloca en B en ({x}, {y}). Para
            hacer visible el error, el mapa toma la media de las diferencias absolutas de los tres canales y
            realza los valores pequeños. Las barras usan el mismo error medio RGB8 que se mide en todo el
            fotograma. El ejemplo trabaja con una secuencia sintética.
          </p>
        </details>
      </div>
    </section>
  );
}
