import { describe, expect, it } from 'vitest';
import {
  computeSignalStats,
  computeSnrDb,
  createSeededRng,
  generateMultiTone,
  generateWaveform,
} from '../src/dsp/signal.js';

describe('signal generators and stats', () => {
  it('produces deterministic seeded PRNG output', () => {
    const a = createSeededRng(123);
    const b = createSeededRng(123);
    expect(a()).toBe(b());
    expect(a()).toBe(b());
  });

  it('computes accurate RMS and peak for a sine wave', () => {
    const sine = generateWaveform('sine', 16000, 16000, 400, 1);
    const stats = computeSignalStats(sine);
    expect(stats.peak).toBeCloseTo(1, 3);
    expect(stats.rms).toBeCloseTo(Math.SQRT1_2, 3);
    expect(Math.abs(stats.dcOffset)).toBeLessThan(1e-4);
    expect(stats.crestFactorDb).toBeCloseTo(3.01, 1);
  });

  it('supports all waveform types cleanly', () => {
    for (const kind of ['square', 'sawtooth', 'triangle', 'chirp', 'white-noise', 'pink-noise'] as const) {
      const s = generateWaveform(kind, 8000, 512, 440, 0.8);
      expect(s.length).toBe(512);
      expect(computeSignalStats(s).rms).toBeGreaterThan(0);
    }
  });

  it('computes SNR between clean and noisy signals', () => {
    const clean = generateMultiTone(8000, 1024, [{ frequencyHz: 500, amplitude: 1 }]);
    const noisy = generateMultiTone(8000, 1024, [{ frequencyHz: 500, amplitude: 1 }], 0.1, 42);
    expect(computeSnrDb(clean, clean)).toBe(Infinity);
    const snr = computeSnrDb(clean, noisy);
    expect(snr).toBeGreaterThan(15);
    expect(snr).toBeLessThan(35);
  });
});
