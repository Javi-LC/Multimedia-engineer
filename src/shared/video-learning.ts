export const VIDEO_WIDTH = 192;
export const VIDEO_HEIGHT = 112;
export const VIDEO_BLOCK = 16;
export const VIDEO_COLUMNS = VIDEO_WIDTH / VIDEO_BLOCK;
export const VIDEO_ROWS = VIDEO_HEIGHT / VIDEO_BLOCK;
export const VIDEO_SEARCH = 9;
export const VIDEO_FRAME_COUNT = 17;
export const VIDEO_FIRST_DEMO_FRAME = 7;
export const VIDEO_CUT_FRAME = 12;
export const VIDEO_DEMO_FPS = 4;

type Rgb = readonly [number, number, number];
export type MotionVector = { dx: number; dy: number };
const clamp = (value: number) => Math.max(0, Math.min(1, value));
const blend = (a: Rgb, b: Rgb, amount: number): Rgb => [
  a[0] + (b[0] - a[0]) * amount,
  a[1] + (b[1] - a[1]) * amount,
  a[2] + (b[2] - a[2]) * amount,
];

export interface Prediction {
  rgb: Uint8Array;
  difference: Uint8Array;
  mae: number;
  changedPixels: number;
}

export function createVideoFrame(index: number, withCut: boolean): Uint8Array {
  if (!Number.isInteger(index) || index < 0 || index >= VIDEO_FRAME_COUNT)
    throw new Error('Fotograma fuera de la secuencia didáctica.');
  const secondScene = withCut && index >= VIDEO_CUT_FRAME;
  const objectX = secondScene ? 139 - (index - VIDEO_CUT_FRAME) * 8 : 32 + index * 8;
  const objectY = secondScene ? 62 : 56;
  const radius = 19;
  const ballDark: Rgb = secondScene ? [15, 76, 80] : [122, 49, 19];
  const ballLight: Rgb = secondScene ? [102, 226, 211] : [252, 185, 66];
  const shine: Rgb = secondScene ? [223, 255, 232] : [255, 241, 177];
  const rgb = new Uint8Array(VIDEO_WIDTH * VIDEO_HEIGHT * 3);
  for (let y = 0; y < VIDEO_HEIGHT; y++) {
    for (let x = 0; x < VIDEO_WIDTH; x++) {
      let color: Rgb;
      if (secondScene) {
        color = blend([89, 43, 67], [229, 139, 105], y / 90);
        const sun = clamp(12.5 - Math.hypot(x - 43, y - 39.5));
        color = blend(color, [253, 205, 143], sun);
        const ridge = 73 - 16 * Math.exp(-(((x - 40) / 53) ** 2));
        color = blend(color, [134, 67, 80], clamp(y - ridge));
        const foreground = 84 - 9 * Math.exp(-(((x - 146) / 56) ** 2));
        color = blend(color, blend([108, 61, 76], [72, 43, 63], (y - 75) / 40), clamp(y - foreground));
      } else {
        const light = Math.exp(-(((x - 89) / 88) ** 2) - ((y - 32) / 69) ** 2);
        color = blend([15, 32, 40], [63, 102, 105], light);
        if (y >= 72) color = blend([34, 59, 66], [69, 98, 97], (y - 72) / 42);
        if (y === 94) color = blend(color, [161, 179, 148], 0.38);
      }
      const shadow =
        0.46 * Math.exp(-(((x - objectX - 4) / 22) ** 2) - ((y - objectY - radius + 1) / 4.5) ** 2);
      color = blend(color, [7, 12, 15], shadow);
      const u = (x - objectX) / radius;
      const v = (y - objectY) / radius;
      const distance = Math.hypot(u, v);
      const coverage = clamp((1 - distance) * radius + 0.5);
      if (coverage) {
        const facing = Math.sqrt(Math.max(0, 1 - distance ** 2));
        const diffuse = clamp(-0.44 * u - 0.55 * v + 0.66 * facing);
        const highlight = Math.exp(-(((u + 0.32) / 0.22) ** 2) - ((v + 0.37) / 0.16) ** 2);
        color = blend(color, blend(blend(ballDark, ballLight, diffuse), shine, highlight * 0.73), coverage);
      }
      rgb.set(color.map(Math.round), (y * VIDEO_WIDTH + x) * 3);
    }
  }
  return rgb;
}

function predictWithMotion(reference: Uint8Array, current: Uint8Array) {
  const vectors: MotionVector[] = [];
  const rgb = new Uint8Array(current.length);
  const stride = VIDEO_WIDTH * 3;
  for (let y = 0; y < VIDEO_HEIGHT; y += VIDEO_BLOCK) {
    for (let x = 0; x < VIDEO_WIDTH; x += VIDEO_BLOCK) {
      let bestError = Infinity;
      let bestDistance = Infinity;
      let vector = { dx: 0, dy: 0 };
      for (let dy = -VIDEO_SEARCH; dy <= VIDEO_SEARCH; dy++) {
        const sourceY = y + dy;
        if (sourceY < 0 || sourceY + VIDEO_BLOCK > VIDEO_HEIGHT) continue;
        for (let dx = -VIDEO_SEARCH; dx <= VIDEO_SEARCH; dx++) {
          const sourceX = x + dx;
          if (sourceX < 0 || sourceX + VIDEO_BLOCK > VIDEO_WIDTH) continue;
          let error = 0;
          for (let row = 0; row < VIDEO_BLOCK && error <= bestError; row++) {
            const source = (sourceY + row) * stride + sourceX * 3;
            const target = (y + row) * stride + x * 3;
            for (let sample = 0; sample < VIDEO_BLOCK * 3; sample++)
              error += Math.abs(current[target + sample] - reference[source + sample]);
          }
          const distance = dx * dx + dy * dy;
          if (error < bestError || (error === bestError && distance < bestDistance)) {
            bestError = error;
            bestDistance = distance;
            vector = { dx, dy };
          }
        }
      }
      vectors.push(vector);
      for (let row = 0; row < VIDEO_BLOCK; row++) {
        const source = (y + vector.dy + row) * stride + (x + vector.dx) * 3;
        const target = (y + row) * stride + x * 3;
        rgb.set(reference.subarray(source, source + VIDEO_BLOCK * 3), target);
      }
    }
  }
  return { rgb, vectors };
}

function measurePrediction(current: Uint8Array, rgb: Uint8Array): Prediction {
  const difference = new Uint8Array(current.length);
  let absolute = 0;
  let changedPixels = 0;
  for (let offset = 0; offset < current.length; offset += 3) {
    let pixelError = 0;
    for (let channel = 0; channel < 3; channel++) {
      const position = offset + channel;
      const value = Math.abs(current[position] - rgb[position]);
      difference[position] = value;
      pixelError += value;
    }
    if (pixelError) changedPixels++;
    absolute += pixelError;
  }
  return { rgb, difference, mae: absolute / current.length, changedPixels };
}

export function createVideoLesson(index: number, withCut: boolean) {
  const previous = createVideoFrame(index - 1, withCut);
  const current = createVideoFrame(index, withCut);
  const { rgb, vectors } = predictWithMotion(previous, current);
  return {
    previous,
    current,
    vectors,
    copy: measurePrediction(current, previous),
    motion: measurePrediction(current, rgb),
    atCut: withCut && index === VIDEO_CUT_FRAME,
  };
}
