import { useEffect, useRef, useState } from 'react';
import { AudioLines, FileImage, Film, FolderOpen, Maximize, ZoomIn, ZoomOut } from 'lucide-react';
import type { Asset } from '../../shared/contracts';
import { peakEnvelope } from '../../shared/waveform';

function Waveform({ asset }: { asset: Asset }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const [note, setNote] = useState('Decodificando señal…');
  const [channelCount, setChannelCount] = useState(1);
  const [signalDuration, setSignalDuration] = useState(0);
  useEffect(() => {
    let alive = true;
    const context = new AudioContext();
    const controller = new AbortController();
    async function draw() {
      if (asset.bytes > 32 * 1024 * 1024 || (asset.duration ?? 0) > 300) {
        setNote(
          'Forma de onda limitada a archivos de hasta 32 MiB y 5 minutos. Reproducción disponible abajo.',
        );
        return;
      }
      try {
        const buffer = await context.decodeAudioData(
          await (await fetch(asset.previewUrl!, { signal: controller.signal })).arrayBuffer(),
        );
        if (!alive || !canvas.current) return;
        const element = canvas.current;
        const ctx = element.getContext('2d')!;
        const width = (element.width = 1600);
        const height = (element.height = 500);
        ctx.clearRect(0, 0, width, height);
        const channels = Math.min(buffer.numberOfChannels, 2);
        setChannelCount(channels);
        setSignalDuration(buffer.duration);
        for (let channel = 0; channel < channels; channel++) {
          const data = buffer.getChannelData(channel);
          const center = ((channel + 0.5) * height) / channels;
          const amplitude = (height / channels) * 0.5;
          ctx.strokeStyle = channel ? '#36b9b0' : '#40c9ed';
          ctx.lineWidth = 1;
          ctx.beginPath();
          const envelope = peakEnvelope(data, width);
          for (let bucket = 0; bucket < envelope.length; bucket++) {
            const [low, high] = envelope[bucket];
            const x = (bucket * width) / envelope.length;
            ctx.moveTo(x, center - high * amplitude);
            ctx.lineTo(x, center - low * amplitude);
          }
          ctx.stroke();
        }
        setNote(
          `Envolvente min/max calculada · canales 1–${channels} de ${buffer.numberOfChannels} · decodificación del navegador a ${buffer.sampleRate.toLocaleString('es')} Hz`,
        );
      } catch {
        if (alive)
          setNote(
            'No se pudo leer o decodificar la señal en el navegador integrado. Consulta el archivo y sus datos FFprobe.',
          );
      }
    }
    void draw().finally(() => context.close());
    return () => {
      alive = false;
      controller.abort();
    };
  }, [asset.id, asset.previewUrl, asset.bytes, asset.duration]);
  return (
    <div className="audio-instrument">
      <div className="instrument-label">
        <span>AMPLITUD NORMALIZADA</span>
        <span>ENV / PCM</span>
      </div>
      <div className="wave-grid">
        <div className="axis">
          {Array.from({ length: channelCount }, (_, channel) => (
            <div className="channel-axis" key={channel}>
              <span>C{channel + 1} +1.0</span>
              <span>0.0</span>
              <span>−1.0</span>
            </div>
          ))}
        </div>
        <canvas ref={canvas} aria-label="Forma de onda calculada del audio" />
      </div>
      <div className="time-ruler">
        {[0, 1, 2, 3, 4].map((i) => (
          <span key={i}>{((signalDuration * i) / 4).toFixed(2)} s</span>
        ))}
      </div>
      <p className="provenance">{note}</p>
    </div>
  );
}
export function Viewer({ asset, onImport }: { asset?: Asset; onImport: () => void }) {
  const [zoom, setZoom] = useState(1);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    setZoom(1);
    setFailed(false);
  }, [asset?.id]);
  return (
    <section className="pane viewer">
      <header className="viewer-bar">
        <span className="file-tab">
          {asset?.kind === 'audio' ? (
            <AudioLines size={14} />
          ) : asset?.kind === 'video' ? (
            <Film size={14} />
          ) : (
            <FileImage size={14} />
          )}{' '}
          {asset?.name ?? 'Visor multimedia'} {asset && <span className="cyan-dot" />}
        </span>
        <span className="badge">{asset?.kind.toUpperCase() ?? 'SIN FUENTE'}</span>
      </header>
      <div className="viewer-tools">
        <span>FUENTE ORIGINAL</span>
        <div className="spacer" />
        {asset?.kind === 'image' && (
          <>
            <button title="Reducir imagen" onClick={() => setZoom((value) => Math.max(0.25, value - 0.25))}>
              <ZoomOut size={14} />
            </button>
            <span className="mono">{Math.round(zoom * 100)}%</span>
            <button title="Ampliar imagen" onClick={() => setZoom((value) => Math.min(4, value + 0.25))}>
              <ZoomIn size={14} />
            </button>
            <button title="Ajustar al visor" onClick={() => setZoom(1)}>
              <Maximize size={14} />
            </button>
          </>
        )}
        <span className="muted">{asset?.status === 'ready' ? 'DECODIFICACIÓN LOCAL' : 'OFFLINE FIRST'}</span>
      </div>
      <div className={`viewport ${asset?.kind === 'audio' ? 'audio-viewport' : ''}`}>
        {!asset ? (
          <div className="empty-view">
            <div className="scope-mark">
              <AudioLines size={48} strokeWidth={1} />
            </div>
            <span className="eyebrow">ESPACIO DE TRABAJO / 01</span>
            <h1>Todo empieza con una señal.</h1>
            <p>
              Abre una imagen, una pista de audio o un vídeo.
              <br />
              Inspecciona su estructura con los motores locales.
            </p>
            <button className="primary" onClick={onImport}>
              <FolderOpen size={15} />
              Importar archivos <kbd>Ctrl O</kbd>
            </button>
            <div className="supported">
              <span>IMAGEN</span>
              <span>AUDIO</span>
              <span>VÍDEO</span>
            </div>
          </div>
        ) : asset.status !== 'ready' || asset.kind === 'unknown' ? (
          <div className="empty-view">
            <h2>
              {asset.status === 'error' ? 'No se pudo inspeccionar el archivo' : 'Vista previa no disponible'}
            </h2>
            <p>{asset.error ?? 'El tipo de contenido no dispone de un visor en esta versión.'}</p>
          </div>
        ) : asset.kind === 'audio' ? (
          <Waveform key={asset.id} asset={asset} />
        ) : asset.kind === 'image' ? (
          <img
            className="media-image"
            style={{ transform: `scale(${zoom})` }}
            src={asset.previewUrl}
            alt={asset.name}
            onError={() => setFailed(true)}
          />
        ) : (
          <video
            key={asset.id}
            controls
            preload="metadata"
            src={asset.previewUrl}
            onError={() => setFailed(true)}
          />
        )}
        {failed && (
          <div className="preview-error">
            El visor integrado no puede decodificar este formato. Consulta sus datos en el inspector.
          </div>
        )}
      </div>
      {asset?.kind === 'audio' && (
        <div className="transport">
          <AudioLines size={16} />
          <audio
            key={asset.id}
            controls
            preload="metadata"
            src={asset.previewUrl}
            onError={() => setFailed(true)}
          />
          <span className="mono">{asset.duration?.toFixed(3) ?? '—'} s</span>
        </div>
      )}
      <footer className="viewer-status">
        <span>
          {asset ? `${asset.probe?.streams.length ?? 0} flujos detectados` : 'Ningún archivo seleccionado'}
        </span>
        <span>
          {asset
            ? 'La vista previa depende de los códecs de Chromium'
            : 'Los archivos permanecen en tu equipo'}
        </span>
      </footer>
    </section>
  );
}
