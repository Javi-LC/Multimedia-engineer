import { useCallback, useEffect, useRef, useState } from 'react';
import { Group, Panel, Separator, type Layout } from 'react-resizable-panels';
import {
  Activity,
  AudioLines,
  ChevronRight,
  Cpu,
  FileImage,
  Film,
  FolderOpen,
  LayoutTemplate,
  Plus,
  RefreshCw,
  Search,
  Terminal,
  Trash2,
  X,
} from 'lucide-react';
import type { Snapshot } from '../shared/contracts';
import { Inspector, formatBytes } from './components/Inspector';
import { Viewer } from './components/Viewer';
import { Tools } from './components/Tools';
import { Operations } from './components/Operations';
import { Tasks } from './components/Tasks';
function loadLayout(key: string): Layout | undefined {
  try {
    const value: unknown = JSON.parse(localStorage.getItem(key) ?? 'null');
    return value &&
      typeof value === 'object' &&
      Object.values(value).every(
        (item) => typeof item === 'number' && Number.isFinite(item) && item >= 0 && item <= 100,
      )
      ? (value as Layout)
      : undefined;
  } catch {
    return undefined;
  }
}
export function App() {
  const [snapshot, setSnapshot] = useState<Snapshot>();
  const [selected, setSelected] = useState<string>();
  const [view, setView] = useState<'workspace' | 'tools'>('workspace');
  const [query, setQuery] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('Inicializando motores locales…');
  const [layoutRevision, setLayoutRevision] = useState(0);
  const search = useRef<HTMLInputElement>(null);
  const [context, setContext] = useState<string>();
  const [rightTab, setRightTab] = useState<'inspector' | 'operations'>('inspector');
  const [bottomTab, setBottomTab] = useState<'diagnostics' | 'tasks'>('diagnostics');
  const asset = snapshot?.assets.find((item) => item.id === selected);
  const taskRunning = snapshot?.tasks.some((task) => task.state === 'running') ?? false;
  const refresh = useCallback(async () => {
    const data = await window.engineer.snapshot();
    setSnapshot(data);
    setSelected((old) => (data.assets.some((item) => item.id === old) ? old : data.assets[0]?.id));
  }, []);
  const perform = useCallback(
    async (action: () => Promise<unknown>, label: string) => {
      setBusy(true);
      setError('');
      setMessage(label);
      try {
        await action();
        await refresh();
        setMessage('Sistema preparado');
      } catch (cause) {
        setError(
          cause instanceof Error
            ? cause.message.replace(/^Error invoking remote method '[^']+': Error: /, '')
            : String(cause),
        );
        setMessage('La operación requiere atención');
      } finally {
        setBusy(false);
      }
    },
    [refresh],
  );
  const importFiles = useCallback(() => {
    void perform(async () => {
      const items = await window.engineer.importFiles();
      if (items.length) {
        setSelected(items[items.length - 1].id);
        setView('workspace');
      }
    }, 'Importando e inspeccionando archivos…');
  }, [perform]);
  useEffect(() => {
    void refresh()
      .then(() => setMessage('Sistema preparado'))
      .catch((cause) => setError(String(cause)));
    return window.engineer.onChanged(() => {
      void refresh().catch((cause) => setError(String(cause)));
    });
  }, [refresh]);
  useEffect(() => window.engineer.onImportRequested(importFiles), [importFiles]);
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'k') {
        event.preventDefault();
        search.current?.focus();
      }
      if (event.key === 'Escape') {
        setQuery('');
        setContext(undefined);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);
  const filter = (text: string) => text.toLowerCase().includes(query.toLowerCase());
  const resetLayout = () => {
    localStorage.removeItem('me-columns');
    localStorage.removeItem('me-rows');
    setLayoutRevision((value) => value + 1);
    setQuery('');
  };
  const actions = [
    { title: 'Importar archivos', execute: importFiles },
    {
      title: 'Motores y capacidades',
      execute: () => {
        setView('tools');
        setQuery('');
      },
    },
    { title: 'Restablecer distribución de paneles', execute: resetLayout },
  ];
  if (!snapshot)
    return (
      <div className="boot">
        <Activity size={40} />
        <h1>Multimedia Engineer</h1>
        <p>{error || message}</p>
      </div>
    );
  return (
    <div className="app" onClick={() => context && setContext(undefined)}>
      <header className="app-header">
        <div className="brand-symbol">
          <AudioLines size={24} />
        </div>
        <div className="brand">
          <strong>
            MULTIMEDIA <span>ENGINEER</span>
          </strong>
          <small>ADVANCED MEDIA ENGINEERING WORKSTATION</small>
        </div>
        <span className="version">0.1 / FOUNDATION</span>
        <div className="spacer" />
        <div className="global-search">
          <Search size={14} />
          <input
            ref={search}
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Buscar archivos o funciones…"
            aria-label="Búsqueda global"
          />
          <kbd>Ctrl K</kbd>
          {query && (
            <div className="search-results">
              {actions
                .filter((action) => filter(action.title))
                .map((action) => (
                  <button key={action.title} onClick={action.execute}>
                    <ChevronRight size={14} />
                    {action.title}
                  </button>
                ))}
              {snapshot.assets
                .filter((item) => filter(item.name))
                .slice(0, 10)
                .map((item) => (
                  <button
                    key={item.id}
                    onClick={() => {
                      setSelected(item.id);
                      setView('workspace');
                      setQuery('');
                    }}
                  >
                    <FileImage size={14} />
                    {item.name}
                  </button>
                ))}
            </div>
          )}
        </div>
        <span className="local-badge">
          <span className="status-light ok" />
          LOCAL
        </span>
      </header>
      <nav className="workspace-tabs">
        <button className={view === 'workspace' ? 'active' : ''} onClick={() => setView('workspace')}>
          <Activity size={14} />
          Inspección
        </button>
        <button className={view === 'tools' ? 'active' : ''} onClick={() => setView('tools')}>
          <Cpu size={14} />
          Motores y capacidades
        </button>
        <div className="spacer" />
        <button onClick={resetLayout} title="Restablecer distribución">
          <LayoutTemplate size={14} />
        </button>
        <button className="import-button" disabled={busy} onClick={importFiles}>
          <Plus size={15} />
          Importar <kbd>Ctrl O</kbd>
        </button>
      </nav>
      {error && (
        <div role="alert" className="error-banner">
          <span>{error}</span>
          <button title="Cerrar error" onClick={() => setError('')}>
            <X size={14} />
          </button>
        </div>
      )}
      <main className="workspace">
        <Group
          key={`rows-${layoutRevision}`}
          orientation="vertical"
          defaultLayout={loadLayout('me-rows')}
          onLayoutChanged={(layout) => localStorage.setItem('me-rows', JSON.stringify(layout))}
        >
          <Panel id="work" defaultSize="77%" minSize="45%">
            <Group
              key={`columns-${layoutRevision}`}
              defaultLayout={loadLayout('me-columns')}
              onLayoutChanged={(layout) => localStorage.setItem('me-columns', JSON.stringify(layout))}
            >
              <Panel id="assets" defaultSize="18%" minSize="180px" maxSize="32%">
                <aside className="pane explorer">
                  <header className="panel-title">
                    <span>EXPLORADOR</span>
                    <span className="index">01</span>
                  </header>
                  <div className="section-bar">
                    <FolderOpen size={13} />
                    <span>Sesión local</span>
                    <span className="count">{snapshot.assets.length}</span>
                  </div>
                  <div className="asset-columns">
                    <span>NOMBRE / CONTENIDO</span>
                    <span>TAMAÑO</span>
                  </div>
                  <div className="scroll asset-list">
                    {snapshot.assets.map((item) => (
                      <button
                        key={item.id}
                        data-testid="asset-row"
                        className={`asset ${item.id === selected ? 'selected' : ''}`}
                        title={item.path}
                        onClick={() => {
                          setSelected(item.id);
                          setView('workspace');
                        }}
                        onContextMenu={(event) => {
                          event.preventDefault();
                          setSelected(item.id);
                          setContext(item.id);
                        }}
                      >
                        {item.kind === 'audio' ? (
                          <AudioLines size={18} />
                        ) : item.kind === 'video' ? (
                          <Film size={18} />
                        ) : (
                          <FileImage size={18} />
                        )}
                        <span>
                          <strong>{item.name}</strong>
                          <small>
                            {item.status === 'ready'
                              ? item.kind.toUpperCase()
                              : item.status === 'error'
                                ? 'ERROR DE INSPECCIÓN'
                                : 'SIN INSPECCIONAR'}
                          </small>
                        </span>
                        <code>{formatBytes(item.bytes)}</code>
                      </button>
                    ))}
                    {!snapshot.assets.length && (
                      <div className="explorer-empty">
                        <FolderOpen size={25} />
                        <p>Tu sesión está vacía.</p>
                        <button onClick={importFiles}>Añadir archivos</button>
                        <small>Los originales se conservan.</small>
                      </div>
                    )}
                    {context && (
                      <div className="context-menu">
                        <button
                          onClick={() =>
                            void perform(() => window.engineer.reinspect(context), 'Inspeccionando…')
                          }
                        >
                          <RefreshCw size={13} />
                          Volver a inspeccionar
                        </button>
                        <button
                          onClick={() =>
                            void perform(() => window.engineer.removeAsset(context), 'Quitando de la sesión…')
                          }
                        >
                          <Trash2 size={13} />
                          Quitar de la sesión
                        </button>
                      </div>
                    )}
                  </div>
                  <div className="explorer-bottom">
                    <span className="eyebrow">MOTORES LOCALES</span>
                    {snapshot.registry.tools.map((tool) => (
                      <button key={tool.id} onClick={() => setView('tools')}>
                        <span className={`status-light ${tool.available ? 'ok' : 'warn'}`} />
                        <span>{tool.id}</span>
                        <span className="muted">{tool.available ? 'listo' : 'no detectado'}</span>
                      </button>
                    ))}
                    <p>
                      Sesión restaurada automáticamente.
                      <br />
                      Procesamiento sin conexión.
                    </p>
                  </div>
                </aside>
              </Panel>
              <Separator className="resize-handle" />
              <Panel id="viewer" defaultSize="57%" minSize="30%">
                {view === 'tools' ? (
                  <Tools
                    registry={snapshot.registry}
                    scan={() => void perform(() => window.engineer.scanTools(), 'Descubriendo capacidades…')}
                    configure={() =>
                      void perform(() => window.engineer.configureTools(), 'Configurando motores…')
                    }
                  />
                ) : (
                  <Viewer asset={asset} onImport={importFiles} />
                )}
              </Panel>
              <Separator className="resize-handle" />
              <Panel id="inspector" defaultSize="25%" minSize="260px" maxSize="42%">
                <div className="right-panel">
                  <div className="right-tabs">
                    <button
                      className={rightTab === 'inspector' ? 'selected' : ''}
                      onClick={() => setRightTab('inspector')}
                    >
                      Propiedades
                    </button>
                    <button
                      className={rightTab === 'operations' ? 'selected' : ''}
                      onClick={() => setRightTab('operations')}
                    >
                      Procesamiento
                    </button>
                  </div>
                  {rightTab === 'inspector' ? (
                    <Inspector
                      asset={asset}
                      exportMetadata={() =>
                        asset &&
                        void perform(() => window.engineer.exportMetadata(asset.id), 'Exportando metadatos…')
                      }
                    />
                  ) : (
                    <Operations
                      asset={asset}
                      operations={snapshot.operations}
                      running={busy || snapshot.tasks.some((task) => task.state === 'running')}
                      execute={(request) => {
                        setBottomTab('tasks');
                        void perform(() => window.engineer.run(request), 'Preparando procesamiento…');
                      }}
                    />
                  )}
                </div>
              </Panel>
            </Group>
          </Panel>
          <Separator className="resize-handle horizontal" />
          <Panel id="console" defaultSize="23%" minSize="110px" maxSize="45%">
            <section className="pane console">
              <header className="panel-title console-tabs">
                <button
                  className={bottomTab === 'diagnostics' ? 'selected' : ''}
                  onClick={() => setBottomTab('diagnostics')}
                >
                  <Terminal size={13} />
                  DIAGNOSTICOS
                </button>
                <button
                  className={bottomTab === 'tasks' ? 'selected' : ''}
                  onClick={() => setBottomTab('tasks')}
                >
                  TAREAS <span>{snapshot.tasks.length}</span>
                </button>
                <div className="spacer" />
                <span className="index">ENGINE LOG</span>
              </header>
              {bottomTab === 'tasks' ? (
                <Tasks
                  tasks={snapshot.tasks}
                  cancel={(id) => void perform(() => window.engineer.cancel(id), 'Cancelando...')}
                />
              ) : (
                <div className="scroll log">
                  <div>
                    <time>ESTADO</time>
                    <span className={busy || taskRunning ? 'amber' : 'cyan'}>
                      {taskRunning ? 'Tarea en ejecución; consulta el panel Tareas' : message}
                    </span>
                  </div>
                  {snapshot.registry.tools.map((tool) => (
                    <div key={tool.id}>
                      <time>{tool.available ? 'READY' : 'WARN'}</time>
                      <span>{tool.version ?? `${tool.id}: ${tool.error}`}</span>
                    </div>
                  ))}
                  {snapshot.registry.diagnostics.map((item, i) => (
                    <div key={i}>
                      <time>WARN</time>
                      <span>{item}</span>
                    </div>
                  ))}
                  {asset && (
                    <div>
                      <time>ASSET</time>
                      <span>{asset.path}</span>
                    </div>
                  )}
                  {asset?.error && (
                    <div className="error-text">
                      <time>PROBE</time>
                      <span>{asset.error}</span>
                    </div>
                  )}
                  <div>
                    <time>REGISTRY</time>
                    <span>
                      {snapshot.registry.encoders.length} encoders · {snapshot.registry.decoders.length}{' '}
                      decoders · {snapshot.registry.filters.length} filtros ·{' '}
                      {snapshot.registry.formats.length} formatos
                    </span>
                  </div>
                </div>
              )}
            </section>
          </Panel>
        </Group>
      </main>
      <footer className="statusbar">
        <span>
          <span className={`status-light ${busy || taskRunning ? 'warn' : 'ok'}`} />
          {busy || taskRunning ? 'PROCESANDO' : 'PREPARADO'}
        </span>
        <span>{snapshot.assets.length} archivos</span>
        <span>{asset ? formatBytes(asset.bytes) : 'Sin selección'}</span>
        <div className="spacer" />
        <span>
          FFPROBE /{' '}
          {snapshot.registry.tools.find((tool) => tool.id === 'ffprobe')?.available
            ? 'ONLINE'
            : 'NO DISPONIBLE'}
        </span>
        <span>WORKSPACE 01</span>
      </footer>
    </div>
  );
}
