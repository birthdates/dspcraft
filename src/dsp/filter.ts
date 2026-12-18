/**
 * Digital Filter Design, Pole-Zero Representation, Frequency Response,
 * Phase Unwrapping, Group Delay, Impulse/Step Response & Filtering.
 */

import { abs, conj, div, expj, mul, sub, type Complex } from './complex.js';
import { createWindow, type WindowType } from './fft.js';

export type FilterKind = 'lowpass' | 'highpass' | 'bandpass' | 'bandstop' | 'notch' | 'peaking';
export type FilterTopology = 'butterworth' | 'chebyshev1' | 'fir-window' | 'biquad-rbj';

export interface BiquadSection {
  readonly b0: number;
  readonly b1: number;
  readonly b2: number;
  readonly a0: number;
  readonly a1: number;
  readonly a2: number;
}

export interface NormalizedBiquad {
  readonly b0: number;
  readonly b1: number;
  readonly b2: number;
  readonly a1: number;
  readonly a2: number;
}

export interface FilterSpec {
  readonly topology: FilterTopology;
  readonly kind: FilterKind;
  readonly sampleRate: number;
  readonly cutoffHz: number;
  readonly cutoffHighHz?: number;
  readonly order: number;
  readonly rippleDb?: number;
  readonly q?: number;
  readonly gainDb?: number;
  readonly window?: WindowType;
}

export interface PoleZeroModel {
  readonly zeros: Complex[];
  readonly poles: Complex[];
  readonly gain: number;
  readonly sampleRate: number;
}

export interface DigitalFilter {
  readonly label: string;
  readonly sampleRate: number;
  readonly isFir: boolean;
  readonly sections: NormalizedBiquad[];
  readonly b: number[];
  readonly a: number[];
  readonly zeros: Complex[];
  readonly poles: Complex[];
  readonly gain: number;
  readonly stable: boolean;
  readonly maxPoleRadius: number;
}

export interface FrequencyResponse {
  readonly frequencies: Float64Array;
  readonly omega: Float64Array;
  readonly magnitudeLinear: Float64Array;
  readonly magnitudeDb: Float64Array;
  readonly phaseDeg: Float64Array;
  readonly unwrappedPhaseDeg: Float64Array;
  readonly groupDelaySamples: Float64Array;
}

export function normalizeBiquad(s: BiquadSection): NormalizedBiquad {
  const a0 = Math.abs(s.a0) < 1e-12 ? 1 : s.a0;
  return {
    b0: s.b0 / a0,
    b1: s.b1 / a0,
    b2: s.b2 / a0,
    a1: s.a1 / a0,
    a2: s.a2 / a0,
  };
}

/**
 * Solve quadratic equation c0*z^2 + c1*z + c2 = 0 for complex roots.
 */
export function quadraticRoots(c0: number, c1: number, c2: number): Complex[] {
  if (Math.abs(c0) < 1e-12) {
    if (Math.abs(c1) < 1e-12) return [];
    return [{ re: -c2 / c1, im: 0 }];
  }
  const disc = c1 * c1 - 4 * c0 * c2;
  const twoA = 2 * c0;
  if (disc >= 0) {
    const s = Math.sqrt(disc);
    return [
      { re: (-c1 + s) / twoA, im: 0 },
      { re: (-c1 - s) / twoA, im: 0 },
    ];
  }
  const s = Math.sqrt(-disc);
  return [
    { re: -c1 / twoA, im: s / twoA },
    { re: -c1 / twoA, im: -s / twoA },
  ];
}

export function polyMultiply(p: number[], q: number[]): number[] {
  const out = new Array<number>(p.length + q.length - 1).fill(0);
  for (let i = 0; i < p.length; i++) {
    for (let j = 0; j < q.length; j++) {
      out[i + j] += p[i] * q[j];
    }
  }
  return out;
}

export function cascadeToTransfer(sections: NormalizedBiquad[]): { b: number[]; a: number[] } {
  let b = [1];
  let a = [1];
  for (const s of sections) {
    b = polyMultiply(b, [s.b0, s.b1, s.b2]);
    a = polyMultiply(a, [1, s.a1, s.a2]);
  }
  return { b, a };
}

