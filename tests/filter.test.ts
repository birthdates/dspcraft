import { describe, expect, it } from 'vitest';
import {
  applyFilter,
  computeFrequencyResponse,
  designFilter,
  designRbjBiquad,
  designWindowedSincFir,
  filterFromPoleZero,
  impulseResponse,
  makeConjugatePair,
  quadraticRoots,
  stepResponse,
} from '../src/dsp/filter.js';
import { computeSignalStats, generateMultiTone } from '../src/dsp/signal.js';

describe('digital filter design & evaluation', () => {
  it('solves quadratic roots for both real and complex conjugate cases', () => {
    const real = quadraticRoots(1, -3, 2);
    expect(real.map((r) => r.re).sort((a, b) => a - b)).toEqual([1, 2]);
    const cpx = quadraticRoots(1, 0, 1);
    expect(cpx[0].re).toBeCloseTo(0, 10);
    expect(Math.abs(cpx[0].im)).toBeCloseTo(1, 10);
  });

  it('designs stable Butterworth lowpass with -3 dB at cutoff', () => {
    const fs = 48000;
    const fc = 4000;
    const f = designFilter({ topology: 'butterworth', kind: 'lowpass', sampleRate: fs, cutoffHz: fc, order: 4 });
    expect(f.stable).toBe(true);
    expect(f.maxPoleRadius).toBeLessThan(1);

    const resp = computeFrequencyResponse(f, 512);
    // Find nearest bin to fc
    let idx = 0;
    for (let i = 1; i < resp.frequencies.length; i++) {
      if (Math.abs(resp.frequencies[i] - fc) < Math.abs(resp.frequencies[idx] - fc)) idx = i;
    }
    expect(resp.magnitudeDb[0]).toBeCloseTo(0, 1);
    expect(resp.magnitudeDb[idx]).toBeCloseTo(-3.01, 0);
    expect(resp.magnitudeDb[resp.magnitudeDb.length - 1]).toBeLessThan(-40);
  });

  it('designs odd-order Butterworth and Chebyshev-I highpass filters', () => {
    const bwHp = designFilter({ topology: 'butterworth', kind: 'highpass', sampleRate: 16000, cutoffHz: 2000, order: 3 });
    expect(bwHp.stable).toBe(true);
    const respHp = computeFrequencyResponse(bwHp, 256);
    expect(respHp.magnitudeDb[0]).toBeLessThan(-35);
    expect(respHp.magnitudeDb[respHp.magnitudeDb.length - 1]).toBeCloseTo(0, 1);

    const chLp = designFilter({
      topology: 'chebyshev1',
      kind: 'lowpass',
      sampleRate: 16000,
      cutoffHz: 2500,
      order: 4,
      rippleDb: 1.5,
    });
    expect(chLp.stable).toBe(true);
    const respCh = computeFrequencyResponse(chLp, 256);
    expect(respCh.magnitudeDb[respCh.magnitudeDb.length - 1]).toBeLessThan(-40);
  });

  it('designs RBJ notch filter that strongly attenuates target frequency', () => {
    const fs = 16000;
    const fNotch = 1000;
    const f = designFilter({ topology: 'biquad-rbj', kind: 'notch', sampleRate: fs, cutoffHz: fNotch, order: 2, q: 6 });
    expect(f.stable).toBe(true);
    const biquad = designRbjBiquad('peaking', fs, 1000, 1.5, 6);
    expect(Number.isFinite(biquad.b0)).toBe(true);

    const resp = computeFrequencyResponse(f, 512);
    let idx = 0;
    for (let i = 1; i < resp.frequencies.length; i++) {
      if (Math.abs(resp.frequencies[i] - fNotch) < Math.abs(resp.frequencies[idx] - fNotch)) idx = i;
    }
    expect(resp.magnitudeDb[idx]).toBeLessThan(-25);
  });

  it('designs linear-phase windowed-sinc FIR filters', () => {
    const taps = designWindowedSincFir('lowpass', 16000, 2000, 31, 'blackman');
    expect(taps.length).toBe(31);
    // Symmetric impulse response => linear phase
    for (let i = 0; i < 15; i++) {
      expect(taps[i]).toBeCloseTo(taps[30 - i], 10);
    }

    const fir = designFilter({
      topology: 'fir-window',
      kind: 'lowpass',
      sampleRate: 16000,
      cutoffHz: 2000,
      order: 31,
      window: 'blackman-harris',
    });
    expect(fir.isFir).toBe(true);
    expect(fir.stable).toBe(true);
    const imp = impulseResponse(fir, 40);
    expect(imp[15]).toBeGreaterThan(0.1);
    const stp = stepResponse(fir, 48);
    expect(stp[47]).toBeCloseTo(1, 1);
  });

  it('attenuates high-frequency tone in a multi-tone signal', () => {
    const fs = 16000;
    const raw = generateMultiTone(fs, 2048, [
      { frequencyHz: 500, amplitude: 0.7 },
      { frequencyHz: 5000, amplitude: 0.7 },
    ]);
    const lp = designFilter({ topology: 'butterworth', kind: 'lowpass', sampleRate: fs, cutoffHz: 1500, order: 6 });
    const filtered = applyFilter(lp, raw);
    const rawRms = computeSignalStats(raw).rms;
    const filtRms = computeSignalStats(filtered.slice(256)).rms;
    expect(filtRms).toBeLessThan(rawRms * 0.8);
  });

  it('detects instability when poles are placed outside the unit circle', () => {
    const unstable = filterFromPoleZero({
      poles: makeConjugatePair(1.15, 0.5),
      zeros: [{ re: -1, im: 0 }],
      gain: 0.5,
      sampleRate: 16000,
    });
    expect(unstable.stable).toBe(false);
    expect(unstable.maxPoleRadius).toBeCloseTo(1.15, 6);
  });
});
