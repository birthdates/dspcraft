/**
 * Window functions, Radix-2 Cooley-Tukey FFT/IFFT, Power Spectral Density, and STFT.
 */

export type WindowType = 'rectangular' | 'hann' | 'hamming' | 'blackman' | 'blackman-harris';

export function isPowerOfTwo(n: number): boolean {
  return Number.isInteger(n) && n > 0 && (n & (n - 1)) === 0;
}

export function nextPowerOfTwo(n: number): number {
  if (n <= 1) return 1;
  let p = 1;
  while (p < n) p <<= 1;
  return p;
}

export function createWindow(size: number, type: WindowType = 'hann'): Float64Array {
  const w = new Float64Array(size);
  if (size <= 0) return w;
  if (size === 1) {
    w[0] = 1;
    return w;
  }
  const denom = size - 1;
  for (let n = 0; n < size; n++) {
    const t = (2 * Math.PI * n) / denom;
    switch (type) {
      case 'rectangular':
        w[n] = 1;
        break;
      case 'hann':
        w[n] = 0.5 * (1 - Math.cos(t));
        break;
      case 'hamming':
        w[n] = 0.54 - 0.46 * Math.cos(t);
        break;
      case 'blackman':
        w[n] = 0.42 - 0.5 * Math.cos(t) + 0.08 * Math.cos(2 * t);
        break;
      case 'blackman-harris':
        w[n] =
          0.35875 -
          0.48829 * Math.cos(t) +
          0.14128 * Math.cos(2 * t) -
          0.01168 * Math.cos(3 * t);
        break;
    }
  }
  return w;
}

export function applyWindow(signal: ArrayLike<number>, window: ArrayLike<number>): Float64Array {
  const n = Math.min(signal.length, window.length);
  const out = new Float64Array(n);
  for (let i = 0; i < n; i++) {
    out[i] = signal[i] * window[i];
  }
  return out;
}

export function coherentGain(window: ArrayLike<number>): number {
  let sum = 0;
  for (let i = 0; i < window.length; i++) sum += window[i];
  return window.length > 0 ? sum / window.length : 1;
}

export function energyGain(window: ArrayLike<number>): number {
  let sum = 0;
  for (let i = 0; i < window.length; i++) sum += window[i] * window[i];
  return window.length > 0 ? sum / window.length : 1;
}

/**
 * In-place iterative Radix-2 Cooley-Tukey FFT.
 * Requires `real.length === imag.length` and length to be a power of 2.
 */
export function fftInPlace(real: Float64Array, imag: Float64Array, inverse = false): void {
  const n = real.length;
  if (n !== imag.length) {
    throw new RangeError('real and imag buffers must have identical length');
  }
  if (!isPowerOfTwo(n)) {
    throw new RangeError(`FFT size must be a power of 2, received ${n}`);
  }

  // Bit-reversal permutation
  let j = 0;
  for (let i = 1; i < n; i++) {
    let bit = n >> 1;
    while (j & bit) {
      j ^= bit;
      bit >>= 1;
    }
    j ^= bit;
    if (i < j) {
      const tr = real[i];
      real[i] = real[j];
      real[j] = tr;
      const ti = imag[i];
      imag[i] = imag[j];
      imag[j] = ti;
    }
  }

  const sign = inverse ? 1 : -1;
  for (let size = 2; size <= n; size <<= 1) {
    const half = size >> 1;
    const angleStep = (sign * 2 * Math.PI) / size;
    const wMulRe = Math.cos(angleStep);
    const wMulIm = Math.sin(angleStep);

    for (let start = 0; start < n; start += size) {
      let wRe = 1;
      let wIm = 0;
      for (let k = 0; k < half; k++) {
        const even = start + k;
        const odd = even + half;

        const tRe = wRe * real[odd] - wIm * imag[odd];
        const tIm = wRe * imag[odd] + wIm * real[odd];

        real[odd] = real[even] - tRe;
        imag[odd] = imag[even] - tIm;
        real[even] += tRe;
        imag[even] += tIm;

        const nextWRe = wRe * wMulRe - wIm * wMulIm;
        wIm = wRe * wMulIm + wIm * wMulRe;
        wRe = nextWRe;
      }
    }
  }

  if (inverse) {
    for (let i = 0; i < n; i++) {
      real[i] /= n;
      imag[i] /= n;
    }
  }
}

export interface SpectrumResult {
  readonly fftSize: number;
  readonly sampleRate: number;
  readonly frequencies: Float64Array;
  readonly magnitudesDb: Float64Array;
  readonly magnitudesLinear: Float64Array;
  readonly phasesRad: Float64Array;
  readonly peakFrequency: number;
  readonly peakDb: number;
}

