/** Exact extrema of each nonempty sample bucket; never injects zero into a DC signal. */
export function peakEnvelope(samples: Float32Array, requestedBuckets: number): [number, number][] {
  const buckets = Math.min(samples.length, Math.max(1, Math.floor(requestedBuckets)));
  const result: [number, number][] = [];
  for (let bucket = 0; bucket < buckets; bucket++) {
    const start = Math.floor((bucket * samples.length) / buckets);
    const end = Math.floor(((bucket + 1) * samples.length) / buckets);
    let low = Infinity,
      high = -Infinity;
    for (let i = start; i < end; i++) {
      low = Math.min(low, samples[i]);
      high = Math.max(high, samples[i]);
    }
    result.push([low, high]);
  }
  return result;
}
