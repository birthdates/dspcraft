import React, { useRef, useState } from 'react';
import { abs, type Complex } from '../dsp/index.js';

interface PoleZeroPlotProps {
  poles: Complex[];
  zeros: Complex[];
  editable: boolean;
  onUpdate?: (poles: Complex[], zeros: Complex[]) => void;
}

type DragTarget = {
  kind: 'pole' | 'zero';
  index: number;
};

export const PoleZeroPlot: React.FC<PoleZeroPlotProps> = ({
  poles,
  zeros,
  editable,
  onUpdate,
}) => {
  const svgRef = useRef<SVGSVGElement | null>(null);
  const [dragging, setDragging] = useState<DragTarget | null>(null);
  const [hovered, setHovered] = useState<string | null>(null);

  const size = 280;
  const cx = size / 2;
  const cy = size / 2;
  const radius = 102; // 1.0 in z-plane

  const toSvg = (c: Complex) => ({
    x: cx + c.re * radius,
    y: cy - c.im * radius,
  });

  const fromEvent = (e: React.PointerEvent<SVGSVGElement>): Complex => {
    const rect = svgRef.current!.getBoundingClientRect();
    const x = ((e.clientX - rect.left) / rect.width) * size;
    const y = ((e.clientY - rect.top) / rect.height) * size;
    const re = Math.max(-1.28, Math.min(1.28, (x - cx) / radius));
    const im = Math.max(-1.28, Math.min(1.28, -(y - cy) / radius));
    return { re, im: Math.abs(im) < 0.03 ? 0 : im };
  };

  const handlePointerMove = (e: React.PointerEvent<SVGSVGElement>) => {
    if (!dragging || !editable || !onUpdate) return;
    const nextPos = fromEvent(e);
    const list = dragging.kind === 'pole' ? [...poles] : [...zeros];
    const prev = list[dragging.index];
    if (!prev) return;

    // Move paired conjugate simultaneously to keep real-valued filter coefficients
    let partnerIdx = -1;
    if (Math.abs(prev.im) > 1e-4) {
      for (let i = 0; i < list.length; i++) {
        if (i === dragging.index) continue;
        if (Math.abs(list[i].re - prev.re) < 1e-3 && Math.abs(list[i].im + prev.im) < 1e-3) {
          partnerIdx = i;
          break;
        }
      }
    }

    list[dragging.index] = nextPos;
    if (partnerIdx >= 0) {
      list[partnerIdx] = { re: nextPos.re, im: -nextPos.im };
    }

    if (dragging.kind === 'pole') onUpdate(list, zeros);
    else onUpdate(poles, list);
  };

  const handlePointerUp = () => {
    setDragging(null);
  };

  return (
    <div className="panel pz-panel">
      <div className="panel-header">
        <div>
          <h3>Z-Plane Pole-Zero Map</h3>
          <span className="panel-sub">
            {editable ? 'Drag × poles or ○ zeros (conjugate locked)' : 'Enable Custom P/Z to drag'}
          </span>
        </div>
        {hovered && <code className="badge-coord">{hovered}</code>}
      </div>

      <svg
        ref={svgRef}
        viewBox={`0 0 ${size} ${size}`}
        className={`pz-svg ${editable ? 'is-editable' : ''}`}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerLeave={handlePointerUp}
      >
        {/* Subtle concentric rings */}
        <circle cx={cx} cy={cy} r={radius * 0.5} className="pz-grid-ring" />
        <circle cx={cx} cy={cy} r={radius} className="pz-unit-circle" />

        {/* Axes */}
        <line x1={12} y1={cy} x2={size - 12} y2={cy} className="pz-axis" />
        <line x1={cx} y1={12} x2={cx} y2={size - 12} className="pz-axis" />

        {/* Labels */}
        <text x={size - 22} y={cy - 6} className="pz-label">Re</text>
        <text x={cx + 6} y={20} className="pz-label">Im</text>
        <text x={cx + radius + 5} y={cy + 14} className="pz-label-dim">1</text>
        <text x={cx - radius - 14} y={cy + 14} className="pz-label-dim">-1</text>

        {/* Zeros */}
        {zeros.map((z, idx) => {
          const p = toSvg(z);
          return (
            <g
              key={`z-${idx}`}
              className={editable ? 'pz-handle' : ''}
              onPointerDown={(e) => {
                if (!editable) return;
                (e.target as Element).setPointerCapture?.(e.pointerId);
                setDragging({ kind: 'zero', index: idx });
              }}
              onPointerEnter={() =>
                setHovered(`z=${z.re.toFixed(2)}${z.im >= 0 ? '+' : ''}${z.im.toFixed(2)}j |z|=${abs(z).toFixed(2)}`)
              }
              onPointerLeave={() => setHovered(null)}
            >
              <circle cx={p.x} cy={p.y} r={9} fill="transparent" />
              <circle cx={p.x} cy={p.y} r={5.5} className="pz-zero" />
            </g>
          );
        })}

        {/* Poles */}
        {poles.map((pole, idx) => {
          const p = toSvg(pole);
          const unstable = abs(pole) >= 1;
          return (
            <g
              key={`p-${idx}`}
              className={editable ? 'pz-handle' : ''}
              onPointerDown={(e) => {
                if (!editable) return;
                (e.target as Element).setPointerCapture?.(e.pointerId);
                setDragging({ kind: 'pole', index: idx });
              }}
              onPointerEnter={() =>
                setHovered(
                  `p=${pole.re.toFixed(2)}${pole.im >= 0 ? '+' : ''}${pole.im.toFixed(2)}j |p|=${abs(pole).toFixed(2)}`,
                )
              }
              onPointerLeave={() => setHovered(null)}
            >
              <circle cx={p.x} cy={p.y} r={10} fill="transparent" />
              <line
                x1={p.x - 5}
                y1={p.y - 5}
                x2={p.x + 5}
                y2={p.y + 5}
                className={unstable ? 'pz-pole unstable' : 'pz-pole'}
              />
              <line
                x1={p.x + 5}
                y1={p.y - 5}
                x2={p.x - 5}
                y2={p.y + 5}
                className={unstable ? 'pz-pole unstable' : 'pz-pole'}
              />
            </g>
          );
        })}
      </svg>

      <div className="pz-legend">
        <span><span className="dot pole" /> Poles ({poles.length})</span>
        <span><span className="dot zero" /> Zeros ({zeros.length})</span>
        <span className="muted">Unit circle |z|=1</span>
      </div>
    </div>
  );
};