export function extractPolesAndZeros(sections: NormalizedBiquad[]): {
  zeros: Complex[];
  poles: Complex[];
  gain: number;
  maxPoleRadius: number;
  stable: boolean;
} {
  const zeros: Complex[] = [];
  const poles: Complex[] = [];
  let gain = 1;
  for (const s of sections) {
    gain *= s.b0;
    zeros.push(...quadraticRoots(s.b0, s.b1, s.b2));
    poles.push(...quadraticRoots(1, s.a1, s.a2));
  }
  let maxPoleRadius = 0;
  for (const p of poles) {
    const r = abs(p);
    if (r > maxPoleRadius) maxPoleRadius = r;
  }
  return {
    zeros,
    poles,
    gain,
    maxPoleRadius,
    stable: maxPoleRadius < 1 - 1e-6,
  };
}

/**
 * Build a DigitalFilter directly from poles & zeros (preserving conjugate pairs).
 */
export function filterFromPoleZero(model: PoleZeroModel, label = 'Custom Pole-Zero'): DigitalFilter {
  const bComplex: Complex[] = [{ re: model.gain, im: 0 }];
  const aComplex: Complex[] = [{ re: 1, im: 0 }];

  const multiplyLinear = (poly: Complex[], root: Complex): Complex[] => {
    const next: Complex[] = Array.from({ length: poly.length + 1 }, () => ({ re: 0, im: 0 }));
    for (let i = 0; i < poly.length; i++) {
      next[i] = { re: next[i].re + poly[i].re, im: next[i].im + poly[i].im };
      const prod = mul(poly[i], root);
      next[i + 1] = { re: next[i + 1].re - prod.re, im: next[i + 1].im - prod.im };
    }
    return next;
  };

  let bPoly = bComplex;
  for (const z of model.zeros) bPoly = multiplyLinear(bPoly, z);
  let aPoly = aComplex;
  for (const p of model.poles) aPoly = multiplyLinear(aPoly, p);

  const b = bPoly.map((c) => c.re);
  const a = aPoly.map((c) => c.re);

  let maxPoleRadius = 0;
  for (const p of model.poles) {
    const r = abs(p);
    if (r > maxPoleRadius) maxPoleRadius = r;
  }

  return {
    label,
    sampleRate: model.sampleRate,
    isFir: model.poles.every((p) => abs(p) < 1e-9),
    sections: [],
    b,
    a,
    zeros: model.zeros.map((z) => ({ ...z })),
    poles: model.poles.map((p) => ({ ...p })),
    gain: model.gain,
    maxPoleRadius,
    stable: maxPoleRadius < 1 - 1e-6,
  };
}

/**
 * RBJ Audio EQ Cookbook biquad designer.
 */
export function designRbjBiquad(
  kind: FilterKind,
  sampleRate: number,
  freqHz: number,
  q = Math.SQRT1_2,
  gainDb = 0,
): NormalizedBiquad {
  const safeFs = Math.max(1, sampleRate);
  const clampedFreq = Math.min(Math.max(freqHz, 1), safeFs * 0.495);
  const safeQ = Math.max(0.05, q);
  const w0 = (2 * Math.PI * clampedFreq) / safeFs;
  const cosW0 = Math.cos(w0);
  const sinW0 = Math.sin(w0);
  const alpha = sinW0 / (2 * safeQ);
  const A = Math.pow(10, gainDb / 40);

  switch (kind) {
    case 'lowpass':
      return normalizeBiquad({
        b0: (1 - cosW0) / 2,
        b1: 1 - cosW0,
        b2: (1 - cosW0) / 2,
        a0: 1 + alpha,
        a1: -2 * cosW0,
        a2: 1 - alpha,
      });
    case 'highpass':
      return normalizeBiquad({
        b0: (1 + cosW0) / 2,
        b1: -(1 + cosW0),
        b2: (1 + cosW0) / 2,
        a0: 1 + alpha,
        a1: -2 * cosW0,
        a2: 1 - alpha,
      });
    case 'bandpass':
      return normalizeBiquad({
        b0: alpha,
        b1: 0,
        b2: -alpha,
        a0: 1 + alpha,
        a1: -2 * cosW0,
        a2: 1 - alpha,
      });
    case 'bandstop':
    case 'notch':
      return normalizeBiquad({
        b0: 1,
        b1: -2 * cosW0,
        b2: 1,
        a0: 1 + alpha,
        a1: -2 * cosW0,
        a2: 1 - alpha,
      });
    case 'peaking':
      return normalizeBiquad({
        b0: 1 + alpha * A,
        b1: -2 * cosW0,
        b2: 1 - alpha * A,
        a0: 1 + alpha / A,
        a1: -2 * cosW0,
        a2: 1 - alpha / A,
      });
  }
}

