import { spawn } from 'node:child_process';

export interface RunOptions {
  timeoutMs?: number;
  maxBytes?: number;
  signal?: AbortSignal;
  onLine?: (line: string) => void;
}
export function runProcess(
  executable: string,
  args: string[],
  options: RunOptions = {},
): Promise<{ stdout: string; stderr: string }> {
  return new Promise((resolve, reject) => {
    if (options.signal?.aborted) return reject(new Error('Operación cancelada'));
    const child = spawn(executable, args, {
      shell: false,
      windowsHide: true,
      stdio: ['ignore', 'pipe', 'pipe'],
    });
    let stdout = '',
      stderr = '',
      pending = '',
      bytes = 0,
      failure: Error | undefined;
    const stop = (error: Error) => {
      failure ??= error;
      child.kill();
    };
    const abort = () => stop(new Error('Operación cancelada'));
    options.signal?.addEventListener('abort', abort, { once: true });
    const timeout = setTimeout(
      () => stop(new Error('Tiempo máximo de ejecución agotado')),
      options.timeoutMs ?? 20000,
    );
    const cleanup = () => {
      clearTimeout(timeout);
      options.signal?.removeEventListener('abort', abort);
    };
    child.stdout.setEncoding('utf8');
    child.stderr.setEncoding('utf8');
    child.stdout.on('data', (data: string) => {
      bytes += Buffer.byteLength(data);
      if (bytes > (options.maxBytes ?? 16 * 1024 * 1024))
        return stop(new Error('Salida del motor demasiado grande'));
      stdout += data;
      pending += data;
      const lines = pending.split(/\r?\n/);
      pending = lines.pop() ?? '';
      for (const line of lines) options.onLine?.(line);
    });
    child.stderr.on('data', (data: string) => {
      stderr = (stderr + data).slice(-64000);
    });
    child.once('error', (error) => {
      cleanup();
      reject(error);
    });
    child.once('close', (code) => {
      cleanup();
      if (failure) reject(failure);
      else if (code !== 0) reject(new Error(stderr.trim() || `El motor terminó con código ${code}`));
      else resolve({ stdout, stderr });
    });
  });
}
