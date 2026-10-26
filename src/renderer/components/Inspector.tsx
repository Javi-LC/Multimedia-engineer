import { useState } from 'react';
import { Download, Search } from 'lucide-react';
import type { Asset, Json } from '../../shared/contracts';
export function formatBytes(bytes: number) {
  return bytes < 1024
    ? `${bytes} B`
    : bytes < 1048576
      ? `${(bytes / 1024).toFixed(1)} KiB`
      : `${(bytes / 1048576).toFixed(2)} MiB`;
}
function JsonNode({
  name,
  value,
  depth = 0,
  query,
}: {
  name: string;
  value: Json;
  depth?: number;
  query: string;
}) {
  if (query && !`${name} ${JSON.stringify(value)}`.toLowerCase().includes(query.toLowerCase())) return null;
  if (value !== null && typeof value === 'object')
    return (
      <details open={query ? true : depth < 1} className="json-node">
        <summary>
          {name}{' '}
          <span className="muted">
            {Array.isArray(value) ? `[${value.length}]` : `{${Object.keys(value).length}}`}
          </span>
        </summary>
        <div>
          {Object.entries(value).map(([key, item]) => (
            <JsonNode key={key} name={key} value={item} depth={depth + 1} query={query} />
          ))}
        </div>
      </details>
    );
  return (
    <div className="property" title={`${name}: ${value}`}>
      <span>{name}</span>
      <code>{value === null ? 'Desconocido' : String(value)}</code>
    </div>
  );
}
export function Inspector({ asset, exportMetadata }: { asset?: Asset; exportMetadata: () => void }) {
  const [query, setQuery] = useState('');
  const [technical, setTechnical] = useState(false);
  const stream = asset?.probe?.streams.find(
    (item) => item.codec_type === (asset.kind === 'audio' ? 'audio' : 'video'),
  );
  return (
    <section className="pane inspector">
      <header className="panel-title">
        <span>INSPECTOR</span>
        <span className="index">02</span>
      </header>
      <div className="segmented">
        <button className={!technical ? 'selected' : ''} onClick={() => setTechnical(false)}>
          Resumen
        </button>
        <button className={technical ? 'selected' : ''} onClick={() => setTechnical(true)}>
          Técnico / árbol
        </button>
      </div>
      <label className="search">
        <Search size={13} />
        <input
          placeholder="Filtrar propiedades…"
          aria-label="Filtrar propiedades"
          value={query}
          onChange={(event) => setQuery(event.target.value)}
        />
      </label>
      <div className="scroll inspector-content">
        {!asset ? (
          <p className="hint">Selecciona un archivo para inspeccionar sus propiedades.</p>
        ) : (
          <>
            <h3>
              ARCHIVO <span>· sistema de archivos</span>
            </h3>
            <JsonNode name="Nombre" value={asset.name} query={query} />
            <JsonNode
              name="Tamaño"
              value={`${formatBytes(asset.bytes)} · ${asset.bytes.toLocaleString('es')} bytes`}
              query={query}
            />
            <JsonNode name="Modificado" value={asset.modified} query={query} />
            <JsonNode name="Ruta" value={asset.path} query={query} />
            <h3>
              CLASIFICACIÓN <span>· inferida</span>
            </h3>
            <JsonNode name="Tipo de medio" value={asset.kind} query={query} />
            {asset.error && <p className="error-text">{asset.error}</p>}
            {asset.probe && (
              <>
                <h3>SONDA FFPROBE</h3>
                <p className="provenance">
                  Leído por el motor. Duración, bitrate y FPS pueden ser estimaciones del demuxer. Los campos
                  ausentes son desconocidos.
                </p>
                {technical ? (
                  <>
                    <JsonNode name="Contenedor" value={asset.probe.format} query={query} />
                    <JsonNode name="Flujos" value={asset.probe.streams} query={query} />
                    <JsonNode name="Capítulos" value={asset.probe.chapters} query={query} />
                  </>
                ) : (
                  <>
                    {Object.entries({
                      Contenedor: asset.probe.format.format_long_name ?? null,
                      Duración: asset.probe.format.duration ? `${asset.probe.format.duration} s` : null,
                      Bitrate: asset.probe.format.bit_rate ? `${asset.probe.format.bit_rate} bit/s` : null,
                      Códec: stream?.codec_long_name ?? null,
                      Resolución: stream?.width ? `${stream.width} × ${stream.height}` : null,
                      'Formato de píxel': stream?.pix_fmt ?? null,
                      'Frecuencia de muestreo': stream?.sample_rate ? `${stream.sample_rate} Hz` : null,
                      Canales: stream?.channels ?? null,
                      'Bits por muestra': stream?.bits_per_raw_sample ?? stream?.bits_per_sample ?? null,
                    })
                      .filter(
                        ([key]) =>
                          !(asset.kind === 'audio' && ['Resolución', 'Formato de píxel'].includes(key)) &&
                          !(
                            asset.kind === 'image' &&
                            ['Frecuencia de muestreo', 'Canales', 'Duración', 'Bitrate'].includes(key)
                          ),
                      )
                      .map(([key, value]) => (
                        <JsonNode key={key} name={key} value={value} query={query} />
                      ))}
                    <h3>
                      FLUJOS <span>{asset.probe.streams.length}</span>
                    </h3>
                    {asset.probe.streams.map((item, i) => (
                      <JsonNode
                        key={i}
                        name={`#${item.index} ${item.codec_type} / ${item.codec_name}`}
                        value={item}
                        depth={1}
                        query={query}
                      />
                    ))}
                  </>
                )}
              </>
            )}
          </>
        )}
      </div>
      <footer className="panel-footer">
        <button disabled={!asset} onClick={exportMetadata}>
          <Download size={13} />
          Exportar metadatos
        </button>
        <span className="muted">JSON</span>
      </footer>
    </section>
  );
}
