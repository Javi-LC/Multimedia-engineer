export interface SignalModel {
  sampleRate: number;
  samples: Float32Array;
  frequency: number;
}

export interface QuantizedAudioModel {
  sampleRate: number;
  frequency: number;
  bits: number;
  input: Float32Array;
  output: Float32Array;
  error: Float32Array;
  mse: number;
  snrDb: number;
  maxError: number;
  levels: number;
  lostPair?: {
    firstIndex: number;
    secondIndex: number;
    firstInput: number;
    secondInput: number;
    reconstructed: number;
  };
}

export const AUDIO_REFERENCE_RATE = 48_000;
export const AUDIO_ALIAS_TONE = 3_000;
export const AUDIO_ALIAS_RATE = 4_000;
export const AUDIO_QUANTIZATION_TONE = 440;
export const AUDIO_QUANTIZATION_DURATION = 0.8;

export function createTone(frequency: number, sampleRate: number, duration: number): SignalModel {
  if (!Number.isFinite(frequency) || frequency <= 0 || frequency >= sampleRate / 2)
    throw new Error('La frecuencia debe estar entre cero y la mitad de la frecuencia de muestreo.');
  if (!Number.isSafeInteger(sampleRate) || sampleRate < 1 || !Number.isFinite(duration) || duration <= 0)
    throw new Error('Frecuencia de muestreo o duración no válidas.');
  const samples = new Float32Array(Math.round(sampleRate * duration));
  for (let index = 0; index < samples.length; index++)
    samples[index] = Math.sin((2 * Math.PI * frequency * index) / sampleRate);
  return { sampleRate, samples, frequency };
}

/** Decimation without a low-pass filter, matching the aliasing demonstration. */
export function sampleWithoutFilter(source: SignalModel, targetRate: number): SignalModel {
  if (!Number.isSafeInteger(targetRate) || targetRate < 1 || targetRate > source.sampleRate)
    throw new Error('La frecuencia objetivo debe ser un entero válido menor que la frecuencia original.');
  const step = source.sampleRate / targetRate;
  if (!Number.isInteger(step))
    throw new Error('La demostración requiere una relación entera entre frecuencias de muestreo.');
  const count = Math.ceil(source.samples.length / step);
  const samples = new Float32Array(count);
  for (let index = 0; index < count; index++) samples[index] = source.samples[index * step] ?? 0;
  return { sampleRate: targetRate, samples, frequency: source.frequency };
}

export function aliasFrequency(frequency: number, sampleRate: number) {
  const folded = (((frequency + sampleRate / 2) % sampleRate) + sampleRate) % sampleRate;
  return Math.abs(folded - sampleRate / 2);
}

export function resampleForPlayback(samples: Float32Array, sourceRate: number, outputRate: number) {
  const output = new Float32Array(Math.ceil((samples.length * outputRate) / sourceRate));
  for (let index = 0; index < output.length; index++) {
    const position = (index * sourceRate) / outputRate;
    const lower = Math.min(Math.floor(position), samples.length - 1);
    const upper = Math.min(lower + 1, samples.length - 1);
    const fraction = position - lower;
    output[index] = samples[lower] * (1 - fraction) + samples[upper] * fraction;
  }
  return output;
}

export function measureAudioSpectrum(samples: Float32Array, sampleRate: number) {
  let size = 1;
  while (size * 2 <= Math.min(samples.length, 2048)) size *= 2;
  const amplitudes = new Float64Array(Math.floor(size / 2));
  const windowed = Float64Array.from(
    { length: size },
    (_, index) => samples[index] * (0.5 - 0.5 * Math.cos((2 * Math.PI * index) / (size - 1))),
  );
  let strongestBin = 0;
  for (let bin = 1; bin < amplitudes.length; bin++) {
    let real = 0;
    let imaginary = 0;
    for (let index = 0; index < size; index++) {
      const angle = (2 * Math.PI * bin * index) / size;
      real += windowed[index] * Math.cos(angle);
      imaginary -= windowed[index] * Math.sin(angle);
    }
    amplitudes[bin] = Math.hypot(real, imaginary);
    if (amplitudes[bin] > amplitudes[strongestBin]) strongestBin = bin;
  }
  return { amplitudes, peakHz: (strongestBin * sampleRate) / size };
}

/** Signed uniform PCM quantizer over [-1, 1] with both endpoints represented. */
export function quantizeAudioSample(sample: number, bits: number) {
  if (!Number.isInteger(bits) || bits < 1 || bits > 16)
    throw new Error('La práctica admite entre 1 y 16 bits por muestra.');
  if (!Number.isFinite(sample) || sample < -1 || sample > 1)
    throw new Error('La muestra de audio debe estar normalizada entre −1 y 1.');
  const levels = 2 ** bits;
  const index = Math.round(((sample + 1) * (levels - 1)) / 2);
  const reconstructed = (index * 2) / (levels - 1) - 1;
  return { index, reconstructed, error: reconstructed - sample };
}

export function createQuantizedAudioModel(bits: number): QuantizedAudioModel {
  if (!Number.isInteger(bits) || bits < 1 || bits > 16)
    throw new Error('La práctica admite entre 1 y 16 bits por muestra.');
  const tone = createTone(AUDIO_QUANTIZATION_TONE, AUDIO_REFERENCE_RATE, AUDIO_QUANTIZATION_DURATION);
  const output = new Float32Array(tone.samples.length);
  const error = new Float32Array(tone.samples.length);
  let squaredError = 0;
  let signalPower = 0;
  let maxError = 0;
  const firstIndexByLevel = new Map<number, number>();
  let lostPair: QuantizedAudioModel['lostPair'];
  for (let index = 0; index < tone.samples.length; index++) {
    const input = tone.samples[index];
    const quantized = quantizeAudioSample(input, bits).reconstructed;
    const difference = quantized - input;
    output[index] = quantized;
    const firstIndex = firstIndexByLevel.get(quantized);
    if (!lostPair && firstIndex !== undefined && tone.samples[firstIndex] !== input) {
      lostPair = {
        firstIndex,
        secondIndex: index,
        firstInput: tone.samples[firstIndex],
        secondInput: input,
        reconstructed: quantized,
      };
    } else if (firstIndex === undefined) firstIndexByLevel.set(quantized, index);
    error[index] = difference;
    squaredError += difference ** 2;
    signalPower += input ** 2;
    maxError = Math.max(maxError, Math.abs(difference));
  }
  const mse = squaredError / tone.samples.length;
  return {
    sampleRate: tone.sampleRate,
    frequency: tone.frequency,
    bits,
    input: tone.samples,
    output,
    error,
    mse,
    snrDb: 10 * Math.log10(signalPower / tone.samples.length / mse),
    maxError,
    levels: 2 ** bits,
    lostPair,
  };
}
