import { writeFile, mkdir } from 'node:fs/promises';
import path from 'node:path';
/** Generated analytically, no third-party media. Stereo PCM16 at 48 kHz. */
export async function createWave(directory: string, seconds = 3) {
  await mkdir(directory, { recursive: true });
  const rate = 48000,
    frames = Math.round(rate * seconds),
    dataBytes = frames * 4;
  const buffer = Buffer.alloc(44 + dataBytes);
  buffer.write('RIFF', 0);
  buffer.writeUInt32LE(36 + dataBytes, 4);
  buffer.write('WAVEfmt ', 8);
  buffer.writeUInt32LE(16, 16);
  buffer.writeUInt16LE(1, 20);
  buffer.writeUInt16LE(2, 22);
  buffer.writeUInt32LE(rate, 24);
  buffer.writeUInt32LE(rate * 4, 28);
  buffer.writeUInt16LE(4, 32);
  buffer.writeUInt16LE(16, 34);
  buffer.write('data', 36);
  buffer.writeUInt32LE(dataBytes, 40);
  for (let i = 0; i < frames; i++) {
    const t = i / rate,
      envelope = Math.min(1, t * 8, (seconds - t) * 8) * (0.4 + 0.25 * Math.sin(t * 7) ** 2);
    for (let channel = 0; channel < 2; channel++) {
      const signal =
        (Math.sin(2 * Math.PI * (channel ? 660 : 440) * t) + 0.25 * Math.sin(2 * Math.PI * 1320 * t)) *
        envelope *
        0.7;
      buffer.writeInt16LE(Math.round(signal * 32767), 44 + i * 4 + channel * 2);
    }
  }
  const target = path.join(directory, 'Señal estéreo — 440 Hz.wav');
  await writeFile(target, buffer);
  return target;
}
