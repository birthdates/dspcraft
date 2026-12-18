import { describe, expect, it } from 'vitest';
import { exportFilterCode } from '../src/dsp/codegen.js';
import { designFilter } from '../src/dsp/filter.js';

describe('multi-language code generator', () => {
  const filter = designFilter({
    topology: 'butterworth',
    kind: 'lowpass',
    sampleRate: 48000,
    cutoffHz: 4000,
    order: 4,
  });

  it('exports valid C header with SOS matrix', () => {
    const c = exportFilterCode(filter, 'c');
    expect(c).toContain('#ifndef DSPCRAFT_FILTER_H');
    expect(c).toContain('DSPCRAFT_SAMPLE_RATE 48000');
    expect(c).toContain('DSPCRAFT_SOS');
  });

  it('exports valid Rust const definitions', () => {
    const rs = exportFilterCode(filter, 'rust');
    expect(rs).toContain('pub const SAMPLE_RATE: f64 = 48000.0;');
    expect(rs).toContain('pub const SOS:');
  });

  it('exports valid Python SciPy sosfilt snippet', () => {
    const py = exportFilterCode(filter, 'python');
    expect(py).toContain('from scipy import signal');
    expect(py).toContain('signal.sosfilt(sos, x)');
  });

  it('exports valid TypeScript constants', () => {
    const ts = exportFilterCode(filter, 'typescript');
    expect(ts).toContain('export const SAMPLE_RATE = 48000;');
    expect(ts).toContain('export const SOS = [');
  });
});
