import { describe, expect, it } from 'vitest';
import { runProcess } from '../../src/main/execution/process';
describe('process boundary', () => {
  it('streams lines without retaining stdout and delivers an unterminated last line', async () => {
    const lines: string[] = [];
    const result = await runProcess(process.execPath, ['-e', 'process.stdout.write("one\\ntwo")'], {
      collectStdout: false,
      onLine: (line) => lines.push(line),
    });
    expect(result.stdout).toBe('');
    expect(lines).toEqual(['one', 'two']);
  });
  it('converts streaming parser errors into process failures', async () => {
    await expect(
      runProcess(process.execPath, ['-e', 'console.log("bad");setInterval(()=>{},1000)'], {
        onLine: () => {
          throw new Error('Invalid analysis');
        },
      }),
    ).rejects.toThrow('Invalid analysis');
  });
  it('passes spaces, Unicode and shell metacharacters literally', async () => {
    const value = 'C:\\una carpeta\\señal & $(no ejecutar).wav';
    const result = await runProcess(process.execPath, ['-e', 'process.stdout.write(process.argv[1])', value]);
    expect(result.stdout).toBe(value);
  });
  it('reports nonzero exits and stderr', async () => {
    await expect(
      runProcess(process.execPath, ['-e', 'console.error("bad media");process.exit(3)']),
    ).rejects.toThrow('bad media');
  });
  it('terminates stalled tools', async () => {
    await expect(
      runProcess(process.execPath, ['-e', 'setInterval(()=>{},1000)'], { timeoutMs: 80 }),
    ).rejects.toThrow('Tiempo máximo');
  });
  it('bounds stdout', async () => {
    await expect(
      runProcess(process.execPath, ['-e', 'console.log("x".repeat(5000))'], { maxBytes: 100 }),
    ).rejects.toThrow('demasiado grande');
  });
  it('cancels a live child', async () => {
    const controller = new AbortController();
    const pending = runProcess(process.execPath, ['-e', 'setInterval(()=>{},1000)'], {
      signal: controller.signal,
    });
    controller.abort();
    await expect(pending).rejects.toThrow('cancelada');
  });
});
