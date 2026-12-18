import React, { useState } from 'react';
import { impulseResponse, stepResponse, type DigitalFilter } from '../dsp/index.js';

interface ResponseViewProps {
  filter: DigitalFilter;
}

export const ResponseView: React.FC<ResponseViewProps> = ({ filter }) => {
  const [kind, setKind] = useState<'impulse' | 'step'>('impulse');
  const len = 80;
  const samples = kind === 'impulse' ? impulseResponse(filter, len) : stepResponse(filter, len);

  let minV = Infinity;
  let maxV = -Infinity;
  for (let i = 0; i < samples.length; i++) {
    const v = Number.isFinite(samples[i]) ? Math.max(-5, Math.min(5, samples[i])) : 0;
    if (v < minV) minV = v;
    if (v > maxV) maxV = v;
  }
  minV = Math.min(minV, 0);
  maxV = Math.max(maxV, 0.25);
  const span = Math.max(0.1, maxV - minV);

  const w = 280;
  const h = 160;
  const padL = 34;
  const padR = 10;
  const padT = 12;
  const padB = 20;
  const plotW = w - padL - padR;
  const plotH = h - padT - padB;

  const yOf = (v: number) => padT + ((maxV - Math.max(minV, Math.min(maxV, v))) / span) * plotH;
  const y0 = yOf(0);

  return (
    <div className="panel">
      <div className="panel-header">
        <div>
          <h3>Time Response</h3>
          <span className="panel-sub">{kind === 'impulse' ? 'h[n] unit impulse' : 's[n] unit step'}</span>
        </div>
        <div className="segmented">
          <button type="button" className={kind === 'impulse' ? 'active' : ''} onClick={() => setKind('impulse')}>
            Impulse
          </button>
          <button type="button" className={kind === 'step' ? 'active' : ''} onClick={() => setKind('step')}>
            Step
          </button>
        </div>
      </div>

      <svg viewBox={`0 0 ${w} ${h}`} className="chart-svg">
        <line x1={padL} y1={y0} x2={w - padR} y2={y0} className="grid-line-zero" />
        <text x={padL - 5} y={padT + 4} textAnchor="end" className="tick-label">{maxV.toFixed(2)}</text>
        <text x={padL - 5} y={h - padB} textAnchor="end" className="tick-label">{minV.toFixed(2)}</text>

        {kind === 'impulse' ? (
          Array.from(samples).map((v, i) => {
            const x = padL + (i / (len - 1)) * plotW;
            const y = yOf(Number.isFinite(v) ? v : 0);
            return (
              <g key={i}>
                <line x1={x} y1={y0} x2={x} y2={y} stroke="#38bdf8" strokeWidth={1.3} opacity={0.85} />
                {i % 2 === 0 && <circle cx={x} cy={y} r={1.6} fill="#7dd3fc" />}
              </g>
            );
          })
        ) : (
          <path
            d={Array.from(samples)
              .map((v, i) => {
                const x = padL + (i / (len - 1)) * plotW;
                const y = yOf(Number.isFinite(v) ? v : 0);
                return `${i === 0 ? 'M' : 'L'}${x.toFixed(1)},${y.toFixed(1)}`;
              })
              .join(' ')}
            className="mag-curve"
          />
        )}
        <text x={padL} y={h - 5} className="tick-label">0</text>
        <text x={w - padR} y={h - 5} textAnchor="end" className="tick-label">{len} samples</text>
      </svg>
    </div>
  );
};
