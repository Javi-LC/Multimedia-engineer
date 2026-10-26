import { useState } from 'react';
import { Square } from 'lucide-react';
import type { Task } from '../../shared/contracts';
import { formatBytes } from './Inspector';
export function Tasks({ tasks, cancel }: { tasks: Task[]; cancel: (id: string) => void }) {
  const [expanded, setExpanded] = useState<string>();
  return (
    <div className="scroll tasks">
      {!tasks.length ? (
        <p className="hint">No hay ejecuciones en esta sesión. Selecciona un archivo y abre Procesamiento.</p>
      ) : (
        <table>
          <thead>
            <tr>
              <th>TAREA / DESTINO</th>
              <th>ESTADO</th>
              <th>PROGRESO</th>
              <th>TIEMPO</th>
              <th>SALIDA</th>
              <th />
            </tr>
          </thead>
          <tbody>
            {[...tasks].reverse().map((task) => (
              <TaskRow
                key={task.id}
                task={task}
                expanded={expanded === task.id}
                expand={() => setExpanded(expanded === task.id ? undefined : task.id)}
                cancel={() => cancel(task.id)}
              />
            ))}
          </tbody>
        </table>
      )}
    </div>
  );
}
function TaskRow({
  task,
  expanded,
  expand,
  cancel,
}: {
  task: Task;
  expanded: boolean;
  expand: () => void;
  cancel: () => void;
}) {
  const state = { running: 'EN CURSO', completed: 'COMPLETADA', failed: 'ERROR', cancelled: 'CANCELADA' }[
    task.state
  ];
  return (
    <>
      <tr>
        <td>
          <button onClick={expand} title="Ver argumentos y registro">
            {task.name}
          </button>
          <small>{task.output}</small>
        </td>
        <td
          className={task.state === 'completed' ? 'cyan' : task.state === 'failed' ? 'error-text' : 'muted'}
        >
          {state}
        </td>
        <td>
          {task.state === 'running' && task.progress !== undefined ? (
            <progress max="100" value={task.progress} />
          ) : task.state === 'running' ? (
            'Procesando…'
          ) : task.progress === 100 ? (
            '100%'
          ) : (
            '—'
          )}
        </td>
        <td>{task.elapsedMs !== undefined ? `${(task.elapsedMs / 1000).toFixed(2)} s` : '—'}</td>
        <td>{task.outputBytes ? formatBytes(task.outputBytes) : '—'}</td>
        <td>
          {task.state === 'running' && (
            <button onClick={cancel}>
              <Square size={11} />
              Cancelar
            </button>
          )}
        </td>
      </tr>
      {expanded && (
        <tr>
          <td colSpan={6}>
            <pre className="task-log">{task.log || 'Preparando ejecución…'}</pre>
          </td>
        </tr>
      )}
    </>
  );
}
