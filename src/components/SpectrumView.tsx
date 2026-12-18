import React, { useEffect, useMemo, useRef, useState } from 'react';
import { computeSpectrum, computeStft, type WindowType } from '../dsp/index.js';

interface SpectrumViewProps {
  rawSignal: Float64Array;
  filteredSignal: Float64Array;
  sampleRate: number;
  windowType: WindowType;
}

export const SpectrumView: React.FC<SpectrumViewProps> = ({
  rawSignal,
  filteredSignal,
  sampleRate,
  windowType,
}) => {
  const [tab, setTab] = useState<'spectrum' | 'waveform' | 'spectrogram'>('spectrum');
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  const rawSpec = useMemo(
    () => computeSpectrum(rawSignal, sampleRate, { fftSize: 1024, window: windowType, floorDb: -90 }),
    [rawSignal, sampleRate, windowType],
  );
  const filtSpec = useMemo(
    () => computeSpectrum(filteredSignal, sampleRate, { fftSize: 1024, window: windowType, floorDb: -90 }),
    [filteredSignal, sampleRate, windowType],
  );

  const stft = useMemo(
    () =>
      tab === 'spectrogram'
        ? computeStft(filteredSignal, sampleRate, { fftSize: 128, hopSize: 16, window: windowType, floorDb: -80 })
        : null,
    [tab, filteredSignal, sampleRate, windowType],
  );

  useEffect(() => {
    if (tab !== 'spectrogram' || !stft || !canvasRef.current) return;
    const canvas = canvasRef.current;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const w = canvas.width;
    const h = canvas.height;
    ctx.clearRect(0, 0, w, h);
    const numFrames = stft.frames.length;
    const numBins = stft.frequencies.length;
    if (numFrames === 0 || numBins === 0) return;

    const cellW = w / numFrames;
    const cellH = h / numBins;

    for (let t = 0; t < numFrames; t++) {
      const frame = stft.frames[t];
      for (let b = 0; b < numBins; b++) {
        const norm = Math.max(0, Math.min(1, (frame[b] + 80) / 74));
        // Plasma-inspired color ramp
        const r = Math.round(15 + 240 * Math.pow(norm, 1.35));
        const g = Math.round(18 + 205 * Math.pow(norm, 2.2));
        const bl = Math.round(52 + 185 * Math.sin(norm * Math.PI * 0.92));
        ctx.fillStyle = `rgb(${r},${g},${bl})`;
        ctx.fillRect(Math.floor(t * cellW), Math.floor(h - (b + 1) * cellH), Math.ceil(cellW) + 1, Math.ceil(cellH) + 1);
      }
    }
  }, [tab, stft]);

  const w = 720;
  const h = 210;
  const padL = 50;
  const padR = 16;
  const padT = 16;
  const padB = 28;
  const plotW = w - padL - padR;
  const plotH = h - padT - padB;

  const specPath = (db: Float64Array) => {
    const pts: string[] = [];
    for (let i = 0; i < db.length; i++) {
      const x = padL + (i / (db.length - 1)) * plotW;
      const clamped = Math.max(-90, Math.min(6, db[i]));
      const y = padT + ((6 - clamped) / 96) * plotH;
      pts.push(`${i === 0 ? 'M' : 'L'}${x.toFixed(1)},${y.toFixed(1)}`);
    }
    return pts.join(' ');
  };

  const wavePath = (sig: Float64Array) => {
    const displayLen = Math.min(256, sig.length);
    const pts: string[] = [];
    for (let i = 0; i < displayLen; i++) {
      const x = padL + (i / (displayLen - 1)) * plotW;
      const clamped = Math.max(-1.5, Math.min(1.5, sig[i]));
      const y = padT + ((1.5 - clamped) / 3) * plotH;
      pts.push(`${i === 0 ? 'M' : 'L'}${x.toFixed(1)},${y.toFixed(1)}`);
    }
    return pts.join(' ');
  };

  return (
    <div className="panel">
      <div className="panel-header">
        <div>
          <h3>Signal Analysis</h3>
          <span className="panel-sub">
            Raw peak {rawSpec.peakFrequency.toFixed(0)} Hz ({rawSpec.peakDb.toFixed(1)} dB) → Filtered peak{' '}
            {filtSpec.peakFrequency.toFixed(0)} Hz ({filtSpec.peakDb.toFixed(1)} dB)
          </span>
        </div>
        <div className="segmented">
          <button type="button" className={tab === 'spectrum' ? 'active' : ''} onClick={() => setTab('spectrum')}>
            FFT Spectrum
          </button>
          <button type="button" className={tab === 'waveform' ? 'active' : ''} onClick={() => setTab('waveform')}>
            Waveform
          </button>
          <button type="button" className={tab === 'spectrogram' ? 'active' : ''} onClick={() => setTab('spectrogram')}>
            STFT Spectrogram
          </button>
        </div>
      </div>

      {tab === 'spectrogram' ? (
        <div className="spectrogram-wrap">
          <canvas ref={canvasRef} width={720} height={210} className="spectrogram-canvas" />
          <div className="spec-axis-labels">
            <span>0 s</span>
            <span>{(filteredSignal.length / sampleRate).toFixed(3)} s · STFT ({windowType})</span>
          </div>
        </div>
      ) : (
        <svg viewBox={`0 0 ${w} ${h}`} className="chart-svg">
          {[0, 0.25, 0.5, 0.75, 1].map((t) => {
            const y = padT + t * plotH;
            const label =
              tab === 'spectrum'
                ? `${Math.round(6 - t * 96)}`
                : `${(1.5 - t * 3).toFixed(1)}`;
            return (
              <g key={t}>
                <line x1={padL} y1={y} x2={w - padR} y2={y} className="grid-line" />
                <text x={padL - 8} y={y + 3.5} textAnchor="end" className="tick-label">
                  {label}
                </text>
              </g>
            );
          })}

          {tab === 'spectrum' ? (
            <>
              <path d={specPath(rawSpec.magnitudesDb)} className="raw-curve" />
              <path d={specPath(filtSpec.magnitudesDb)} className="filt-curve" />
              {[0, 0.25, 0.5, 0.75, 1].map((t) => (
                <text
                  key={t}
                  x={padL + t * plotW}
                  y={h - 8}
                  textAnchor="middle"
                  className="tick-label"
                >
                  {((t * sampleRate) / 2000).toFixed(1)}k
                </text>
              ))}
            </>
          ) : (
            <>
              <path d={wavePath(rawSignal)} className="raw-curve" />
              <path d={wavePath(filteredSignal)} className="filt-curve" />
              <text x={padL} y={h - 8} className="tick-label">0 samples</text>
              <text x={w - padR} y={h - 8} textAnchor="end" className="tick-label">
                {Math.min(256, rawSignal.length)} samples
              </text>
            </>
          )}
        </svg>
      )}

      <div className="pz-legend">
        <span><span className="dot raw" /> Input signal</span>
        <span><span className="dot filt" /> Filtered output</span>
      </div>
    </div>
  );
};