/**
 * Analog Butterworth / Chebyshev-I pole prototype transformed via Bilinear Transform
 * for lowpass or highpass response, realized as a cascaded SOS (biquads).
 */
function designPrototypeSos(
  topology: 'butterworth' | 'chebyshev1',
  kind: 'lowpass' | 'highpass',
  sampleRate: number,
  cutoffHz: number,
  order: number,
  rippleDb = 1.0,
): NormalizedBiquad[] {
  const safeOrder = Math.max(1, Math.min(12, Math.round(order)));
  const clampedFc = Math.min(Math.max(cutoffHz, 1), sampleRate * 0.49);
  const wa = Math.tan((Math.PI * clampedFc) / sampleRate);

  const eps = topology === 'chebyshev1' ? Math.sqrt(Math.pow(10, Math.max(0.05, rippleDb) / 10) - 1) : 1;
  const mu = topology === 'chebyshev1' ? Math.asinh(1 / eps) / safeOrder : 0;

  const sections: NormalizedBiquad[] = [];
  const pairs = Math.floor(safeOrder / 2);

  for (let k = 0; k < pairs; k++) {
    const theta = ((2 * k + 1 + safeOrder) * Math.PI) / (2 * safeOrder);
    let sigma = Math.cos(theta);
    let omega = Math.sin(theta);

    if (topology === 'chebyshev1') {
      sigma = Math.sinh(mu) * Math.cos(theta);
      omega = Math.cosh(mu) * Math.sin(theta);
    }

    // s-plane pole p = sigma + j*omega; magnitude^2 = sigma^2 + omega^2
    let sReal = sigma * wa;
    let sImag = omega * wa;
    let gainScale = wa * wa;

    if (kind === 'highpass') {
      const magSq = sigma * sigma + omega * omega;
      sReal = (sigma / magSq) * wa;
      sImag = (-omega / magSq) * wa;
      gainScale = 1;
    } else if (topology === 'chebyshev1') {
      gainScale = sReal * sReal + sImag * sImag;
    }

    // Bilinear transform: s = (1 - z^-1)/(1 + z^-1)
    const pMagSq = sReal * sReal + sImag * sImag;
    const a0 = 1 - 2 * sReal + pMagSq;
    const a1 = 2 * (pMagSq - 1);
    const a2 = 1 + 2 * sReal + pMagSq;

    if (kind === 'lowpass') {
      sections.push(normalizeBiquad({ b0: gainScale, b1: 2 * gainScale, b2: gainScale, a0, a1, a2 }));
    } else {
      sections.push(normalizeBiquad({ b0: 1, b1: -2, b2: 1, a0, a1, a2 }));
    }
  }

  // Handle odd order with one first-order section
  if (safeOrder % 2 === 1) {
    let sPole = -1;
    if (topology === 'chebyshev1') {
      sPole = -Math.sinh(mu);
    }
    const scaled = kind === 'lowpass' ? sPole * wa : wa / sPole;
    const a0 = 1 - scaled;
    const a1 = -(1 + scaled);
    if (kind === 'lowpass') {
      sections.push(normalizeBiquad({ b0: -scaled, b1: -scaled, b2: 0, a0, a1, a2: 0 }));
    } else {
      sections.push(normalizeBiquad({ b0: 1, b1: -1, b2: 0, a0, a1, a2: 0 }));
    }
  }

  // Apply passband ripple normalization for even-order Chebyshev Type I
  if (topology === 'chebyshev1' && safeOrder % 2 === 0 && sections.length > 0) {
    const corr = 1 / Math.sqrt(1 + eps * eps);
    const first = sections[0];
    sections[0] = {
      ...first,
      b0: first.b0 * corr,
      b1: first.b1 * corr,
      b2: first.b2 * corr,
    };
  }

  return sections;
}

