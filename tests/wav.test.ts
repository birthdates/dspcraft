import { describe, expect, it } from 'vitest';
import { generateWaveform } from '../src/dsp/signal.js';
import { decodeWav, encodeWav } from '../src/dsp/wav.js';

describe('WAV encoder/decoder', () => {
  it('round-trips 16-bit PCM mono audio accurately', () => {
    const fs = 16000;
    const orig = generateWaveform('sine', fs, 1024, 440, 0.75);
    const bytes = encodeWav(orig, fs);
    expect(bytes.byteLength).toBe(44 + 1024 * 2);

    const decoded = decodeWav(bytes);
    expect(decoded.sampleRate).toBe(fs);
    expect(decoded.channels).toBe(1);
    expect(decoded.samples.length).toBe(1024);

    for (let i = 0; i < orig.length; i++) {
      expect(Math.abs(decoded.samples[i] - orig[i])).toBeLessThan(0.001);
    }
  });

  it('rejects invalid WAV buffers', () => {
    expect(() => decodeWav(new Uint8Array(10))).toThrow();
    expect(() => decodeWav(new Uint8Array(64))).toThrow(/RIFF\/WAVE/);
  });
});
