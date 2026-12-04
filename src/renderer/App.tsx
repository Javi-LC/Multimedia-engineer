import { Activity as ReactActivity, useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { Group, Panel, Separator, usePanelRef, type Layout } from 'react-resizable-panels';
import {
  Activity,
  AudioLines,
  FlaskConical,
  ChartScatter,
  GraduationCap,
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
import type { JpegExample } from '../shared/jpeg-blocks';
import { Inspector, formatBytes } from './components/Inspector';
import { Viewer } from './components/Viewer';
import { Tools } from './components/Tools';
import { Operations } from './components/Operations';
import { Tasks } from './components/Tasks';
import { ComparisonLab } from './components/ComparisonLab';
import { ExperimentLab } from './components/ExperimentLab';
import { LearningWorkspace, type LearningLesson } from './components/LearningWorkspace';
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
  const [view, setView] = useState<'workspace' | 'tools' | 'comparison' | 'experiments' | 'learn'>(
    'workspace',
  );
  const [comparisonPair, setComparisonPair] = useState<{ referenceId: string; candidateId: string }>();
  const [learningLesson, setLearningLesson] = useState<LearningLesson>('quantization');
  const [lessonExperiment, setLessonExperiment] = useState<{ referenceId: string; revision: number }>();
  const [query, setQuery] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('Inicializando motores locales…');
  const [layoutRevision, setLayoutRevision] = useState(0);
  const search = useRef<HTMLInputElement>(null);
  const [context, setContext] = useState<string>();
  const [rightTab, setRightTab] = useState<'inspector' | 'operations'>('inspector');
  const [bottomTab, setBottomTab] = useState<'diagnostics' | 'tasks'>('diagnostics');
  const [labPanels, setLabPanels] = useState(false);
  const [consoleOpen, setConsoleOpen] = useState(false);
  const explorerPanel = usePanelRef();
  const inspectorPanel = usePanelRef();
  const consolePanel = usePanelRef();
  const labView = view === 'learn' || view === 'comparison' || view === 'experiments';
  const showPanels = !labView || labPanels;
  const ready = !!snapshot;
  useLayoutEffect(() => {
    if (!ready) return;
    for (const panel of [explorerPanel.current, inspectorPanel.current]) {
      if (showPanels) panel?.expand();
      else panel?.collapse();
    }
  }, [ready, showPanels, layoutRevision, explorerPanel, inspectorPanel]);
  useLayoutEffect(() => {
    if (!ready) return;
    if (consoleOpen) consolePanel.current?.expand();
    else consolePanel.current?.collapse();
  }, [ready, consoleOpen, layoutRevision, consolePanel]);
  const asset = snapshot?.assets.find((item) => item.id === selected);
  const experimentRunning =
    snapshot?.experiments.some((experiment) => experiment.state === 'running') ?? false;
  const taskRunning =
    (snapshot?.tasks.some((task) => task.state === 'running') ?? false) || experimentRunning;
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
  const openJpegExperiment = (example: JpegExample) => {
    void perform(async () => {
      const reference = await window.engineer.prepareJpegExperiment(example);
      setLessonExperiment((previous) => ({
        referenceId: reference.id,
        revision: (previous?.revision ?? 0) + 1,
      }));
      setView('experiments');
    }, 'Preparando el ejemplo PNG…');
  };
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
      title: 'Laboratorio de imagen',
      execute: () => {
        setComparisonPair(undefined);
        setView('comparison');
        setQuery('');
      },
    },
    {
      title: 'Aprender · cuantización visual',
      execute: () => {
        setLearningLesson('quantization');
        setView('learn');
        setQuery('');
      },
    },
    {
      title: 'Aprender · crominancia 4:4:4, 4:2:2 y 4:2:0',
      execute: () => {
        setLearningLesson('chroma');
        setView('learn');
        setQuery('');
      },
    },
    {
      title: 'Aprender · JPEG por bloques, DCT y cuantización',
      execute: () => {
        setLearningLesson('jpeg-blocks');
        setView('learn');
        setQuery('');
      },
    },
    {
      title: 'Aprender · audio, aliasing y cuantización',
      execute: () => {
        setLearningLesson('audio');
        setView('learn');
        setQuery('');
      },
    },
    {
      title: 'Aprender · vídeo y predicción de movimiento',
      execute: () => {
        setLearningLesson('video');
        setView('learn');
        setQuery('');
      },
    },
    {
      title: 'Tasa–distorsión',
      execute: () => {
        setView('experiments');
        setQuery('');
      },
    },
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
        </div>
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
      </header>
      <nav className="workspace-tabs">
        <button className={view === 'workspace' ? 'active' : ''} onClick={() => setView('workspace')}>
          <Activity size={14} />
          Inspección
        </button>
        <button className={view === 'learn' ? 'active' : ''} onClick={() => setView('learn')}>
          <GraduationCap size={14} />
          Aprender
        </button>
        <button
          className={view === 'comparison' ? 'active' : ''}
          onClick={() => {
            setComparisonPair(undefined);
            setView('comparison');
          }}
        >
          <FlaskConical size={14} />
          Comparar
        </button>
        <button className={view === 'experiments' ? 'active' : ''} onClick={() => setView('experiments')}>
          <ChartScatter size={14} />
          Tasa–distorsión
        </button>
        <div className="spacer" />
        <button
          className={view === 'tools' ? 'active' : ''}
          aria-label="Motores y capacidades"
          onClick={() => setView('tools')}
        >
          <Cpu size={14} /> Motores
        </button>
        {labView && (
          <button aria-pressed={labPanels} onClick={() => setLabPanels(!labPanels)}>
            <LayoutTemplate size={14} /> Paneles
          </button>
        )}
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
          onLayoutChanged={(layout) => {
            if (layout.console > 0) localStorage.setItem('me-rows', JSON.stringify(layout));
          }}
        >
          <Panel id="work" defaultSize="77%" minSize="45%">
            <Group
              key={`columns-${layoutRevision}`}
              defaultLayout={loadLayout('me-columns')}
              onLayoutChanged={(layout) => {
                if (layout.assets > 0 && layout.inspector > 0)
                  localStorage.setItem('me-columns', JSON.stringify(layout));
              }}
            >
              <Panel
                id="assets"
                panelRef={explorerPanel}
                collapsible
                defaultSize="18%"
                minSize="180px"
                maxSize="32%"
              >
                <aside className="pane explorer" hidden={!showPanels}>
                  <header className="panel-title">
                    <span>EXPLORADOR</span>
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
              <Separator
                className="resize-handle"
                style={showPanels ? undefined : { visibility: 'hidden' }}
              />
              <Panel id="viewer" defaultSize="57%" minSize="30%">
                {view === 'tools' ? (
                  <Tools
                    registry={snapshot.registry}
                    scan={() => void perform(() => window.engineer.scanTools(), 'Descubriendo capacidades…')}
                    configure={() =>
                      void perform(() => window.engineer.configureTools(), 'Configurando motores…')
                    }
                  />
                ) : view === 'comparison' ? (
                  <ComparisonLab
                    assets={snapshot.assets}
                    registry={snapshot.registry}
                    initialPair={comparisonPair}
                  />
                ) : view === 'workspace' ? (
                  <Viewer asset={asset} onImport={importFiles} />
                ) : null}
                <ReactActivity mode={view === 'learn' ? 'visible' : 'hidden'}>
                  <LearningWorkspace
                    lesson={learningLesson}
                    onLesson={setLearningLesson}
                    onExperiment={openJpegExperiment}
                    experimentBusy={busy || taskRunning}
                  />
                </ReactActivity>
                <ReactActivity mode={view === 'experiments' ? 'visible' : 'hidden'}>
                  <ExperimentLab
                    key={lessonExperiment?.revision ?? 0}
                    assets={snapshot.assets}
                    operations={snapshot.operations}
                    registry={snapshot.registry}
                    experiments={snapshot.experiments}
                    lessonReferenceId={lessonExperiment?.referenceId}
                    onCompare={(referenceId, candidateId) => {
                      setComparisonPair({ referenceId, candidateId });
                      setView('comparison');
                    }}
                  />
                </ReactActivity>
              </Panel>
              <Separator
                className="resize-handle"
                style={showPanels ? undefined : { visibility: 'hidden' }}
              />
              <Panel
                id="inspector"
                panelRef={inspectorPanel}
                collapsible
                defaultSize="25%"
                minSize="260px"
                maxSize="42%"
              >
                <div className="right-panel" hidden={!showPanels}>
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
                      running={busy || taskRunning}
                      execute={(request) => {
                        setBottomTab('tasks');
                        setConsoleOpen(true);
                        void perform(() => window.engineer.run(request), 'Preparando procesamiento…');
                      }}
                    />
                  )}
                </div>
              </Panel>
            </Group>
          </Panel>
          <Separator
            className="resize-handle horizontal"
            style={consoleOpen ? undefined : { visibility: 'hidden' }}
          />
          <Panel
            id="console"
            panelRef={consolePanel}
            collapsible
            defaultSize="23%"
            minSize="110px"
            maxSize="45%"
          >
            <section className="pane console" hidden={!consoleOpen}>
              <header className="panel-title console-tabs">
                <button
                  className={bottomTab === 'diagnostics' ? 'selected' : ''}
                  onClick={() => setBottomTab('diagnostics')}
                >
                  <Terminal size={13} />
                  Diagnósticos
                </button>
                <button
                  className={bottomTab === 'tasks' ? 'selected' : ''}
                  onClick={() => setBottomTab('tasks')}
                >
                  Tareas <span>{snapshot.tasks.length}</span>
                </button>
                <div className="spacer" />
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
                      {experimentRunning
                        ? 'Barrido en ejecución; consulta Tasa–distorsión'
                        : taskRunning
                          ? 'Tarea en ejecución; consulta el panel Tareas'
                          : message}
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
        <span role="status">
          <span className={`status-light ${busy || taskRunning ? 'warn' : 'ok'}`} />
          {experimentRunning ? 'Barrido en curso' : taskRunning ? 'Procesando' : message}
        </span>
        <div className="spacer" />
        <button
          className={snapshot.tasks.some((task) => task.state === 'failed') ? 'error-text' : undefined}
          aria-pressed={consoleOpen && bottomTab === 'tasks'}
          onClick={() => {
            setConsoleOpen(!consoleOpen || bottomTab !== 'tasks');
            setBottomTab('tasks');
          }}
        >
          Tareas{snapshot.tasks.length > 0 ? ` (${snapshot.tasks.length})` : ''}
        </button>
        <button
          aria-pressed={consoleOpen && bottomTab === 'diagnostics'}
          onClick={() => {
            setConsoleOpen(!consoleOpen || bottomTab !== 'diagnostics');
            setBottomTab('diagnostics');
          }}
        >
          <Terminal size={13} /> Diagnósticos
        </button>
      </footer>
    </div>
  );
}