/**
 * Windowed-sinc linear-phase FIR filter design.
 */
export function designWindowedSincFir(
  kind: 'lowpass' | 'highpass' | 'bandpass' | 'bandstop',
  sampleRate: number,
  cutoffHz: number,
  numTaps: number,
  windowType: WindowType = 'hamming',
  cutoffHighHz?: number,
): number[] {
  let taps = Math.max(5, Math.min(255, Math.round(numTaps)));
  if (taps % 2 === 0) taps += 1; // Ensure Type I odd-length symmetric FIR
  const mid = (taps - 1) / 2;
  const fc1 = Math.min(Math.max(cutoffHz / sampleRate, 0.005), 0.49);
  const fc2 = Math.min(
    Math.max((cutoffHighHz ?? cutoffHz * 1.8) / sampleRate, fc1 + 0.02),
    0.495,
  );
  const win = createWindow(taps, windowType);
  const h = new Array<number>(taps);

  const sinc = (x: number) => (Math.abs(x) < 1e-12 ? 1 : Math.sin(Math.PI * x) / (Math.PI * x));

  for (let n = 0; n < taps; n++) {
    const k = n - mid;
    let ideal: number;
    switch (kind) {
      case 'lowpass':
        ideal = 2 * fc1 * sinc(2 * fc1 * k);
        break;
      case 'highpass':
        ideal = (k === 0 ? 1 : 0) - 2 * fc1 * sinc(2 * fc1 * k);
        break;
      case 'bandpass':
        ideal = 2 * fc2 * sinc(2 * fc2 * k) - 2 * fc1 * sinc(2 * fc1 * k);
        break;
      case 'bandstop':
        ideal = (k === 0 ? 1 : 0) - (2 * fc2 * sinc(2 * fc2 * k) - 2 * fc1 * sinc(2 * fc1 * k));
        break;
    }
    h[n] = ideal * win[n];
  }

  // Normalize gain at DC (LP/BS) or Nyquist (HP) or center freq (BP)
  let normFreq = 0;
  if (kind === 'highpass') normFreq = Math.PI;
  else if (kind === 'bandpass') normFreq = Math.PI * (fc1 + fc2);

  let re = 0;
  let im = 0;
  for (let n = 0; n < taps; n++) {
    re += h[n] * Math.cos(normFreq * n);
    im -= h[n] * Math.sin(normFreq * n);
  }
  const mag = Math.hypot(re, im);
  if (mag > 1e-9) {
    for (let n = 0; n < taps; n++) h[n] /= mag;
  }
  return h;
}

