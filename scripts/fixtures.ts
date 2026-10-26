import { mkdir } from 'node:fs/promises';
import path from 'node:path';
import { createWave } from '../tests/helpers/media';
import { discoverTools, localToolDirectories } from '../src/main/capabilities/registry';
import { runProcess } from '../src/main/execution/process';
const directory = path.resolve('fixtures/generated');
await mkdir(directory, { recursive: true });
console.log(await createWave(directory, 8));
const registry = await discoverTools(await localToolDirectories(process.cwd()));
const ffmpeg = registry.tools.find((tool) => tool.id === 'ffmpeg')?.path;
if (!ffmpeg) {
  console.log('FFmpeg no disponible: solo se generó el WAV.');
  process.exitCode = 1;
} else {
  for (const [name, args] of [
    [
      'Patrón de color.png',
      ['-f', 'lavfi', '-i', 'testsrc2=size=960x540:rate=1', '-frames:v', '1', '-update', '1'],
    ],
    [
      'Secuencia de prueba.mp4',
      [
        '-f',
        'lavfi',
        '-i',
        'testsrc2=size=640x360:rate=24',
        '-t',
        '3',
        '-c:v',
        registry.encoders.some((item) => item.id === 'libx264') ? 'libx264' : 'mpeg4',
        '-pix_fmt',
        'yuv420p',
      ],
    ],
  ] as const) {
    const target = path.join(directory, name);
    await runProcess(ffmpeg, ['-hide_banner', '-loglevel', 'error', '-y', ...args, target]);
    console.log(target);
  }
}
