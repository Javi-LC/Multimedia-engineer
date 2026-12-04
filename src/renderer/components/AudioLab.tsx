import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AudioLines, Play, Square } from 'lucide-react';
import {
  AUDIO_ALIAS_RATE,
  AUDIO_ALIAS_TONE,
  AUDIO_REFERENCE_RATE,
  aliasFrequency,
  createQuantizedAudioModel,
  createTone,
  measureAudioSpectrum,
  resampleForPlayback,
  sampleWithoutFilter,
} from '../../shared/audio-learning';
import '../comparison.css';
import '../audio-learning.css';

type Practice = 'aliasing' | 'quantization';
type Playback = { context: AudioContext; source: AudioBufferSourceNode };
const errorGain = 2;

const format = (value: number, digits = 2) =>
  value.toLocaleString('es-ES', { maximumFractionDigits: digits });
const formatMse = (value: number) =>
  value > 0 && value < 1e-6 ? value.toExponential(2).replace('.', ',') : format(value, 6);

function WavePlot({
  title,
  description,
  children,
}: {
  title: string;
  description: string;
  children: React.ReactNode;
}) {
  return (
    <figure className="audio-learning-plot">
      <figcaption>
        <strong>{title}</strong>
        <span>{description}</span>
      </figcaption>
      <svg viewBox="0 0 720 250" role="img" aria-label={title}>
        <g className="audio-plot-grid">
          {[40, 90, 140, 190].map((y) => (
            <line key={y} x1="54" x2="704" y1={y} y2={y} />
          ))}
          {[54, 216, 379, 541, 704].map((x) => (
            <line key={x} x1={x} x2={x} y1="28" y2="206" />
          ))}
        </g>
        <line className="audio-plot-axis" x1="54" x2="704" y1="206" y2="206" />
        <line className="audio-plot-axis" x1="54" x2="54" y1="28" y2="206" />
        <text x="28" y="36">
          1
        </text>
        <text x="30" y="212">
          −1
        </text>
        <text x="374" y="239">
          Tiempo
        </text>
        {children}
      </svg>
    </figure>
  );
}

function AliasingPlot({
  source,
  sampled,
  sampleRate,
}: {
  source: Float32Array;
  sampled: Float32Array;
  sampleRate: number;
}) {
  const windowSeconds = 0.003;
  const sourceCount = Math.min(source.length, Math.ceil(windowSeconds * AUDIO_REFERENCE_RATE));
  const sampledCount = Math.min(sampled.length, Math.ceil(windowSeconds * sampleRate));
  const pathFor = (samples: Float32Array, rate: number, count: number, stepped = false) => {
    const x = (index: number) => 54 + (index / (windowSeconds * rate)) * 650;
    const y = (value: number) => 117 - value * 80;
    if (stepped) {
      let path = `M ${x(0).toFixed(2)} ${y(samples[0]).toFixed(2)}`;
      for (let index = 1; index < count; index++) {
        path += ` H ${x(index).toFixed(2)} V ${y(samples[index]).toFixed(2)}`;
      }
      return path;
    }
    return Array.from({ length: count }, (_, index) => {
      return `${index ? 'L' : 'M'} ${x(index).toFixed(2)} ${y(samples[index]).toFixed(2)}`;
    }).join(' ');
  };
  return (
    <WavePlot
      title="3 kHz antes y después del muestreo"
      description={`Los puntos son las muestras a ${format(sampleRate / 1000, 0)} kHz · ventana de 3 ms`}
    >
      <path className="audio-source-path" d={pathFor(source, AUDIO_REFERENCE_RATE, sourceCount)} />
      <path className="audio-output-path" d={pathFor(sampled, sampleRate, sampledCount, true)} />
      {Array.from({ length: sampledCount }, (_, index) => (
        <circle
          className="audio-sample-point"
          key={index}
          cx={54 + (index / (windowSeconds * sampleRate)) * 650}
          cy={117 - sampled[index] * 80}
          r="4"
        />
      ))}
      <g className="audio-plot-legend">
        <line x1="450" x2="474" y1="20" y2="20" className="audio-source-path" />
        <text x="480" y="24">
          3 kHz · entrada
        </text>
        <line x1="580" x2="604" y1="20" y2="20" className="audio-output-path" />
        <text x="610" y="24">
          {format(sampleRate / 1000, 0)} kHz · muestras
        </text>
      </g>
    </WavePlot>
  );
}