export function designFilter(spec: FilterSpec): DigitalFilter {
  const { topology, kind, sampleRate, cutoffHz, order } = spec;

  if (topology === 'fir-window') {
    const firKind = kind === 'notch' ? 'bandstop' : kind === 'peaking' ? 'bandpass' : kind;
    const taps = order < 5 ? order * 8 + 1 : order;
    const b = designWindowedSincFir(
      firKind,
      sampleRate,
      cutoffHz,
      taps,
      spec.window ?? 'blackman',
      spec.cutoffHighHz,
    );
    return {
      label: `FIR ${firKind} (${b.length} taps, ${spec.window ?? 'blackman'})`,
      sampleRate,
      isFir: true,
      sections: [],
      b,
      a: [1],
      zeros: [],
      poles: [{ re: 0, im: 0 }],
      gain: b[0] ?? 1,
      maxPoleRadius: 0,
      stable: true,
    };
  }

  if (
    topology === 'biquad-rbj' ||
    kind === 'bandpass' ||
    kind === 'bandstop' ||
    kind === 'notch' ||
    kind === 'peaking'
  ) {
    const numStages = topology === 'biquad-rbj' ? 1 : Math.max(1, Math.min(4, Math.floor(order / 2)));
    const section = designRbjBiquad(kind, sampleRate, cutoffHz, spec.q ?? Math.SQRT1_2, spec.gainDb ?? 6);
    const sections = Array.from({ length: numStages }, () => ({ ...section }));
    const { b, a } = cascadeToTransfer(sections);
    const pz = extractPolesAndZeros(sections);
    return {
      label: `${topology === 'biquad-rbj' ? 'RBJ Biquad' : topology} ${kind} (${numStages * 2}th order)`,
      sampleRate,
      isFir: false,
      sections,
      b,
      a,
      ...pz,
    };
  }

  const sections = designPrototypeSos(
    topology,
    kind,
    sampleRate,
    cutoffHz,
    order,
    spec.rippleDb ?? 1.0,
  );
  const { b, a } = cascadeToTransfer(sections);
  const pz = extractPolesAndZeros(sections);
  return {
    label: `${topology === 'butterworth' ? 'Butterworth' : 'Chebyshev-I'} ${kind} (order ${order})`,
    sampleRate,
    isFir: false,
    sections,
    b,
    a,
    ...pz,
  };
}

/**
 * Evaluate complex transfer function H(e^{jω}) directly from b/a coefficients or SOS.
 */
export function evaluateTransfer(filter: DigitalFilter, omega: number): Complex {
  if (filter.sections.length > 0) {
    let acc: Complex = { re: 1, im: 0 };
    const z1 = expj(-omega);
    const z2 = expj(-2 * omega);
    for (const s of filter.sections) {
      const num: Complex = {
        re: s.b0 + s.b1 * z1.re + s.b2 * z2.re,
        im: s.b1 * z1.im + s.b2 * z2.im,
      };
      const den: Complex = {
        re: 1 + s.a1 * z1.re + s.a2 * z2.re,
        im: s.a1 * z1.im + s.a2 * z2.im,
      };
      acc = mul(acc, div(num, den));
    }
    return acc;
  }

  if (filter.poles.length > 0 || filter.zeros.length > 0) {
    const z = expj(omega);
    let num: Complex = { re: filter.gain, im: 0 };
    for (const zero of filter.zeros) num = mul(num, sub(z, zero));
    let den: Complex = { re: 1, im: 0 };
    for (const pole of filter.poles) den = mul(den, sub(z, pole));
    return div(num, den);
  }

  let numRe = 0;
  let numIm = 0;
  for (let i = 0; i < filter.b.length; i++) {
    const angle = -omega * i;
    numRe += filter.b[i] * Math.cos(angle);
    numIm += filter.b[i] * Math.sin(angle);
  }
  let denRe = 0;
  let denIm = 0;
  for (let i = 0; i < filter.a.length; i++) {
    const angle = -omega * i;
    denRe += filter.a[i] * Math.cos(angle);
    denIm += filter.a[i] * Math.sin(angle);
  }
  return div({ re: numRe, im: numIm }, { re: denRe, im: denIm });
}

