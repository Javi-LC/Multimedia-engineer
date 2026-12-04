import { useEffect, useState } from 'react';
import { AudioLines, FileImage, Film, FolderOpen, Maximize, ZoomIn, ZoomOut } from 'lucide-react';
import type { Asset } from '../../shared/contracts';
import { Waveform } from './Waveform';

export function Viewer({ asset, onImport }: { asset?: Asset; onImport: () => void }) {
  const [zoom, setZoom] = useState(1);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    setZoom(1);
    setFailed(false);
  }, [asset?.id]);
  const imageReady = asset?.kind === 'image' && asset.status === 'ready';
  const rawPreview = imageReady && /\.dng$/i.test(asset.name);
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
        <span>{rawPreview ? 'VISTA PREVIA RAW · RGB8 · MÁX. 1600 PX' : 'FUENTE ORIGINAL'}</span>
        <div className="spacer" />
        {imageReady && !failed && (
          <>
            <button
              aria-label="Reducir imagen"
              title="Reducir imagen"
              disabled={zoom === 0.25}
              onClick={() => setZoom((value) => Math.max(0.25, value - 0.25))}
            >
              <ZoomOut size={14} />
            </button>
            <span className="mono">{Math.round(zoom * 100)}%</span>
            <button
              aria-label="Ampliar imagen"
              title="Ampliar imagen"
              disabled={zoom === 4}
              onClick={() => setZoom((value) => Math.min(4, value + 0.25))}
            >
              <ZoomIn size={14} />
            </button>
            <button aria-label="Ajustar al visor" title="Ajustar al visor" onClick={() => setZoom(1)}>
              <Maximize size={14} />
            </button>
          </>
        )}
        <span className="muted">{asset?.status === 'ready' ? 'DECODIFICACIÓN LOCAL' : 'OFFLINE FIRST'}</span>
      </div>
      <div
        className={`viewport ${asset?.kind === 'audio' ? 'audio-viewport' : ''} ${imageReady ? 'image-viewport' : ''}`}
        tabIndex={imageReady && !failed && zoom > 1 ? 0 : undefined}
        aria-label={imageReady && !failed && zoom > 1 ? 'Vista de imagen ampliada' : undefined}
        role={imageReady && !failed && zoom > 1 ? 'region' : undefined}
      >
        {!asset ? (
          <div className="empty-view">
            <div className="scope-mark">
              <AudioLines size={48} strokeWidth={1} />
            </div>
            <h1>Visor multimedia</h1>
            <p>
              Abre una imagen, una pista de audio o un vídeo.
              <br />
              Inspecciona su estructura con los motores locales.
            </p>
            <button className="primary" onClick={onImport}>
              <FolderOpen size={15} />
              Importar archivos <kbd>Ctrl O</kbd>
            </button>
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
            style={{ width: `${95 * zoom}%`, height: `${95 * zoom}%` }}
            src={asset.previewUrl}
            alt={asset.name}
            hidden={failed}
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
          <div className="preview-error" role="status">
            El visor integrado no puede decodificar este formato. Consulta sus datos en el inspector.
          </div>
        )}
      </div>
      {asset?.kind === 'audio' && asset.status === 'ready' && (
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
