import { randomUUID } from 'node:crypto';
import { access, link, mkdir, mkdtemp, rm, stat, writeFile } from 'node:fs/promises';
import path from 'node:path';
import type { Asset, OperationRequest, OperationSchema, Task } from '../../shared/contracts';
import { buildArguments, displayCommand } from '../operations/schemas';
import { runProcess } from './process';
export class TaskRunner {
  readonly tasks: Task[] = [];
  private current?: { id: string; controller: AbortController };
  private settling?: Promise<void>;
  constructor(
    private readonly changed: () => void,
    private readonly historyDirectory: string,
    private readonly completed: (output: string) => Promise<void>,
  ) {}
  get busy() {
    return Boolean(this.current);
  }
  start(
    executable: string,
    version: string,
    asset: Asset,
    schema: OperationSchema,
    values: OperationRequest['values'],
    output: string,
  ): Task {
    if (this.busy) throw new Error('Ya hay una tarea en ejecución. Espera o cancélala.');
    if (path.resolve(output).toLowerCase() === path.resolve(asset.path).toLowerCase())
      throw new Error('El destino no puede ser el archivo original');
    if (path.extname(output).toLowerCase() !== `.${schema.extension}`)
      throw new Error(`El destino debe tener extensión .${schema.extension}`);
    const controller = new AbortController();
    const task: Task = {
      id: randomUUID(),
      name: `${asset.name} → ${schema.extension.toUpperCase()}`,
      state: 'running',
      startedAt: new Date().toISOString(),
      command: '',
      log: '',
      output,
    };
    this.current = { id: task.id, controller };
    this.tasks.push(task);
    if (this.tasks.length > 100) this.tasks.shift();
    this.changed();
    this.settling = this.execute(executable, version, asset, schema, values, output, task, controller);
    return task;
  }
  cancel(id: string) {
    if (this.current?.id === id) this.current.controller.abort();
  }
  async shutdown() {
    this.current?.controller.abort();
    await this.settling;
  }
  async wait() {
    await this.settling;
  }
  private async execute(
    executable: string,
    version: string,
    asset: Asset,
    schema: OperationSchema,
    values: OperationRequest['values'],
    output: string,
    task: Task,
    controller: AbortController,
  ) {
    let temporary: string | undefined;
    const started = performance.now();
    try {
      const input = await stat(asset.path);
      if (input.size !== asset.bytes || input.mtime.toISOString() !== asset.modified)
        throw new Error('El archivo original ha cambiado. Vuelve a inspeccionarlo antes de procesar.');
      try {
        await access(output);
        throw new Error('El destino ya existe. Elige otro nombre: no se sobrescriben archivos.');
      } catch (error) {
        if ((error as NodeJS.ErrnoException).code !== 'ENOENT') throw error;
      }
      temporary = await mkdtemp(path.join(path.dirname(output), '.multimedia-engineer-'));
      const staged = path.join(temporary, `output.${schema.extension}`);
      const args = buildArguments(asset, schema, values, staged);
      task.command = displayCommand(executable, args);
      task.log = `${version}\nEntrada: ${asset.path}\nDestino: ${output}\n${task.command}\n`;
      this.changed();
      const result = await runProcess(executable, args, {
        timeoutMs: 24 * 60 * 60 * 1000,
        signal: controller.signal,
        maxBytes: 64 * 1024 * 1024,
        onLine: (line) => {
          const match = /^out_time_us=(\d+)$/.exec(line);
          if (match && asset.duration) {
            task.progress = Math.min(99.9, (Number(match[1]) / 1e6 / asset.duration) * 100);
            this.changed();
          }
        },
      });
      if (controller.signal.aborted) throw new Error('Operación cancelada');
      const info = await stat(staged);
      if (!info.size) throw new Error('El motor produjo un archivo vacío');
      // Same-directory hard link publishes atomically and refuses any existing destination.
      await link(staged, output);
      task.outputBytes = info.size;
      task.progress = 100;
      task.state = 'completed';
      task.log += result.stderr;
      try {
        await this.completed(output);
      } catch (error) {
        task.log += `\nSalida creada, pero no se pudo importar: ${String(error)}`;
      }
    } catch (error) {
      task.state = controller.signal.aborted ? 'cancelled' : 'failed';
      task.error = error instanceof Error ? error.message : String(error);
      task.log += `\n${task.error}`;
    } finally {
      if (temporary)
        await rm(temporary, { recursive: true, force: true }).catch((error) => {
          task.log += `\nNo se pudo limpiar el temporal ${temporary}: ${String(error)}`;
        });
      task.elapsedMs = Math.round(performance.now() - started);
      try {
        await mkdir(this.historyDirectory, { recursive: true });
        await writeFile(
          path.join(this.historyDirectory, `${task.id}.json`),
          JSON.stringify(
            {
              version: 1,
              tool: { executable, version },
              input: asset,
              operation: { id: schema.id, values },
              task,
            },
            null,
            2,
          ),
        );
      } catch (error) {
        task.log += `\nNo se pudo guardar el registro: ${String(error)}`;
      }
      this.current = undefined;
      this.changed();
    }
  }
}