export function computeFrequencyResponse(
  filter: DigitalFilter,
  numPoints = 512,
  floorDb = -100,
): FrequencyResponse {
  const frequencies = new Float64Array(numPoints);
  const omega = new Float64Array(numPoints);
  const magnitudeLinear = new Float64Array(numPoints);
  const magnitudeDb = new Float64Array(numPoints);
  const phaseDeg = new Float64Array(numPoints);
  const unwrappedPhaseDeg = new Float64Array(numPoints);
  const groupDelaySamples = new Float64Array(numPoints);

  let prevPhase = 0;
  let unwrapOffset = 0;

  for (let i = 0; i < numPoints; i++) {
    const w = (Math.PI * i) / (numPoints - 1);
    omega[i] = w;
    frequencies[i] = (w * filter.sampleRate) / (2 * Math.PI);

    const h = evaluateTransfer(filter, w);
    const mag = abs(h);
    magnitudeLinear[i] = mag;
    magnitudeDb[i] = Number.isFinite(mag) && mag > 0 ? Math.max(floorDb, 20 * Math.log10(mag)) : floorDb;

    const p = Math.atan2(h.im, h.re);
    phaseDeg[i] = (p * 180) / Math.PI;

    if (i > 0) {
      let diff = p - prevPhase;
      while (diff > Math.PI) diff -= 2 * Math.PI;
      while (diff < -Math.PI) diff += 2 * Math.PI;
      unwrapOffset += diff;
    } else {
      unwrapOffset = p;
    }
    prevPhase = p;
    unwrappedPhaseDeg[i] = (unwrapOffset * 180) / Math.PI;
  }

  // Numerical group delay: -d(phi_rad) / d(omega)
  const dw = Math.PI / (numPoints - 1);
  for (let i = 0; i < numPoints; i++) {
    if (i === 0) {
      const p0 = (unwrappedPhaseDeg[0] * Math.PI) / 180;
      const p1 = (unwrappedPhaseDeg[1] * Math.PI) / 180;
      groupDelaySamples[i] = -(p1 - p0) / dw;
    } else if (i === numPoints - 1) {
      const p0 = (unwrappedPhaseDeg[i - 1] * Math.PI) / 180;
      const p1 = (unwrappedPhaseDeg[i] * Math.PI) / 180;
      groupDelaySamples[i] = -(p1 - p0) / dw;
    } else {
      const p0 = (unwrappedPhaseDeg[i - 1] * Math.PI) / 180;
      const p1 = (unwrappedPhaseDeg[i + 1] * Math.PI) / 180;
      groupDelaySamples[i] = -(p1 - p0) / (2 * dw);
    }
  }

  return {
    frequencies,
    omega,
    magnitudeLinear,
    magnitudeDb,
    phaseDeg,
    unwrappedPhaseDeg,
    groupDelaySamples,
  };
}

/**
 * Filter a time-domain signal using Direct Form II Transposed (SOS if available).
 */
export function applyFilter(filter: DigitalFilter, input: ArrayLike<number>): Float64Array {
  const n = input.length;
  const output = new Float64Array(n);

  if (filter.sections.length > 0) {
    output.set(Array.from(input));
    for (const s of filter.sections) {
      let z1 = 0;
      let z2 = 0;
      for (let i = 0; i < n; i++) {
        const x = output[i];
        const y = s.b0 * x + z1;
        z1 = s.b1 * x - s.a1 * y + z2;
        z2 = s.b2 * x - s.a2 * y;
        output[i] = y;
      }
    }
    return output;
  }

  const b = filter.b;
  const a = filter.a;
  const a0 = Math.abs(a[0] ?? 1) < 1e-12 ? 1 : (a[0] ?? 1);
  for (let i = 0; i < n; i++) {
    let acc = 0;
    for (let k = 0; k < b.length && k <= i; k++) {
      acc += (b[k] / a0) * input[i - k];
    }
    for (let k = 1; k < a.length && k <= i; k++) {
      acc -= (a[k] / a0) * output[i - k];
    }
    output[i] = acc;
  }
  return output;
}

export function impulseResponse(filter: DigitalFilter, length = 128): Float64Array {
  const imp = new Float64Array(length);
  if (length > 0) imp[0] = 1;
  return applyFilter(filter, imp);
}

export function stepResponse(filter: DigitalFilter, length = 128): Float64Array {
  const step = new Float64Array(length);
  step.fill(1);
  return applyFilter(filter, step);
}

/**
 * Helper to create a conjugate pair array for custom pole-zero editing.
 */
export function makeConjugatePair(r: number, theta: number): Complex[] {
  const p: Complex = { re: r * Math.cos(theta), im: r * Math.sin(theta) };
  if (Math.abs(p.im) < 1e-4) return [{ re: p.re, im: 0 }];
  return [p, conj(p)];
}
