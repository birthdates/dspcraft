import React, { useMemo, useState } from 'react';
import type { FrequencyResponse } from '../dsp/index.js';

interface BodePlotProps {
  response: FrequencyResponse;
  sampleRate: number;
  cutoffHz?: number;
}

export const BodePlot: React.FC<BodePlotProps> = ({ response, sampleRate, cutoffHz }) => {
  const [hoverIdx, setHoverIdx] = useState<number | null>(null);
  const [mode, setMode] = useState<'phase' | 'group-delay'>('phase');

  const w = 720;
  const hMag = 170;
  const hPhase = 115;
  const padL = 52;
  const padR = 18;
  const padT = 14;
  const padB = 26;
  const plotW = w - padL - padR;

  const nyquist = sampleRate / 2;
  const minDb = -66;
  const maxDb = 12;

  const xOf = (f: number) => padL + (Math.min(nyquist, Math.max(0, f)) / nyquist) * plotW;
  const yMag = (db: number) =>
    padT + ((maxDb - Math.max(minDb, Math.min(maxDb, db))) / (maxDb - minDb)) * (hMag - padT - 12);

  const magPath = useMemo(() => {
    const pts: string[] = [];
    for (let i = 0; i < response.frequencies.length; i++) {
      const x = xOf(response.frequencies[i]).toFixed(1);
      const y = yMag(response.magnitudeDb[i]).toFixed(1);
      pts.push(`${i === 0 ? 'M' : 'L'}${x},${y}`);
    }
    return pts.join(' ');
  }, [response, nyquist]);

  const magAreaPath = useMemo(() => {
    const bottom = hMag - 12;
    return `${magPath} L${(padL + plotW).toFixed(1)},${bottom} L${padL},${bottom} Z`;
  }, [magPath]);

  const { secMin, secMax, secPath, secLabel } = useMemo(() => {
    const arr = mode === 'phase' ? response.unwrappedPhaseDeg : response.groupDelaySamples;
    let minV = Infinity;
    let maxV = -Infinity;
    for (let i = 0; i < arr.length; i++) {
      const v = Number.isFinite(arr[i]) ? arr[i] : 0;
      if (v < minV) minV = v;
      if (v > maxV) maxV = v;
    }
    if (Math.abs(maxV - minV) < 1e-3) {
      minV -= 1;
      maxV += 1;
    }
    const pts: string[] = [];
    for (let i = 0; i < arr.length; i++) {
      const v = Number.isFinite(arr[i]) ? Math.max(minV, Math.min(maxV, arr[i])) : minV;
      const x = xOf(response.frequencies[i]).toFixed(1);
      const y = (12 + ((maxV - v) / (maxV - minV)) * (hPhase - 12 - padB)).toFixed(1);
      pts.push(`${i === 0 ? 'M' : 'L'}${x},${y}`);
    }
    return {
      secMin: minV,
      secMax: maxV,
      secPath: pts.join(' '),
      secLabel: mode === 'phase' ? 'deg' : 'smp',
    };
  }, [response, mode, nyquist]);

  const handleMove = (e: React.MouseEvent<SVGSVGElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const relX = ((e.clientX - rect.left) / rect.width) * w;
    const t = Math.max(0, Math.min(1, (relX - padL) / plotW));
    setHoverIdx(Math.round(t * (response.frequencies.length - 1)));
  };

  const dbTicks = [12, 0, -3, -12, -24, -40, -60];
  const fTicks = [0, 0.25, 0.5, 0.75, 1].map((t) => Math.round(t * nyquist));

  const hoverFreq = hoverIdx !== null ? response.frequencies[hoverIdx] : null;
  const hoverDb = hoverIdx !== null ? response.magnitudeDb[hoverIdx] : null;
  const hoverSec =
    hoverIdx !== null
      ? mode === 'phase'
        ? response.unwrappedPhaseDeg[hoverIdx]
        : response.groupDelaySamples[hoverIdx]
      : null;

  return (
    <div className="panel">
      <div className="panel-header">
        <div>
          <h3>Frequency Response (Bode Plot)</h3>
          <span className="panel-sub">
            {hoverIdx !== null && hoverFreq !== null
              ? `${hoverFreq.toFixed(0)} Hz · ${hoverDb!.toFixed(2)} dB · ${hoverSec!.toFixed(1)} ${secLabel}`
              : 'Hover chart to inspect exact magnitude, phase & group delay'}
          </span>
        </div>
        <div className="segmented">
          <button
            className={mode === 'phase' ? 'active' : ''}
            onClick={() => setMode('phase')}
            type="button"
          >
            Phase
          </button>
          <button
            className={mode === 'group-delay' ? 'active' : ''}
            onClick={() => setMode('group-delay')}
            type="button"
          >
            Group Delay
          </button>
        </div>
      </div>

      <svg
        viewBox={`0 0 ${w} ${hMag + hPhase}`}
        className="chart-svg"
        onMouseMove={handleMove}
        onMouseLeave={() => setHoverIdx(null)}
      >
        <defs>
          <linearGradient id="magFill" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#38bdf8" stopOpacity="0.28" />
            <stop offset="100%" stopColor="#38bdf8" stopOpacity="0.01" />
          </linearGradient>
        </defs>

        {/* Magnitude grid */}
        {dbTicks.map((db) => {
          const y = yMag(db);
          return (
            <g key={db}>
              <line
                x1={padL}
                y1={y}
                x2={w - padR}
                y2={y}
                className={db === 0 ? 'grid-line-zero' : db === -3 ? 'grid-line-accent' : 'grid-line'}
              />
              <text x={padL - 8} y={y + 3.5} textAnchor="end" className="tick-label">
                {db}
              </text>
            </g>
          );
        })}

        {/* Frequency vertical lines */}
        {fTicks.map((f) => {
          const x = xOf(f);
          return (
            <line key={f} x1={x} y1={padT} x2={x} y2={hMag + hPhase - padB} className="grid-line" />
          );
        })}

        {/* Cutoff indicator */}
        {cutoffHz !== undefined && cutoffHz <= nyquist && (
          <line
            x1={xOf(cutoffHz)}
            y1={padT}
            x2={xOf(cutoffHz)}
            y2={hMag - 12}
            className="cutoff-line"
          />
        )}

        <path d={magAreaPath} fill="url(#magFill)" />
        <path d={magPath} className="mag-curve" />

        <text x={padL + 6} y={padT + 10} className="chart-tag">MAGNITUDE (dB)</text>

        {/* Phase / Group Delay subplot */}
        <g transform={`translate(0, ${hMag})`}>
          <line x1={padL} y1={12} x2={w - padR} y2={12} className="grid-line" />
          <line x1={padL} y1={hPhase - padB} x2={w - padR} y2={hPhase - padB} className="grid-line" />
          <text x={padL - 8} y={16} textAnchor="end" className="tick-label">
            {secMax.toFixed(0)}
          </text>
          <text x={padL - 8} y={hPhase - padB + 3} textAnchor="end" className="tick-label">
            {secMin.toFixed(0)}
          </text>
          <path d={secPath} className="phase-curve" />
          <text x={padL + 6} y={24} className="chart-tag-alt">
            {mode === 'phase' ? 'UNWRAPPED PHASE (°)' : 'GROUP DELAY (SAMPLES)'}
          </text>

          {fTicks.map((f) => (
            <text
              key={f}
              x={xOf(f)}
              y={hPhase - 8}
              textAnchor="middle"
              className="tick-label"
            >
              {f >= 1000 ? `${(f / 1000).toFixed(1)}k` : f}
            </text>
          ))}
        </g>

        {/* Hover crosshair */}
        {hoverIdx !== null && hoverFreq !== null && (
          <g>
            <line
              x1={xOf(hoverFreq)}
              y1={padT}
              x2={xOf(hoverFreq)}
              y2={hMag + hPhase - padB}
              className="crosshair"
            />
            <circle cx={xOf(hoverFreq)} cy={yMag(hoverDb!)} r={4} fill="#38bdf8" />
          </g>
        )}
      </svg>
    </div>
  );
};
