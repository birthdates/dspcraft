/**
 * Synthetic test signal generators and time-domain signal quality metrics.
 */

export type WaveformType = 'sine' | 'square' | 'sawtooth' | 'triangle' | 'chirp' | 'white-noise' | 'pink-noise';

export interface ToneComponent {
  readonly frequencyHz: number;
  readonly amplitude: number;
  readonly phaseRad?: number;
}

export interface SignalStats {
  readonly rms: number;
  readonly peak: number;
  readonly dcOffset: number;
  readonly crestFactorDb: number;
  readonly snrEstimateDb: number;
}

/**
 * Deterministic PRNG (Mulberry32) so tests and visual previews are reproducible.
 */
export function createSeededRng(seed = 42): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function generateWaveform(
  type: WaveformType,
  sampleRate: number,
  numSamples: number,
  frequencyHz: number,
  amplitude = 1,
  options: { endFrequencyHz?: number; seed?: number } = {},
): Float64Array {
  const out = new Float64Array(numSamples);
  const rng = createSeededRng(options.seed ?? 1337);

  // Paul Kellet pink noise filter state
  let b0 = 0;
  let b1 = 0;
  let b2 = 0;
  let b3 = 0;
  let b4 = 0;
  let b5 = 0;
  let b6 = 0;

  const endFreq = options.endFrequencyHz ?? Math.min(sampleRate * 0.45, frequencyHz * 12);
  const duration = Math.max(1e-9, numSamples / sampleRate);

  for (let n = 0; n < numSamples; n++) {
    const t = n / sampleRate;
    const phase = (frequencyHz * t) % 1;
    switch (type) {
      case 'sine':
        out[n] = amplitude * Math.sin(2 * Math.PI * frequencyHz * t);
        break;
      case 'square':
        out[n] = amplitude * (phase < 0.5 ? 1 : -1);
        break;
      case 'sawtooth':
        out[n] = amplitude * (2 * phase - 1);
        break;
      case 'triangle':
        out[n] = amplitude * (phase < 0.5 ? 4 * phase - 1 : 3 - 4 * phase);
        break;
      case 'chirp': {
        const k = (endFreq - frequencyHz) / duration;
        out[n] = amplitude * Math.sin(2 * Math.PI * (frequencyHz * t + 0.5 * k * t * t));
        break;
      }
      case 'white-noise':
        out[n] = amplitude * (rng() * 2 - 1);
        break;
      case 'pink-noise': {
        const white = rng() * 2 - 1;
        b0 = 0.99886 * b0 + white * 0.0555179;
        b1 = 0.99332 * b1 + white * 0.0750759;
        b2 = 0.96900 * b2 + white * 0.1538520;
        b3 = 0.86650 * b3 + white * 0.3104856;
        b4 = 0.55000 * b4 + white * 0.5329522;
        b5 = -0.7616 * b5 - white * 0.0168980;
        const pink = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + white * 0.5362) * 0.11;
        b6 = white * 0.115926;
        out[n] = amplitude * Math.max(-1, Math.min(1, pink));
        break;
      }
    }
  }
  return out;
}

export function generateMultiTone(
  sampleRate: number,
  numSamples: number,
  tones: ToneComponent[],
  noiseLevel = 0,
  seed = 7,
): Float64Array {
  const out = new Float64Array(numSamples);
  const rng = createSeededRng(seed);
  for (let n = 0; n < numSamples; n++) {
    const t = n / sampleRate;
    let sum = 0;
    for (const tone of tones) {
      sum += tone.amplitude * Math.sin(2 * Math.PI * tone.frequencyHz * t + (tone.phaseRad ?? 0));
    }
    if (noiseLevel > 0) {
      sum += noiseLevel * (rng() * 2 - 1);
    }
    out[n] = sum;
  }
  return out;
}

export function computeSignalStats(signal: ArrayLike<number>): SignalStats {
  const n = signal.length;
  if (n === 0) {
    return { rms: 0, peak: 0, dcOffset: 0, crestFactorDb: 0, snrEstimateDb: 0 };
  }
  let sum = 0;
  let sumSq = 0;
  let peak = 0;
  for (let i = 0; i < n; i++) {
    const v = signal[i];
    sum += v;
    sumSq += v * v;
    const av = Math.abs(v);
    if (av > peak) peak = av;
  }
  const dcOffset = sum / n;
  const rms = Math.sqrt(sumSq / n);
  const crestFactorDb = rms > 1e-12 && peak > 1e-12 ? 20 * Math.log10(peak / rms) : 0;

  let acVar = 0;
  for (let i = 0; i < n; i++) {
    const d = signal[i] - dcOffset;
    acVar += d * d;
  }
  const snrEstimateDb =
    Math.abs(dcOffset) > 1e-9 && acVar > 0 ? 10 * Math.log10(acVar / (n * dcOffset * dcOffset)) : 0;

  return { rms, peak, dcOffset, crestFactorDb, snrEstimateDb };
}

export function computeSnrDb(reference: ArrayLike<number>, test: ArrayLike<number>): number {
  const n = Math.min(reference.length, test.length);
  let sigPow = 0;
  let noisePow = 0;
  for (let i = 0; i < n; i++) {
    sigPow += reference[i] * reference[i];
    const err = test[i] - reference[i];
    noisePow += err * err;
  }
  if (noisePow <= 1e-24) return Infinity;
  return 10 * Math.log10(sigPow / noisePow);
}
