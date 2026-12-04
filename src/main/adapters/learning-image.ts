import { nativeImage } from 'electron';
import { createHash, randomUUID } from 'node:crypto';
import { link, mkdir, open, readFile, rm, stat } from 'node:fs/promises';
import path from 'node:path';
import { generateJpegExample, jpegExampleNames, type JpegExample } from '../../shared/jpeg-blocks';

export async function prepareLearningImage(profile: string, example: JpegExample): Promise<string> {
  const { width, height, pixels } = generateJpegExample(example);
  const bitmap = Buffer.alloc(width * height * 4, 255);
  for (let i = 0; i < pixels.length; i++) bitmap.fill(pixels[i], i * 4, i * 4 + 3);
  const png = nativeImage.createFromBitmap(bitmap, { width, height }).toPNG();
  if (!png.length) throw new Error('No se pudo generar la referencia PNG de la práctica.');

  const hash = createHash('sha256').update(png).digest('hex');
  const directory = path.join(profile, 'learning-media', hash);
  const target = path.join(directory, `JPEG didáctico — ${jpegExampleNames[example]}.png`);
  const temporary = path.join(directory, `.${randomUUID()}.tmp`);
  await mkdir(directory, { recursive: true });
  const file = await open(temporary, 'wx');
  try {
    try {
      await file.writeFile(png);
    } finally {
      await file.close();
    }
    await link(temporary, target).catch(async (cause: NodeJS.ErrnoException) => {
      if (cause.code !== 'EEXIST') throw cause;
      if ((await stat(target)).size !== png.length || !(await readFile(target)).equals(png))
        throw new Error('La referencia de la práctica en disco ha cambiado.');
    });
  } finally {
    await rm(temporary, { force: true });
  }
  return target;
}
