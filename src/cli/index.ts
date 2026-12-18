#!/usr/bin/env node
/**
 * dspcraft CLI — Digital Filter Design, Spectral Analysis & Code Generation.
 */

import { readFileSync } from 'node:fs';
import {
  applyFilter,
  computeFrequencyResponse,
  computeSignalStats,
  computeSpectrum,
  decodeWav,
  designFilter,
  exportFilterCode,
  generateMultiTone,
  type ExportLanguage,
  type FilterKind,
  type FilterTopology,
  type WindowType,
} from '../dsp/index.js';

function parseArgs(argv: string[]): { command: string; flags: Map<string, string> } {
  const command = argv[0] ?? 'help';
  const flags = new Map<string, string>();
  for (let i = 1; i < argv.length; i++) {
    const arg = argv[i];
    if (arg.startsWith('--')) {
      const key = arg.slice(2);
      const next = argv[i + 1];
      if (next && !next.startsWith('--')) {
        flags.set(key, next);
        i++;
      } else {
        flags.set(key, 'true');
      }
    }
  }
  return { command, flags };
}

function printHelp(): void {
  console.log(`dspcraft v1.0.0 — Interactive DSP & Digital Filter Workbench CLI

Usage:
  dspcraft design [options]     Design a digital filter and print summary + ASCII Bode plot
  dspcraft codegen [options]    Export filter coefficients (c | rust | python | typescript)
  dspcraft analyze <file.wav>   Analyze a 16-bit PCM WAV file (RMS, peak, peak frequency)
  dspcraft demo                 Run a synthetic multi-tone filtering benchmark demo

Filter options:
  --topology <butterworth|chebyshev1|fir-window|biquad-rbj>   (default: butterworth)
  --kind <lowpass|highpass|bandpass|bandstop|notch|peaking>   (default: lowpass)
  --fs <Hz>        Sample rate                                (default: 48000)
  --fc <Hz>        Cutoff / center frequency                  (default: 4000)
  --order <N>      Filter order or FIR tap count              (default: 4)
  --ripple <dB>    Chebyshev-I passband ripple                (default: 1.0)
  --q <val>        Quality factor for RBJ biquad              (default: 0.707)
  --window <type>  hann|hamming|blackman|blackman-harris      (default: blackman)
  --lang <lang>    c|rust|python|typescript                   (default: c)`);
}

function renderAsciiBode(frequencies: Float64Array, magDb: Float64Array): string {
  const width = 52;
  const rows = 10;
  const maxDb = 6;
  const minDb = -60;
  const grid = Array.from({ length: rows }, () => Array<string>(width).fill(' '));

  for (let x = 0; x < width; x++) {
    const idx = Math.floor((x / (width - 1)) * (magDb.length - 1));
    const db = Math.max(minDb, Math.min(maxDb, magDb[idx]));
    const y = Math.round(((maxDb - db) / (maxDb - minDb)) * (rows - 1));
    grid[y][x] = '█';
    for (let r = y + 1; r < rows; r++) {
      if (grid[r][x] === ' ') grid[r][x] = '·';
    }
  }

  const lines: string[] = [];
  for (let r = 0; r < rows; r++) {
    const dbVal = Math.round(maxDb - (r / (rows - 1)) * (maxDb - minDb));
    lines.push(`${String(dbVal).padStart(4)} dB │${grid[r].join('')}`);
  }
  lines.push(`        └${'─'.repeat(width)}`);
  const nyq = Math.round(frequencies[frequencies.length - 1]);
  lines.push(`         0 Hz${' '.repeat(Math.max(1, width - 16))}${nyq} Hz`);
  return lines.join('\n');
}

