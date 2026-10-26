import { mkdir, readFile, writeFile, rename } from 'node:fs/promises';
import path from 'node:path';
import { z } from 'zod';
const stateSchema = z.object({
  version: z.literal(1),
  paths: z.array(z.string()).max(500),
  toolsDirectory: z.string().optional(),
});
export type SavedState = z.infer<typeof stateSchema>;
export async function readState(directory: string): Promise<SavedState> {
  try {
    return stateSchema.parse(JSON.parse(await readFile(path.join(directory, 'workspace.json'), 'utf8')));
  } catch {
    return { version: 1, paths: [] };
  }
}
export async function saveState(directory: string, state: SavedState): Promise<void> {
  await mkdir(directory, { recursive: true });
  const temporary = path.join(directory, 'workspace.json.tmp');
  await writeFile(temporary, JSON.stringify(stateSchema.parse(state), null, 2));
  await rename(temporary, path.join(directory, 'workspace.json'));
}