function SpectrumPlot({ samples, sampleRate }: { samples: Float32Array; sampleRate: number }) {
  const { amplitudes, peakHz } = useMemo(
    () => measureAudioSpectrum(samples, sampleRate),
    [samples, sampleRate],
  );
  const columns = 64;
  const binsPerColumn = Math.ceil(amplitudes.length / columns);
  const bars = Array.from({ length: columns }, (_, column) =>
    Math.max(0, ...amplitudes.subarray(column * binsPerColumn, (column + 1) * binsPerColumn)),
  );
  const max = Math.max(...bars, 1e-12);
  const left = 54;
  const width = 650;
  const peakX = left + (peakHz / (sampleRate / 2)) * width;
  return (
    <figure className="audio-learning-plot audio-spectrum">
      <figcaption>
        <strong>Espectro de salida</strong>
        <span>Frecuencia principal medida: {format(peakHz, 0)} Hz</span>
      </figcaption>
      <svg viewBox="0 0 720 250" role="img" aria-label="Espectro de la señal muestreada">
        {[36, 78, 120, 162, 204].map((y) => (
          <line className="audio-plot-grid" key={y} x1={left} x2={left + width} y1={y} y2={y} />
        ))}
        {bars.map((value, index) => {
          const height = (value / max) * 164;
          return (
            <rect
              key={index}
              x={left + (index * width) / columns}
              y={204 - height}
              width="8"
              height={height}
            />
          );
        })}
        {[0, 0.5, 1].map((fraction) => (
          <text
            key={fraction}
            x={left + fraction * width}
            y="226"
            textAnchor={fraction === 1 ? 'end' : fraction === 0 ? 'start' : 'middle'}
          >
            {format((fraction * sampleRate) / 2, 0)} Hz
          </text>
        ))}
        <line className="audio-spectrum-peak" x1={peakX} x2={peakX} y1="29" y2="204" />
      </svg>
    </figure>
  );
}

function QuantizationPlot({
  input,
  output,
  error,
}: {
  input: Float32Array;
  output: Float32Array;
  error: Float32Array;
}) {
  const count = Math.min(input.length, Math.ceil(0.006 * AUDIO_REFERENCE_RATE));
  const path = (samples: Float32Array) => {
    const x = (index: number) => 54 + (index / (count - 1)) * 650;
    const y = (value: number) => 117 - value * 80;
    return Array.from({ length: count }, (_, index) => {
      return `${index ? 'L' : 'M'} ${x(index).toFixed(2)} ${y(samples[index]).toFixed(2)}`;
    }).join(' ');
  };
  const samplePositions = Array.from({ length: 72 }, (_, index) => Math.round((index / 71) * (count - 1)));
  return (
    <WavePlot title="Onda reconstruida" description="Tono de 440 Hz · 48 kHz · ventana de 6 ms">
      <path className="audio-source-path" d={path(input)} />
      <path className="audio-output-path" d={path(output)} />
      <path className="audio-error-path" d={path(error.map((value) => value * errorGain))} />
      {samplePositions.map((index) => (
        <circle
          className="audio-sample-point"
          key={index}
          cx={54 + (index / (count - 1)) * 650}
          cy={117 - output[index] * 80}
          r="2.5"
        />
      ))}
      <g className="audio-plot-legend">
        <line x1="354" x2="378" y1="20" y2="20" className="audio-source-path" />
        <text x="384" y="24">
          Entrada
        </text>
        <line x1="450" x2="474" y1="20" y2="20" className="audio-output-path" />
        <text x="480" y="24">
          Cuantizada
        </text>
        <line x1="570" x2="594" y1="20" y2="20" className="audio-error-path" />
        <text x="600" y="24">
          Error ×{errorGain}
        </text>
      </g>
    </WavePlot>
  );
}

