import type { Asset, WaveformBucket, WaveformData } from '../../shared/contracts';
import { runProcess } from '../execution/process';

const TARGET_BUCKETS = 1600;

/** Parses astats frames incrementally. Compaction retains extrema and exact sample counts. */
export class WaveformParser {
  private buckets: WaveformBucket[] = [];
  private values = new Map<string, number>();
  constructor(private readonly channels: number) {}

  line(line: string) {
    if (line.startsWith('frame:')) {
      this.flush();
      return;
    }
    const match = /^lavfi\.astats\.(\d+\.(?:Min_level|Max_level)|Overall\.Number_of_samples)=(.+)$/.exec(
      line,
    );
    if (match) this.values.set(match[1], Number(match[2]));
  }

  private flush() {
    if (!this.values.size) return;
    const samples = this.values.get('Overall.Number_of_samples');
    const peaks: [number, number][] = [];
    for (let channel = 1; channel <= this.channels; channel++) {
      const low = this.values.get(`${channel}.Min_level`);
      const high = this.values.get(`${channel}.Max_level`);
      if (
        low === undefined ||
        high === undefined ||
        !Number.isFinite(low) ||
        !Number.isFinite(high) ||
        low > high
      )
        throw new Error('FFmpeg devolvió picos de amplitud no válidos');
      peaks.push([low, high]);
    }
    if (!samples || !Number.isSafeInteger(samples) || samples < 0)
      throw new Error('FFmpeg no informó del número de muestras del bloque');
    this.buckets.push({ samples, peaks });
    this.values.clear();
    if (this.buckets.length >= TARGET_BUCKETS * 2) {
      const compacted: WaveformBucket[] = [];
      for (let i = 0; i < this.buckets.length; i += 2) {
        const left = this.buckets[i],
          right = this.buckets[i + 1];
        compacted.push({
          samples: left.samples + right.samples,
          peaks: left.peaks.map(([low, high], channel) => [
            Math.min(low, right.peaks[channel][0]),
            Math.max(high, right.peaks[channel][1]),
          ]),
        });
      }
      this.buckets = compacted;
    }
  }

  finish() {
    this.flush();
    if (!this.buckets.length) throw new Error('El flujo de audio no contiene muestras decodificables');
    return this.buckets;
  }
}

export async function analyzeWaveform(
  asset: Asset,
  executable: string,
  signal?: AbortSignal,
): Promise<WaveformData> {
  const stream = asset.probe?.streams.find((item) => item.codec_type === 'audio');
  const sampleRate = Number(stream?.sample_rate),
    sourceChannels = Number(stream?.channels);
  if (
    !stream ||
    !Number.isSafeInteger(sampleRate) ||
    sampleRate <= 0 ||
    sampleRate > 768000 ||
    !Number.isSafeInteger(sourceChannels) ||
    sourceChannels < 1 ||
    sourceChannels > 64
  )
    throw new Error(
      'No hay un flujo de audio con frecuencia y canales válidos. Vuelve a inspeccionar el archivo.',
    );
  const channels = Math.min(sourceChannels, 2);
  const estimatedDuration = Number(stream.duration ?? asset.duration);
  const framesPerBucket = Math.min(
    1048576,
    Math.max(
      1,
      Math.ceil(
        sampleRate *
          (Number.isFinite(estimatedDuration) && estimatedDuration > 0
            ? estimatedDuration / TARGET_BUCKETS
            : 1),
      ),
    ),
  );
  // Keep the original sample rate. Select first channels explicitly; never downmix a surround signal.
  const filters = [
    ...(sourceChannels > 2 ? ['pan=stereo|c0=c0|c1=c1'] : []),
    'aformat=sample_fmts=flt',
    `asetnsamples=n=${framesPerBucket}:p=0`,
    'astats=metadata=1:reset=1:measure_perchannel=Min_level+Max_level:measure_overall=Number_of_samples',
    "ametadata=mode=print:file='pipe\\:1'",
  ];
  const parser = new WaveformParser(channels);
  await runProcess(
    executable,
    [
      '-hide_banner',
      '-v',
      'error',
      '-nostdin',
      '-protocol_whitelist',
      'file,pipe',
      '-i',
      asset.path,
      '-map',
      '0:a:0',
      '-vn',
      '-sn',
      '-dn',
      '-af',
      filters.join(','),
      '-f',
      'null',
      '-',
    ],
    {
      signal,
      timeoutMs: 10 * 60 * 1000,
      maxBytes: 16 * 1024 * 1024,
      onLine: (line) => parser.line(line),
      collectStdout: false,
    },
  );
  const buckets = parser.finish();
  const sampleCount = buckets.reduce((sum, bucket) => sum + bucket.samples, 0);
  return {
    engine: 'ffmpeg',
    sampleRate,
    sourceChannels,
    channels,
    sampleCount,
    duration: sampleCount / sampleRate,
    buckets,
  };
}
