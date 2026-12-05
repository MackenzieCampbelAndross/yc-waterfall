import React, { useMemo, useState } from 'react';
import { BootstrappedCurvePoint } from '../engine/fixedIncome';

interface YieldCurveChartProps {
  points: BootstrappedCurvePoint[];
}

export const YieldCurveChart: React.FC<YieldCurveChartProps> = ({ points }) => {
  const [showForward, setShowForward] = useState<boolean>(true);
  const [hoverIdx, setHoverIdx] = useState<number | null>(null);

  const width = 820;
  const height = 340;
  const pad = { top: 24, right: 28, bottom: 42, left: 56 };
  const plotW = width - pad.left - pad.right;
  const plotH = height - pad.top - pad.bottom;

  const { minY, maxY, yTicks, xTicks } = useMemo(() => {
    if (points.length === 0) {
      return { minY: 0, maxY: 6, yTicks: [0, 2, 4, 6], xTicks: [0.5, 5, 10, 20, 30] };
    }
    const vals: number[] = [];
    for (const p of points) {
      vals.push(p.parYield, p.zeroRate);
      if (showForward) vals.push(p.forwardRate);
    }
    const rawMin = Math.min(...vals);
    const rawMax = Math.max(...vals);
    const span = Math.max(0.5, rawMax - rawMin);
    const lo = Math.floor((rawMin - span * 0.15) * 4) / 4;
    const hi = Math.ceil((rawMax + span * 0.15) * 4) / 4;

    const ticks: number[] = [];
    const step = (hi - lo) / 4;
    for (let i = 0; i <= 4; i++) {
      ticks.push(lo + i * step);
    }
    return {
      minY: lo,
      maxY: hi,
      yTicks: ticks,
      xTicks: [0.5, 2, 5, 10, 15, 20, 25, 30],
    };
  }, [points, showForward]);

  const maxTenor = points.length > 0 ? points[points.length - 1]!.tenor : 30;
  const toX = (tenor: number) => pad.left + (tenor / maxTenor) * plotW;
  const toY = (rate: number) =>
    pad.top + plotH - ((rate - minY) / Math.max(0.01, maxY - minY)) * plotH;

  const buildPath = (accessor: (p: BootstrappedCurvePoint) => number) =>
    points
      .map((p, i) => `${i === 0 ? 'M' : 'L'} ${toX(p.tenor).toFixed(2)} ${toY(accessor(p)).toFixed(2)}`)
      .join(' ');

  const parPath = useMemo(() => buildPath((p) => p.parYield), [points, minY, maxY]);
  const zeroPath = useMemo(() => buildPath((p) => p.zeroRate), [points, minY, maxY]);
  const fwdPath = useMemo(() => buildPath((p) => p.forwardRate), [points, minY, maxY]);

  const hovered = hoverIdx !== null ? points[hoverIdx] : null;

  return (
    <div className="rounded-xl border border-slate-800 bg-[#0f1522] p-4">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h3 className="text-sm font-semibold text-slate-100">
            Zero-Coupon Spot vs. Par Yield Curve
          </h3>
          <p className="text-xs text-slate-400">
            Semi-annual bootstrapped spot rates &amp; implied 6M forward curve
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-4 text-xs">
          <span className="inline-flex items-center gap-1.5 text-slate-300">
            <span className="h-2.5 w-2.5 rounded-full bg-emerald-400" />
            Par Yield
          </span>
          <span className="inline-flex items-center gap-1.5 text-slate-300">
            <span className="h-2.5 w-2.5 rounded-full bg-sky-400" />
            Zero Spot Rate
          </span>
          <label className="inline-flex cursor-pointer items-center gap-1.5 text-slate-300">
            <input
              type="checkbox"
              checked={showForward}
              onChange={(e) => setShowForward(e.target.checked)}
              className="accent-amber-400"
            />
            <span className="h-0.5 w-3 border-t-2 border-dashed border-amber-400" />
            6M Forward
          </label>
        </div>
      </div>

      <div className="relative">
        <svg
          viewBox={`0 0 ${width} ${height}`}
          className="w-full select-none"
          onMouseLeave={() => setHoverIdx(null)}
          onMouseMove={(e) => {
            if (points.length === 0) return;
            const rect = e.currentTarget.getBoundingClientRect();
            const relX = ((e.clientX - rect.left) / rect.width) * width;
            const tenorGuess = ((relX - pad.left) / plotW) * maxTenor;
            let bestIdx = 0;
            let bestDist = Infinity;
            for (let i = 0; i < points.length; i++) {
              const d = Math.abs(points[i]!.tenor - tenorGuess);
              if (d < bestDist) {
                bestDist = d;
                bestIdx = i;
              }
            }
            setHoverIdx(bestIdx);
          }}
        >
          {/* Horizontal gridlines */}
          {yTicks.map((tick, idx) => {
            const y = toY(tick);
            return (
              <g key={idx}>
                <line
                  x1={pad.left}
                  y1={y}
                  x2={width - pad.right}
                  y2={y}
                  stroke="#1e293b"
                  strokeDasharray="3 3"
                />
                <text
                  x={pad.left - 10}
                  y={y + 4}
                  textAnchor="end"
                  fill="#64748b"
                  fontSize="11"
                  fontFamily="JetBrains Mono, monospace"
                >
                  {tick.toFixed(2)}%
                </text>
              </g>
            );
          })}

          {/* Vertical tenor ticks */}
          {xTicks
            .filter((t) => t <= maxTenor)
            .map((t) => {
              const x = toX(t);
              return (
                <g key={t}>
                  <line
                    x1={x}
                    y1={pad.top}
                    x2={x}
                    y2={height - pad.bottom}
                    stroke="#172033"
                  />
                  <text
                    x={x}
                    y={height - pad.bottom + 18}
                    textAnchor="middle"
                    fill="#64748b"
                    fontSize="11"
                    fontFamily="JetBrains Mono, monospace"
                  >
                    {t}Y
                  </text>
                </g>
              );
            })}

          {/* Axes */}
          <line
            x1={pad.left}
            y1={height - pad.bottom}
            x2={width - pad.right}
            y2={height - pad.bottom}
            stroke="#334155"
          />
          <line
            x1={pad.left}
            y1={pad.top}
            x2={pad.left}
            y2={height - pad.bottom}
            stroke="#334155"
          />

          {/* Curves */}
          {showForward && fwdPath && (
            <path
              d={fwdPath}
              fill="none"
              stroke="#f59e0b"
              strokeWidth={1.75}
              strokeDasharray="5 4"
              opacity={0.85}
            />
          )}
          {parPath && (
            <path d={parPath} fill="none" stroke="#10b981" strokeWidth={2.25} />
          )}
          {zeroPath && (
            <path d={zeroPath} fill="none" stroke="#38bdf8" strokeWidth={2.25} />
          )}

          {/* Hover Crosshair */}
          {hovered && (
            <g>
              <line
                x1={toX(hovered.tenor)}
                y1={pad.top}
                x2={toX(hovered.tenor)}
                y2={height - pad.bottom}
                stroke="#475569"
                strokeWidth={1}
                strokeDasharray="4 4"
              />
              <circle
                cx={toX(hovered.tenor)}
                cy={toY(hovered.parYield)}
                r={4.5}
                fill="#10b981"
                stroke="#0f1522"
                strokeWidth={1.5}
              />
              <circle
                cx={toX(hovered.tenor)}
                cy={toY(hovered.zeroRate)}
                r={4.5}
                fill="#38bdf8"
                stroke="#0f1522"
                strokeWidth={1.5}
              />
              {showForward && (
                <circle
                  cx={toX(hovered.tenor)}
                  cy={toY(hovered.forwardRate)}
                  r={4}
                  fill="#f59e0b"
                  stroke="#0f1522"
                  strokeWidth={1.5}
                />
              )}
            </g>
          )}
        </svg>

        {/* Live Readout Bar */}
        <div className="mt-2 flex flex-wrap items-center justify-between gap-3 rounded-lg border border-slate-800/80 bg-[#090d14] px-3.5 py-2 text-xs tabular-nums">
          {hovered ? (
            <>
              <span className="font-mono font-semibold text-slate-200">
                Tenor: {hovered.tenor.toFixed(1)}Y
              </span>
              <span className="text-emerald-400">
                Par: <strong>{hovered.parYield.toFixed(3)}%</strong>
              </span>
              <span className="text-sky-400">
                Zero Spot: <strong>{hovered.zeroRate.toFixed(3)}%</strong>
              </span>
              <span className="text-amber-400">
                6M Fwd: <strong>{hovered.forwardRate.toFixed(3)}%</strong>
              </span>
              <span className="text-slate-300">
                DF: <strong className="font-mono">{hovered.discountFactor.toFixed(5)}</strong>
              </span>
            </>
          ) : (
            <span className="text-slate-400">
              Hover over the chart to inspect bootstrapped spot rates, 6M forwards, and discount factors.
            </span>
          )}
        </div>
      </div>
    </div>
  );
};
