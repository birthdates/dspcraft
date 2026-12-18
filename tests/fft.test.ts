import { describe, expect, it } from 'vitest';
import {
  applyWindow,
  coherentGain,
  computeSpectrum,
  computeStft,
  createWindow,
  energyGain,
  fftInPlace,
  isPowerOfTwo,
  nextPowerOfTwo,
} from '../src/dsp/fft.js';
import { generateWaveform } from '../src/dsp/signal.js';

describe('FFT and spectral analysis', () => {
  it('validates and computes powers of two', () => {
    expect(isPowerOfTwo(1)).toBe(true);
    expect(isPowerOfTwo(256)).toBe(true);
    expect(isPowerOfTwo(100)).toBe(false);
    expect(isPowerOfTwo(0)).toBe(false);
    expect(nextPowerOfTwo(1)).toBe(1);
    expect(nextPowerOfTwo(129)).toBe(256);
  });

  it('round-trips FFT followed by inverse FFT', () => {
    const n = 64;
    const orig = new Float64Array(n);
    for (let i = 0; i < n; i++) orig[i] = Math.sin((2 * Math.PI * 5 * i) / n) + 0.3 * Math.cos((2 * Math.PI * 11 * i) / n);
    const re = Float64Array.from(orig);
    const im = new Float64Array(n);

    fftInPlace(re, im, false);
    fftInPlace(re, im, true);

    for (let i = 0; i < n; i++) {
      expect(re[i]).toBeCloseTo(orig[i], 10);
      expect(im[i]).toBeCloseTo(0, 10);
    }
  });

  it('rejects non-power-of-two FFT sizes and mismatched lengths', () => {
    expect(() => fftInPlace(new Float64Array(10), new Float64Array(10))).toThrow(RangeError);
    expect(() => fftInPlace(new Float64Array(8), new Float64Array(4))).toThrow(RangeError);
  });

  it('builds window functions with expected symmetry and gains', () => {
    const hann = createWindow(64, 'hann');
    expect(hann[0]).toBeCloseTo(0, 10);
    expect(hann[63]).toBeCloseTo(0, 10);
    expect(coherentGain(hann)).toBeCloseTo(0.5, 1);
    expect(energyGain(createWindow(64, 'rectangular'))).toBeCloseTo(1, 10);

    const bh = createWindow(64, 'blackman-harris');
    const applied = applyWindow(new Float64Array(64).fill(1), bh);
    expect(applied[32]).toBeCloseTo(bh[32], 10);
  });

  it('accurately detects a pure sine peak frequency', () => {
    const fs = 16000;
    const targetHz = 1000;
    const sig = generateWaveform('sine', fs, 1024, targetHz, 1);
    const spec = computeSpectrum(sig, fs, { fftSize: 1024, window: 'hann' });
    expect(Math.abs(spec.peakFrequency - targetHz)).toBeLessThan(fs / 1024 + 1);
    expect(spec.peakDb).toBeGreaterThan(-1);
  });

  it('computes STFT frames for chirp signals with ascending peak frequency', () => {
    const fs = 8000;
    const sig = generateWaveform('chirp', fs, 1024, 300, 1, { endFrequencyHz: 3200 });
    const stft = computeStft(sig, fs, { fftSize: 128, hopSize: 64, window: 'hann' });
    expect(stft.frames.length).toBeGreaterThan(5);
    const argMax = (arr: Float64Array) => {
      let best = 1;
      for (let i = 2; i < arr.length; i++) if (arr[i] > arr[best]) best = i;
      return best;
    };
    const earlyPeak = argMax(stft.frames[0]);
    const latePeak = argMax(stft.frames[stft.frames.length - 1]);
    expect(latePeak).toBeGreaterThan(earlyPeak);
  });
});
