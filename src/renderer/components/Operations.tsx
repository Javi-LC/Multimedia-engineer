import { useEffect, useMemo, useState } from 'react';
import { Play, SlidersHorizontal } from 'lucide-react';
import type { Asset, OperationRequest, OperationSchema, OptionSchema } from '../../shared/contracts';
function DynamicControl({
  option,
  value,
  change,
}: {
  option: OptionSchema;
  value: string | number | boolean;
  change: (value: string | number | boolean) => void;
}) {
  const id = `option-${option.id}`;
  return (
    <div className="option" title={option.description}>
      <label htmlFor={id}>
        {option.label}
        <small>{option.unit}</small>
      </label>
      {option.type === 'boolean' ? (
        <input
          id={id}
          type="checkbox"
          checked={Boolean(value)}
          onChange={(event) => change(event.target.checked)}
          disabled={option.state !== 'available'}
        />
      ) : option.type === 'enum' ? (
        <select
          id={id}
          value={String(value)}
          onChange={(event) => change(event.target.value)}
          disabled={option.state !== 'available'}
        >
          {option.choices?.map((choice) => (
            <option key={choice.value} value={choice.value}>
              {choice.label}
            </option>
          ))}
        </select>
      ) : option.type === 'integer' || option.type === 'number' ? (
        <input
          id={id}
          type="number"
          min={option.min}
          max={option.max}
          step={option.type === 'integer' ? 1 : 'any'}
          value={String(value)}
          onChange={(event) => change(event.target.value === '' ? '' : Number(event.target.value))}
          disabled={option.state !== 'available'}
        />
      ) : (
        <span className="muted">Control no disponible para {option.type}</span>
      )}
      <p>{option.description}</p>
    </div>
  );
}
export function Operations({
  asset,
  operations,
  running,
  execute,
}: {
  asset?: Asset;
  operations: OperationSchema[];
  running: boolean;
  execute: (request: OperationRequest) => void;
}) {
  const available = useMemo(
    () => operations.filter((item) => item.kind === asset?.kind),
    [operations, asset?.kind],
  );
  const [selected, setSelected] = useState('');
  const [values, setValues] = useState<OperationRequest['values']>({});
  const [command, setCommand] = useState('');
  const [error, setError] = useState('');
  const operation = available.find((item) => item.id === selected) ?? available[0];
  useEffect(() => {
    setSelected('');
    setValues({});
  }, [asset?.id]);
  useEffect(() => {
    let active = true;
    setCommand('');
    setError('');
    if (asset && operation)
      void window.engineer
        .preview({ assetId: asset.id, operationId: operation.id, values })
        .then((value) => {
          if (active) setCommand(value);
        })
        .catch((cause) => {
          if (active)
            setError(String(cause).replace(/^Error: Error invoking remote method '[^']+': Error: /, ''));
        });
    return () => {
      active = false;
    };
  }, [asset?.id, operation?.id, values]);
  return (
    <section className="pane operations">
      <header className="panel-title">
        <span>
          <SlidersHorizontal size={13} />
          PROCESAMIENTO
        </span>
        <span className="index">SCHEMA / 01</span>
      </header>
      <div className="scroll operation-body">
        {!asset ? (
          <p className="hint">Selecciona un archivo inspeccionado para ver las operaciones compatibles.</p>
        ) : !operation ? (
          <p className="hint">
            No hay adaptadores compatibles con este archivo y los motores detectados. Consulta el registro de
            capacidades.
          </p>
        ) : (
          <>
            <label className="field-label" htmlFor="operation">
              OPERACIÓN / ADAPTADOR
            </label>
            <select
              id="operation"
              aria-label="Operación"
              className="operation-select"
              value={operation.id}
              onChange={(event) => {
                setSelected(event.target.value);
                setValues({});
              }}
            >
              {available.map((item) => (
                <option key={item.id} value={item.id}>
                  {item.label}
                </option>
              ))}
            </select>
            <p className="operation-description">{operation.description}</p>
            <div className="operation-identity">
              <span>
                ENCODER <b>{operation.encoder}</b>
              </span>
              <span>
                CONTENEDOR <b>{operation.muxer}</b>
              </span>
            </div>
            {operation.options.map((option) => (
              <DynamicControl
                key={option.id}
                option={option}
                value={values[option.id] ?? option.default}
                change={(value) => setValues((old) => ({ ...old, [option.id]: value }))}
              />
            ))}
            <details className="command-preview" open>
              <summary>ARGUMENTOS REALES / VISTA PREVIA</summary>
              <code>{command || error || 'Validando…'}</code>
            </details>
            <p className="provenance">
              Esquema curado y validado por el adaptador. La disponibilidad se contrasta con el catálogo de
              esta instalación. Pasa el cursor por cada control para ver su ayuda.
            </p>
          </>
        )}
      </div>
      <footer className="panel-footer">
        <span className="muted">Original protegido</span>
        <button
          className="primary"
          disabled={!asset || !operation || running || !command || Boolean(error)}
          onClick={() =>
            asset && operation && execute({ assetId: asset.id, operationId: operation.id, values })
          }
        >
          <Play size={12} />
          Procesar…
        </button>
      </footer>
    </section>
  );
}