export function computeSpectrum(
  signal: ArrayLike<number>,
  sampleRate: number,
  options: { fftSize?: number; window?: WindowType; floorDb?: number } = {},
): SpectrumResult {
  const requested = options.fftSize ?? nextPowerOfTwo(Math.max(2, signal.length));
  const fftSize = isPowerOfTwo(requested) ? requested : nextPowerOfTwo(requested);
  const windowType = options.window ?? 'hann';
  const floorDb = options.floorDb ?? -120;

  const winLen = Math.min(signal.length, fftSize);
  const win = createWindow(winLen, windowType);
  const cg = Math.max(coherentGain(win), 1e-12);

  const real = new Float64Array(fftSize);
  const imag = new Float64Array(fftSize);
  for (let i = 0; i < winLen; i++) {
    real[i] = signal[i] * win[i];
  }

  fftInPlace(real, imag, false);

  const bins = fftSize / 2 + 1;
  const frequencies = new Float64Array(bins);
  const magnitudesLinear = new Float64Array(bins);
  const magnitudesDb = new Float64Array(bins);
  const phasesRad = new Float64Array(bins);

  let peakDb = -Infinity;
  let peakFrequency = 0;

  for (let k = 0; k < bins; k++) {
    frequencies[k] = (k * sampleRate) / fftSize;
    const mag = Math.hypot(real[k], imag[k]) / (winLen * cg);
    // Double single-sided AC bins (exclude DC and Nyquist)
    const scaled = k === 0 || k === fftSize / 2 ? mag : 2 * mag;
    magnitudesLinear[k] = scaled;
    const db = scaled > 0 ? Math.max(floorDb, 20 * Math.log10(scaled)) : floorDb;
    magnitudesDb[k] = db;
    phasesRad[k] = Math.atan2(imag[k], real[k]);
    if (k > 0 && db > peakDb) {
      peakDb = db;
      peakFrequency = frequencies[k];
    }
  }

  if (peakDb === -Infinity) {
    peakDb = floorDb;
  }

  return {
    fftSize,
    sampleRate,
    frequencies,
    magnitudesDb,
    magnitudesLinear,
    phasesRad,
    peakFrequency,
    peakDb,
  };
}

export interface StftResult {
  readonly fftSize: number;
  readonly hopSize: number;
  readonly sampleRate: number;
  readonly frames: Float64Array[];
  readonly times: Float64Array;
  readonly frequencies: Float64Array;
}

export function computeStft(
  signal: ArrayLike<number>,
  sampleRate: number,
  options: { fftSize?: number; hopSize?: number; window?: WindowType; floorDb?: number } = {},
): StftResult {
  const fftSize = isPowerOfTwo(options.fftSize ?? 256)
    ? (options.fftSize ?? 256)
    : nextPowerOfTwo(options.fftSize ?? 256);
  const hopSize = Math.max(1, options.hopSize ?? fftSize / 4);
  const windowType = options.window ?? 'hann';
  const floorDb = options.floorDb ?? -100;

  const win = createWindow(fftSize, windowType);
  const cg = Math.max(coherentGain(win), 1e-12);
  const bins = fftSize / 2 + 1;
  const frequencies = new Float64Array(bins);
  for (let k = 0; k < bins; k++) {
    frequencies[k] = (k * sampleRate) / fftSize;
  }

  const frames: Float64Array[] = [];
  const timesList: number[] = [];
  const real = new Float64Array(fftSize);
  const imag = new Float64Array(fftSize);

  const maxStart = Math.max(1, signal.length - fftSize + 1);
  for (let start = 0; start < maxStart; start += hopSize) {
    real.fill(0);
    imag.fill(0);
    for (let i = 0; i < fftSize && start + i < signal.length; i++) {
      real[i] = signal[start + i] * win[i];
    }
    fftInPlace(real, imag, false);

    const frameDb = new Float64Array(bins);
    for (let k = 0; k < bins; k++) {
      const mag = Math.hypot(real[k], imag[k]) / (fftSize * cg);
      const scaled = k === 0 || k === fftSize / 2 ? mag : 2 * mag;
      frameDb[k] = scaled > 0 ? Math.max(floorDb, 20 * Math.log10(scaled)) : floorDb;
    }
    frames.push(frameDb);
    timesList.push((start + fftSize / 2) / sampleRate);
  }

  return {
    fftSize,
    hopSize,
    sampleRate,
    frames,
    times: Float64Array.from(timesList),
    frequencies,
  };
}
