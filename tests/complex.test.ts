import { describe, expect, it } from 'vitest';
import {
  abs,
  absSq,
  add,
  arg,
  complex,
  conj,
  div,
  expj,
  formatComplex,
  fromPolar,
  isNearlyEqual,
  mul,
  reciprocal,
  scale,
  sub,
} from '../src/dsp/complex.js';

describe('complex arithmetic', () => {
  it('performs basic add, sub, mul, div operations', () => {
    const a = complex(3, 4);
    const b = complex(1, -2);
    expect(isNearlyEqual(add(a, b), complex(4, 2))).toBe(true);
    expect(isNearlyEqual(sub(a, b), complex(2, 6))).toBe(true);
    expect(isNearlyEqual(mul(a, b), complex(11, -2))).toBe(true);
    expect(isNearlyEqual(div(a, b), complex(-1, 2))).toBe(true);
  });

  it('handles division by zero cleanly with NaN', () => {
    const res = div(complex(1, 1), complex(0, 0));
    expect(Number.isNaN(res.re)).toBe(true);
    expect(Number.isNaN(res.im)).toBe(true);
  });

  it('computes polar, magnitude, phase, conjugate, and reciprocal', () => {
    const z = fromPolar(2, Math.PI / 3);
    expect(abs(z)).toBeCloseTo(2, 10);
    expect(absSq(z)).toBeCloseTo(4, 10);
    expect(arg(z)).toBeCloseTo(Math.PI / 3, 10);
    expect(isNearlyEqual(conj(z), complex(z.re, -z.im))).toBe(true);
    expect(isNearlyEqual(mul(z, reciprocal(z)), complex(1, 0))).toBe(true);
    expect(isNearlyEqual(expj(Math.PI / 2), complex(0, 1))).toBe(true);
    expect(isNearlyEqual(scale(complex(2, -3), 4), complex(8, -12))).toBe(true);
  });

  it('formats complex numbers readably', () => {
    expect(formatComplex(complex(1.2345, 0))).toBe('1.234');
    expect(formatComplex(complex(1, 2))).toBe('1.000 + 2.000j');
    expect(formatComplex(complex(1, -2))).toBe('1.000 - 2.000j');
  });
});