function buildFilterFromFlags(flags: Map<string, string>) {
  return designFilter({
    topology: (flags.get('topology') ?? 'butterworth') as FilterTopology,
    kind: (flags.get('kind') ?? 'lowpass') as FilterKind,
    sampleRate: Number(flags.get('fs') ?? 48000),
    cutoffHz: Number(flags.get('fc') ?? 4000),
    order: Number(flags.get('order') ?? 4),
    rippleDb: Number(flags.get('ripple') ?? 1.0),
    q: Number(flags.get('q') ?? Math.SQRT1_2),
    window: (flags.get('window') ?? 'blackman') as WindowType,
  });
}

function main(): void {
  const args = process.argv.slice(2);
  const { command, flags } = parseArgs(args);

  switch (command) {
    case 'design': {
      const filter = buildFilterFromFlags(flags);
      const resp = computeFrequencyResponse(filter, 256);
      console.log(`Filter:          ${filter.label}`);
      console.log(`Sample rate:     ${filter.sampleRate} Hz`);
      console.log(`Stable:          ${filter.stable ? 'YES' : 'NO'} (max |p| = ${filter.maxPoleRadius.toFixed(6)})`);
      console.log(`Poles / Zeros:   ${filter.poles.length} poles, ${filter.zeros.length} zeros`);
      console.log(`SOS sections:    ${filter.sections.length}`);
      console.log('');
      console.log(renderAsciiBode(resp.frequencies, resp.magnitudeDb));
      break;
    }

    case 'codegen': {
      const filter = buildFilterFromFlags(flags);
      const lang = (flags.get('lang') ?? 'c') as ExportLanguage;
      console.log(exportFilterCode(filter, lang));
      break;
    }

    case 'analyze': {
      const filePath = args[1];
      if (!filePath) {
        console.error('Error: missing WAV file path.');
        process.exit(1);
      }
      const bytes = readFileSync(filePath);
      const wav = decodeWav(new Uint8Array(bytes.buffer, bytes.byteOffset, bytes.byteLength));
      const stats = computeSignalStats(wav.samples);
      const spec = computeSpectrum(wav.samples, wav.sampleRate, { fftSize: 2048, window: 'hann' });
      console.log(`File:            ${filePath}`);
      console.log(`Sample rate:     ${wav.sampleRate} Hz (${wav.channels} ch, ${wav.samples.length} frames)`);
      console.log(`RMS:             ${stats.rms.toFixed(5)}`);
      console.log(`Peak:            ${stats.peak.toFixed(5)}`);
      console.log(`Crest factor:    ${stats.crestFactorDb.toFixed(2)} dB`);
      console.log(`Dominant peak:   ${spec.peakFrequency.toFixed(1)} Hz (${spec.peakDb.toFixed(1)} dB)`);
      break;
    }

    case 'demo': {
      const fs = 16000;
      const raw = generateMultiTone(
        fs,
        2048,
        [
          { frequencyHz: 600, amplitude: 0.7 },
          { frequencyHz: 4200, amplitude: 0.5 },
        ],
        0.04,
      );
      const filter = designFilter({
        topology: 'butterworth',
        kind: 'lowpass',
        sampleRate: fs,
        cutoffHz: 1500,
        order: 4,
      });
      const filtered = applyFilter(filter, raw);
      const sRaw = computeSpectrum(raw, fs, { fftSize: 2048 });
      const sFilt = computeSpectrum(filtered, fs, { fftSize: 2048 });
      const rawStats = computeSignalStats(raw);
      const filtStats = computeSignalStats(filtered);
      console.log(`dspcraft Demo — ${filter.label}`);
      console.log(`Input signal:    600 Hz + 4200 Hz + noise  | RMS=${rawStats.rms.toFixed(4)} | Peak=${sRaw.peakFrequency.toFixed(1)} Hz`);
      console.log(`Filtered signal: lowpass @ 1500 Hz         | RMS=${filtStats.rms.toFixed(4)} | Peak=${sFilt.peakFrequency.toFixed(1)} Hz`);
      console.log(`Stability:       max |p| = ${filter.maxPoleRadius.toFixed(5)} (stable=${filter.stable})`);
      break;
    }

    default:
      printHelp();
  }
}

main();
