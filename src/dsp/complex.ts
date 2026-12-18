/**
 * Complex number arithmetic utilities for z-plane and frequency-domain DSP.
 */

export interface Complex {
  readonly re: number;
  readonly im: number;
}

export const ZERO: Complex = { re: 0, im: 0 };
export const ONE: Complex = { re: 1, im: 0 };

export function complex(re: number, im = 0): Complex {
  return { re, im };
}

export function fromPolar(r: number, theta: number): Complex {
  return {
    re: r * Math.cos(theta),
    im: r * Math.sin(theta),
  };
}

export function add(a: Complex, b: Complex): Complex {
  return { re: a.re + b.re, im: a.im + b.im };
}

export function sub(a: Complex, b: Complex): Complex {
  return { re: a.re - b.re, im: a.im - b.im };
}

export function mul(a: Complex, b: Complex): Complex {
  return {
    re: a.re * b.re - a.im * b.im,
    im: a.re * b.im + a.im * b.re,
  };
}

export function div(a: Complex, b: Complex): Complex {
  const denom = b.re * b.re + b.im * b.im;
  if (denom === 0) {
    return { re: Number.NaN, im: Number.NaN };
  }
  return {
    re: (a.re * b.re + a.im * b.im) / denom,
    im: (a.im * b.re - a.re * b.im) / denom,
  };
}

export function conj(a: Complex): Complex {
  return { re: a.re, im: -a.im };
}

export function abs(a: Complex): number {
  return Math.hypot(a.re, a.im);
}

export function absSq(a: Complex): number {
  return a.re * a.re + a.im * a.im;
}

export function arg(a: Complex): number {
  return Math.atan2(a.im, a.re);
}

export function scale(a: Complex, k: number): Complex {
  return { re: a.re * k, im: a.im * k };
}

export function expj(theta: number): Complex {
  return { re: Math.cos(theta), im: Math.sin(theta) };
}

export function reciprocal(a: Complex): Complex {
  return div(ONE, a);
}

export function isNearlyEqual(a: Complex, b: Complex, eps = 1e-9): boolean {
  return Math.abs(a.re - b.re) <= eps && Math.abs(a.im - b.im) <= eps;
}

export function formatComplex(a: Complex, digits = 3): string {
  const re = Math.abs(a.re) < 1e-10 ? 0 : a.re;
  const im = Math.abs(a.im) < 1e-10 ? 0 : a.im;
  if (im === 0) return re.toFixed(digits);
  const sign = im >= 0 ? '+' : '-';
  return `${re.toFixed(digits)} ${sign} ${Math.abs(im).toFixed(digits)}j`;
}
