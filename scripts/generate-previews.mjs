import { writeFileSync } from 'node:fs';
import {
  applyFilter,
  computeFrequencyResponse,
  computeSpectrum,
  designFilter,
  generateMultiTone,
} from '../dist-cli/dsp/index.js';

const fs = 16000;
const filter = designFilter({
  topology: 'chebyshev1',
  kind: 'lowpass',
  sampleRate: fs,
  cutoffHz: 2200,
  order: 4,
  rippleDb: 1.2,
});
const bw = designFilter({
  topology: 'butterworth',
  kind: 'lowpass',
  sampleRate: fs,
  cutoffHz: 2200,
  order: 4,
});
const rCheby = computeFrequencyResponse(filter, 320);
const rBw = computeFrequencyResponse(bw, 320);

// 1. Generate Bode & Pole-Zero comparison SVG
const w = 960;
const h = 360;
const padL = 58;
const padT = 56;
const plotW = 540;
const plotH = 250;
const minDb = -66;
const maxDb = 8;

const xOf = (f) => padL + (f / (fs / 2)) * plotW;
const yOf = (db) => padT + ((maxDb - Math.max(minDb, Math.min(maxDb, db))) / (maxDb - minDb)) * plotH;

const pathFrom = (resp) =>
  Array.from(resp.frequencies)
    .map((f, i) => `${i === 0 ? 'M' : 'L'}${xOf(f).toFixed(1)},${yOf(resp.magnitudeDb[i]).toFixed(1)}`)
    .join(' ');

const chebyPath = pathFrom(rCheby);
const bwPath = pathFrom(rBw);

const cx = 775;
const cy = 190;
const rUnit = 104;

const pzElements = [
  ...filter.zeros.map(
    (z) =>
      `<circle cx="${(cx + z.re * rUnit).toFixed(1)}" cy="${(cy - z.im * rUnit).toFixed(1)}" r="5.5" fill="#0d1424" stroke="#38bdf8" stroke-width="2.2"/>`,
  ),
  ...filter.poles.map((p) => {
    const px = cx + p.re * rUnit;
    const py = cy - p.im * rUnit;
    return `<g stroke="#f43f5e" stroke-width="2.4" stroke-linecap="round"><line x1="${(px - 5).toFixed(1)}" y1="${(py - 5).toFixed(1)}" x2="${(px + 5).toFixed(1)}" y2="${(py + 5).toFixed(1)}"/><line x1="${(px + 5).toFixed(1)}" y1="${(py - 5).toFixed(1)}" x2="${(px - 5).toFixed(1)}" y2="${(py + 5).toFixed(1)}"/></g>`;
  }),
].join('\n  ');

const gridLines = [0, -3, -12, -24, -40, -60]
  .map(
    (db) =>
      `<line x1="${padL}" y1="${yOf(db).toFixed(1)}" x2="${padL + plotW}" y2="${yOf(db).toFixed(1)}" stroke="${db === 0 ? '#334155' : '#18233a'}" stroke-width="1"/>` +
      `<text x="${padL - 8}" y="${(yOf(db) + 4).toFixed(1)}" text-anchor="end" fill="#64748b" font-size="11" font-family="ui-monospace,monospace">${db} dB</text>`,
  )
  .join('\n  ');

const fLabels = [0, 2000, 4000, 6000, 8000]
  .map(
    (f) =>
      `<line x1="${xOf(f).toFixed(1)}" y1="${padT}" x2="${xOf(f).toFixed(1)}" y2="${padT + plotH}" stroke="#18233a" stroke-width="1"/>` +
      `<text x="${xOf(f).toFixed(1)}" y="${padT + plotH + 18}" text-anchor="middle" fill="#64748b" font-size="11" font-family="ui-monospace,monospace">${f / 1000} kHz</text>`,
  )
  .join('\n  ');

