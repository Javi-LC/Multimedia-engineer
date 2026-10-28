import { useEffect, useRef, useState } from 'react';
import { RefreshCw } from 'lucide-react';
import type { Asset, WaveformData } from '../../shared/contracts';

export function Waveform({ asset }: { asset: Asset }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const [data, setData] = useState<WaveformData>();
  const [error, setError] = useState('');
  const [revision, setRevision] = useState(0);
  const [size, setSize] = useState({ width: 800, height: 300 });
  useEffect(() => {
    const requestId = crypto.randomUUID();
    let active = true;
    setData(undefined);
    setError('');
    void window.engineer
      .waveform(asset.id, requestId)
      .then((result) => {
        if (active) setData(result);
      })
      .catch((cause) => {
        if (active)
          setError(
            cause instanceof Error
              ? cause.message.replace(/^Error invoking remote method '[^']+': Error: /, '')
              : String(cause),
          );
      });
    return () => {
      active = false;
      void window.engineer.cancelWaveform(requestId).catch(() => {});
    };
  }, [asset.id, asset.modified, revision]);

  useEffect(() => {
    if (!canvas.current) return;
    const observer = new ResizeObserver((entries) => {
      const { width, height } = entries[0].contentRect;
      setSize((previous) =>
        previous.width === width && previous.height === height ? previous : { width, height },
      );
    });
    observer.observe(canvas.current);
    return () => observer.disconnect();
  }, []);

  const magnitude = data
    ? Math.max(
        1,
        ...data.buckets.flatMap((bucket) =>
          bucket.peaks.flatMap(([low, high]) => [Math.abs(low), Math.abs(high)]),
        ),
      )
    : 1;
  useEffect(() => {
    const element = canvas.current;
    if (!element) return;
    const ratio = Math.min(window.devicePixelRatio || 1, 2);
    const width = Math.max(1, Math.round(size.width)),
      height = Math.max(1, Math.round(size.height));
    element.width = Math.round(width * ratio);
    element.height = Math.round(height * ratio);
    const ctx = element.getContext('2d');
    if (!ctx || !data) return;
    ctx.scale(ratio, ratio);
    for (let channel = 0; channel < data.channels; channel++) {
      const center = ((channel + 0.5) * height) / data.channels;
      const amplitude = height / data.channels / 2 / magnitude;
      ctx.strokeStyle = '#546d7d';
      ctx.lineWidth = 0.5;
      ctx.beginPath();
      ctx.moveTo(0, center);
      ctx.lineTo(width, center);
      ctx.stroke();
      ctx.fillStyle = channel ? '#36b9b0' : '#40c9ed';
      let offset = 0;
      for (const bucket of data.buckets) {
        const [low, high] = bucket.peaks[channel];
        const x = (offset / data.sampleCount) * width;
        const bucketWidth = (bucket.samples / data.sampleCount) * width;
        ctx.fillRect(
          x,
          center - high * amplitude,
          Math.max(1 / ratio, bucketWidth),
          Math.max(1 / ratio, (high - low) * amplitude),
        );
        offset += bucket.samples;
      }
    }
  }, [data, size, magnitude]);

  return (
    <div className="audio-instrument" aria-busy={!data && !error}>
      <div className="instrument-label">
        <span>AMPLITUD PCM / CANAL</span>
        <span>ENV / FFmpeg</span>
      </div>
      <div className="wave-grid">
        <div className="axis">
          {Array.from({ length: data?.channels ?? 1 }, (_, channel) => (
            <div className="channel-axis" key={channel}>
              <span>
                C{channel + 1} +{magnitude.toFixed(1)}
              </span>
              <span>0.0</span>
              <span>−{magnitude.toFixed(1)}</span>
            </div>
          ))}
        </div>
        <canvas ref={canvas} aria-label="Forma de onda calculada del audio" />
        {!data && (
          <div className={`waveform-message ${error ? 'waveform-error' : ''}`} role="status">
            {error ? (
              <>
                <strong>No se pudo calcular la forma de onda</strong>
                <p>{error}</p>
                <button onClick={() => setRevision((value) => value + 1)}>
                  <RefreshCw size={13} />
                  Reintentar
                </button>
              </>
            ) : (
              <>
                <span>Analizando audio con FFmpeg…</span>
                <small>El archivo se procesa por bloques. Puedes seguir usando la aplicación.</small>
              </>
            )}
          </div>
        )}
      </div>
      <div className="time-ruler">
        {[0, 1, 2, 3, 4].map((i) => (
          <span key={i}>{data ? `${((data.duration * i) / 4).toFixed(2)} s` : '—'}</span>
        ))}
      </div>
      <p className="provenance">
        {data
          ? `Envolvente min/max calculada · canales 1–${data.channels} de ${data.sourceChannels} · FFmpeg a ${data.sampleRate.toLocaleString('es')} Hz · sin remuestreo`
          : error
            ? 'La reproducción sigue disponible si el navegador admite este códec.'
            : 'Calculando los picos de amplitud a la frecuencia de muestreo original…'}
      </p>
    </div>
  );
}