export function AudioLab({ active = true }: { active?: boolean }) {
  const [practice, setPractice] = useState<Practice>('aliasing');
  const [sampleRate, setSampleRate] = useState(AUDIO_ALIAS_RATE);
  const [bits, setBits] = useState(4);
  const [playing, setPlaying] = useState('');
  const [playError, setPlayError] = useState('');
  const playback = useRef<Playback | undefined>(undefined);
  const playbackRequest = useRef(0);
  const source = useMemo(() => createTone(AUDIO_ALIAS_TONE, AUDIO_REFERENCE_RATE, 0.8), []);
  const sampled = useMemo(() => sampleWithoutFilter(source, sampleRate), [source, sampleRate]);
  const quantized = useMemo(() => createQuantizedAudioModel(bits), [bits]);
  const lostPair = quantized.lostPair;

  const stopAudio = useCallback(() => {
    playbackRequest.current++;
    const current = playback.current;
    playback.current = undefined;
    setPlaying('');
    if (current) {
      current.source.onended = null;
      current.source.stop();
      current.source.disconnect();
      void current.context.close().catch(() => {});
    }
  }, []);

  useEffect(() => {
    return stopAudio;
  }, [active, practice, bits, sampleRate, stopAudio]);

  const play = async (label: string, samples: Float32Array, sampleRate: number) => {
    stopAudio();
    const request = ++playbackRequest.current;
    setPlayError('');
    let context: AudioContext | undefined;
    try {
      context = new AudioContext();
      const audio = context;
      await audio.resume();
      if (!active || request !== playbackRequest.current) {
        await audio.close();
        return;
      }
      const playbackSamples = resampleForPlayback(samples, sampleRate, audio.sampleRate);
      const buffer = audio.createBuffer(1, playbackSamples.length, audio.sampleRate);
      buffer.getChannelData(0).set(playbackSamples);
      const sourceNode = audio.createBufferSource();
      const gain = audio.createGain();
      const start = audio.currentTime;
      const end = start + buffer.duration;
      sourceNode.buffer = buffer;
      gain.gain.setValueAtTime(0, start);
      gain.gain.linearRampToValueAtTime(0.2, start + 0.01);
      gain.gain.setValueAtTime(0.2, end - 0.01);
      gain.gain.linearRampToValueAtTime(0, end);
      sourceNode.connect(gain);
      gain.connect(audio.destination);
      sourceNode.onended = () => {
        if (playback.current?.source !== sourceNode) return;
        playback.current = undefined;
        setPlaying('');
        void audio.close().catch(() => {});
      };
      sourceNode.start(start);
      playback.current = { context: audio, source: sourceNode };
      setPlaying(label);
    } catch {
      await context?.close().catch(() => {});
      if (request === playbackRequest.current) {
        setPlaying('');
        setPlayError('No se pudo reproducir la señal. Revisa la salida de audio.');
      }
    }
  };

  return (
    <section className="pane audio-learning" aria-label="Aprender audio">
      <div className="comparison-scroll academy-scroll">
        <div className="lab-heading">
          <h1>Audio</h1>
          <span>Escucha y observa</span>
        </div>
        <div className="audio-practices" role="group" aria-label="Prácticas de audio">
          <button aria-pressed={practice === 'aliasing'} onClick={() => setPractice('aliasing')}>
            Frecuencia de muestreo
          </button>
          <button aria-pressed={practice === 'quantization'} onClick={() => setPractice('quantization')}>
            Bits por muestra
          </button>
        </div>
        {practice === 'aliasing' ? (
          <div className="audio-practice">
            <p className="lab-prompt">Cambia la frecuencia y escucha cómo puede cambiar el tono.</p>
            <label className="audio-rate-control">
              Frecuencia de muestreo
              <select
                aria-label="Frecuencia de muestreo"
                value={sampleRate}
                onChange={(event) => setSampleRate(Number(event.target.value))}
              >
                {[4_000, 8_000, 12_000].map((rate) => (
                  <option key={rate} value={rate}>
                    {rate.toLocaleString('es-ES')} muestras/s
                  </option>
                ))}
              </select>
            </label>
            <div className="audio-frequency-flow" aria-label="Frecuencia de muestreo">
              <div>
                <small>Entrada</small>
                <strong>{format(AUDIO_ALIAS_TONE, 0)} Hz</strong>
                <span>{format(AUDIO_REFERENCE_RATE, 0)} muestras/s</span>
              </div>
              <span aria-hidden="true">→</span>
              <div>
                <small>Salida sin filtro</small>
                <strong>{format(aliasFrequency(AUDIO_ALIAS_TONE, sampleRate), 0)} Hz</strong>
                <span>{sampleRate.toLocaleString('es-ES')} muestras/s</span>
              </div>
            </div>
            <div className="audio-playback-actions">
              <button
                disabled={!active}
                onClick={() => void play('source', source.samples, source.sampleRate)}
              >
                <Play size={14} /> Oír 3 kHz
              </button>
              <button
                disabled={!active}
                onClick={() => void play('alias', sampled.samples, sampled.sampleRate)}
              >
                <AudioLines size={14} /> Oír resultado
              </button>
              {playing && (
                <button onClick={stopAudio}>
                  <Square size={14} /> Detener
                </button>
              )}
            </div>
            <div className="audio-visual-grid">
              <AliasingPlot source={source.samples} sampled={sampled.samples} sampleRate={sampleRate} />
              <SpectrumPlot samples={sampled.samples} sampleRate={sampleRate} />
            </div>
            {playError && (
              <p role="alert" className="comparison-alert error-text">
                {playError}
              </p>
            )}
            <details className="lab-disclosure">
              <summary>Por qué cambia el tono</summary>
              <p>
                Se reduce la señal sin filtro antialias. A 4 kHz, el tono de 3 kHz aparece como 1 kHz; a 8
                kHz, la frecuencia de muestreo supera el doble del tono y se conserva. En audio real, un
                filtro antialias evita que las frecuencias altas se plieguen dentro de la banda audible.
              </p>
            </details>
          </div>
        ) : (
          <div className="audio-practice">
            <p className="lab-prompt">Reduce los bits y observa cómo los escalones deforman la onda.</p>
            <label className="audio-bit-control">
              Bits por muestra
              <input
                type="range"
                aria-label="Bits por muestra"
                min="2"
                max="16"
                step="1"
                value={bits}
                onChange={(event) => setBits(Number(event.target.value))}
              />
              <output>
                {bits} bits · {quantized.levels.toLocaleString('es-ES')} niveles
              </output>
            </label>
            <div className="audio-playback-actions">
              <button
                disabled={!active}
                onClick={() => void play('original', quantized.input, quantized.sampleRate)}
              >
                <Play size={14} /> Oír original
              </button>
              <button
                disabled={!active}
                onClick={() => void play('quantized', quantized.output, quantized.sampleRate)}
              >
                <AudioLines size={14} /> Oír cuantizada
              </button>
              <button
                disabled={!active}
                onClick={() =>
                  void play(
                    'error',
                    quantized.error.map((value) => value * errorGain),
                    quantized.sampleRate,
                  )
                }
              >
                <AudioLines size={14} /> Oír error ×{errorGain}
              </button>
              {playing && (
                <button onClick={stopAudio}>
                  <Square size={14} /> Detener
                </button>
              )}
            </div>
            {lostPair && (
              <div className="audio-lost-samples" data-testid="audio-lost-samples">
                <span>Dos muestras distintas · misma salida</span>
                <strong>
                  {format(lostPair.firstInput, bits > 8 ? 8 : 4)} y{' '}
                  {format(lostPair.secondInput, bits > 8 ? 8 : 4)}
                </strong>
                <span>ambas se reconstruyen como {format(lostPair.reconstructed, 4)}</span>
              </div>
            )}
            <QuantizationPlot input={quantized.input} output={quantized.output} error={quantized.error} />
            <div className="audio-metrics" aria-label="Medidas de cuantización de audio">
              <div>
                <span>Error cuadrático medio</span>
                <strong>{formatMse(quantized.mse)}</strong>
              </div>
              <div>
                <span>Relación señal / ruido</span>
                <strong>{format(quantized.snrDb, 1)} dB</strong>
              </div>
              <div>
                <span>Error máximo</span>
                <strong>{format(quantized.maxError, 5)}</strong>
              </div>
            </div>
            {playError && (
              <p role="alert" className="comparison-alert error-text">
                {playError}
              </p>
            )}
            <details className="lab-disclosure">
              <summary>Cómo se cuantiza</summary>
              <p>
                La onda se normaliza entre −1 y 1. Se redondea cada muestra al nivel más cercano entre{' '}
                {quantized.levels.toLocaleString('es-ES')} niveles PCM. La gráfica y la escucha del error usan
                una ganancia de {errorGain}×. Las métricas usan las muestras completas a ganancia unitaria.
              </p>
            </details>
          </div>
        )}
      </div>
    </section>
  );
}