const bodeSvg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}" width="${w}" height="${h}">
  <rect width="${w}" height="${h}" rx="14" fill="#070b14"/>
  <rect x="16" y="16" width="600" height="328" rx="10" fill="#0d1424" stroke="#1e293b"/>
  <rect x="632" y="16" width="312" height="328" rx="10" fill="#0d1424" stroke="#1e293b"/>
  <text x="34" y="42" fill="#e2e8f0" font-size="15" font-weight="600" font-family="system-ui,sans-serif">Magnitude Response — Butterworth vs Chebyshev-I (Order 4, fc = 2.2 kHz)</text>
  <text x="650" y="42" fill="#e2e8f0" font-size="15" font-weight="600" font-family="system-ui,sans-serif">Z-Plane Pole-Zero Map</text>
  ${gridLines}
  ${fLabels}
  <line x1="${xOf(2200).toFixed(1)}" y1="${padT}" x2="${xOf(2200).toFixed(1)}" y2="${padT + plotH}" stroke="#f59e0b" stroke-dasharray="4 3" opacity="0.75"/>
  <path d="${bwPath}" fill="none" stroke="#34d399" stroke-width="2.2"/>
  <path d="${chebyPath}" fill="none" stroke="#38bdf8" stroke-width="2.4"/>
  <text x="415" y="76" fill="#38bdf8" font-size="11" font-family="ui-monospace,monospace">— Chebyshev-I (1.2 dB)</text>
  <text x="415" y="94" fill="#34d399" font-size="11" font-family="ui-monospace,monospace">— Butterworth</text>
  <circle cx="${cx}" cy="${cy}" r="${rUnit * 0.5}" fill="none" stroke="#1b2842" stroke-dasharray="3 3"/>
  <circle cx="${cx}" cy="${cy}" r="${rUnit}" fill="rgba(56,189,248,0.04)" stroke="#334155" stroke-width="1.4"/>
  <line x1="${cx - 125}" y1="${cy}" x2="${cx + 125}" y2="${cy}" stroke="#24334f"/>
  <line x1="${cx}" y1="${cy - 125}" x2="${cx}" y2="${cy + 125}" stroke="#24334f"/>
  ${pzElements}
  <text x="${cx}" y="330" text-anchor="middle" fill="#8496b0" font-size="11" font-family="ui-monospace,monospace">max |p| = ${filter.maxPoleRadius.toFixed(4)} (STABLE)</text>
</svg>`;

writeFileSync(new URL('../examples/preview-bode-pz.svg', import.meta.url), bodeSvg);

// 2. Generate FFT Spectrum Before/After filtering SVG
const raw = generateMultiTone(
  fs,
  1024,
  [
    { frequencyHz: 600, amplitude: 0.7 },
    { frequencyHz: 3400, amplitude: 0.5 },
    { frequencyHz: 5600, amplitude: 0.4 },
  ],
  0.03,
);
const filtered = applyFilter(filter, raw);
const sRaw = computeSpectrum(raw, fs, { fftSize: 1024, window: 'hann', floorDb: -90 });
const sFilt = computeSpectrum(filtered, fs, { fftSize: 1024, window: 'hann', floorDb: -90 });

const sw = 960;
const sh = 270;
const spW = sw - 90;
const spH = sh - 86;
const sx = (f) => 58 + (f / (fs / 2)) * spW;
const sy = (db) => 48 + ((6 - Math.max(-90, Math.min(6, db))) / 96) * spH;
const specPath = (s) =>
  Array.from(s.frequencies)
    .map((f, i) => `${i === 0 ? 'M' : 'L'}${sx(f).toFixed(1)},${sy(s.magnitudesDb[i]).toFixed(1)}`)
    .join(' ');

const specSvg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${sw} ${sh}" width="${sw}" height="${sh}">
  <rect width="${sw}" height="${sh}" rx="14" fill="#070b14"/>
  <rect x="16" y="16" width="${sw - 32}" height="${sh - 32}" rx="10" fill="#0d1424" stroke="#1e293b"/>
  <text x="34" y="39" fill="#e2e8f0" font-size="15" font-weight="600" font-family="system-ui,sans-serif">FFT Spectrum — Multi-Tone Filtering (600 Hz + 3.4 kHz + 5.6 kHz → LP @ 2.2 kHz)</text>
  ${[0, -20, -40, -60, -80]
    .map(
      (db) =>
        `<line x1="58" y1="${sy(db).toFixed(1)}" x2="${58 + spW}" y2="${sy(db).toFixed(1)}" stroke="#18233a"/>` +
        `<text x="50" y="${(sy(db) + 4).toFixed(1)}" text-anchor="end" fill="#64748b" font-size="10.5" font-family="ui-monospace,monospace">${db}</text>`,
    )
    .join('\n  ')}
  <path d="${specPath(sRaw)}" fill="none" stroke="#94a3b8" stroke-width="1.4" opacity="0.65"/>
  <path d="${specPath(sFilt)}" fill="none" stroke="#34d399" stroke-width="2.0"/>
  <text x="720" y="39" fill="#94a3b8" font-size="11" font-family="ui-monospace,monospace">— Raw</text>
  <text x="780" y="39" fill="#34d399" font-size="11" font-family="ui-monospace,monospace">— Filtered</text>
  ${[0, 2000, 4000, 6000, 8000]
    .map(
      (f) =>
        `<text x="${sx(f).toFixed(1)}" y="${sh - 22}" text-anchor="middle" fill="#64748b" font-size="11" font-family="ui-monospace,monospace">${f / 1000} kHz</text>`,
    )
    .join('\n  ')}
</svg>`;

writeFileSync(new URL('../examples/preview-spectrum.svg', import.meta.url), specSvg);
console.log('Generated examples/preview-bode-pz.svg and examples/preview-spectrum.svg');
