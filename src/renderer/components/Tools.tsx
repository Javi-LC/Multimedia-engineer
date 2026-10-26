import { useState } from 'react';
import { FolderCog, RefreshCw, Search } from 'lucide-react';
import type { Registry } from '../../shared/contracts';
export function Tools({
  registry,
  scan,
  configure,
}: {
  registry: Registry;
  scan: () => void;
  configure: () => void;
}) {
  const [catalog, setCatalog] = useState<'encoders' | 'decoders' | 'formats' | 'filters'>('encoders');
  const [query, setQuery] = useState('');
  const entries = registry[catalog].filter((item) =>
    `${item.id} ${item.label}`.toLowerCase().includes(query.toLowerCase()),
  );
  return (
    <section className="pane tools-view">
      <header className="panel-title">
        <span>MOTORES Y CAPACIDADES</span>
        <span className="index">REGISTRY</span>
      </header>
      <div className="tools-actions">
        <button onClick={configure}>
          <FolderCog size={14} />
          Configurar carpeta
        </button>
        <button onClick={scan}>
          <RefreshCw size={14} />
          Detectar de nuevo
        </button>
      </div>
      <div className="engine-list">
        {registry.tools.map((tool) => (
          <div className="engine" key={tool.id}>
            <div>
              <span className={`status-light ${tool.available ? 'ok' : 'warn'}`} />
              <strong>{tool.id}</strong>
              <span className="badge">{tool.available ? 'DISPONIBLE' : 'NO DETECTADO'}</span>
            </div>
            <code>{tool.version ?? tool.error}</code>
            <small>{tool.path ?? 'Selecciona la carpeta bin que contiene los ejecutables.'}</small>
          </div>
        ))}
      </div>
      <div className="catalog-tabs">
        {(['encoders', 'decoders', 'formats', 'filters'] as const).map((kind, i) => (
          <button key={kind} className={catalog === kind ? 'selected' : ''} onClick={() => setCatalog(kind)}>
            {['Encoders', 'Decoders', 'Formatos', 'Filtros'][i]} <span>{registry[kind].length}</span>
          </button>
        ))}
      </div>
      <label className="search">
        <Search size={13} />
        <input
          placeholder="Buscar en capacidades detectadas…"
          aria-label="Buscar capacidades"
          value={query}
          onChange={(event) => setQuery(event.target.value)}
        />
      </label>
      <div className="scroll">
        <table className="catalog-table">
          <thead>
            <tr>
              <th>IDENTIFICADOR</th>
              <th>FLAGS</th>
              <th>DESCRIPCIÓN DEL MOTOR</th>
            </tr>
          </thead>
          <tbody>
            {entries.slice(0, 300).map((entry) => (
              <tr key={entry.id}>
                <td>{entry.id}</td>
                <td>{entry.flags}</td>
                <td>{entry.label}</td>
              </tr>
            ))}
          </tbody>
        </table>
        {entries.length > 300 && (
          <p className="hint">Mostrando 300 de {entries.length}. Filtra para acotar el catálogo.</p>
        )}
        {!entries.length && <p className="hint">No hay capacidades que mostrar.</p>}
      </div>
      <footer className="panel-footer">
        <span className="muted">
          Introspección real · {new Date(registry.scannedAt).toLocaleTimeString('es')}
        </span>
      </footer>
    </section>
  );
}
