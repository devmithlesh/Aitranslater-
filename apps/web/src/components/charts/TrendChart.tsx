import { useId, useMemo, useRef, useState, type KeyboardEvent, type PointerEvent } from 'react';
import { cn } from '@/utils/cn';

export interface ChartPoint {
  /** Short label for the x axis, e.g. "26 Nov". */
  label: string;
  value: number;
}

export interface TrendChartProps {
  data: readonly ChartPoint[];
  /** Accessible name, e.g. "Translations per day, last 14 days". */
  title: string;
  /** Unit shown in the tooltip, e.g. "translations". */
  unit: string;
  /** "line" draws a 2px line with a soft area; "bar" draws thin rounded columns. */
  kind?: 'line' | 'bar';
  height?: number;
  className?: string;
}

const PAD = { top: 12, right: 12, bottom: 28, left: 32 };
const VIEW_W = 640;

/** 0, a round step, ... covering max: so the y axis reads 0 / 2 / 4 / 6 rather than 0 / 1.7 / 3.4. */
function niceTicks(max: number): number[] {
  if (max <= 0) return [0, 1];
  const rough = max / 4;
  const pow = 10 ** Math.floor(Math.log10(rough));
  // Whole steps only: these are counts, so "0.5 translations" makes no sense.
  const step = Math.max(1, [1, 2, 5, 10].map((m) => m * pow).find((s) => s >= rough) ?? rough);
  const ticks: number[] = [];
  for (let v = 0; v <= max + step / 2; v += step) ticks.push(Math.round(v * 1000) / 1000);
  if (ticks[ticks.length - 1]! < max) ticks.push(ticks[ticks.length - 1]! + step);
  return ticks;
}

/**
 * One series over time, in the brand colour. Hover or arrow keys move a crosshair (line) or highlight a
 * column (bar) and show the exact value; a visually hidden table carries every value for screen readers.
 */
export function TrendChart({ data, title, unit, kind = 'line', height = 220, className }: TrendChartProps) {
  const id = useId();
  const svgRef = useRef<SVGSVGElement>(null);
  const [active, setActive] = useState<number | null>(null);

  const geometry = useMemo(() => {
    const max = Math.max(0, ...data.map((d) => d.value));
    const ticks = niceTicks(max);
    const top = ticks[ticks.length - 1] || 1;
    const innerW = VIEW_W - PAD.left - PAD.right;
    const innerH = height - PAD.top - PAD.bottom;
    const n = Math.max(1, data.length);
    const band = innerW / n;
    const x = (i: number) => PAD.left + (kind === 'bar' ? band * i + band / 2 : n === 1 ? innerW / 2 : (innerW * i) / (n - 1));
    const y = (v: number) => PAD.top + innerH - (v / top) * innerH;
    return { ticks, top, innerW, innerH, band, x, y };
  }, [data, height, kind]);

  if (data.length === 0) {
    return <p className="py-10 text-center text-[13px] text-muted">No data yet.</p>;
  }

  const { ticks, band, x, y, innerH } = geometry;
  const baseline = PAD.top + innerH;
  const linePath = data.map((d, i) => `${i === 0 ? 'M' : 'L'}${x(i).toFixed(1)},${y(d.value).toFixed(1)}`).join(' ');
  const areaPath = `${linePath} L${x(data.length - 1).toFixed(1)},${baseline} L${x(0).toFixed(1)},${baseline} Z`;
  // Show at most ~7 x labels so they never collide.
  const labelEvery = Math.max(1, Math.ceil(data.length / 7));
  const barW = Math.max(4, Math.min(28, band * 0.56));

  function indexAt(event: PointerEvent<SVGSVGElement>): number {
    const svg = svgRef.current;
    if (!svg) return 0;
    const rect = svg.getBoundingClientRect();
    const px = ((event.clientX - rect.left) / rect.width) * VIEW_W;
    let best = 0;
    for (let i = 1; i < data.length; i++) if (Math.abs(x(i) - px) < Math.abs(x(best) - px)) best = i;
    return best;
  }

  function onKeyDown(event: KeyboardEvent<SVGSVGElement>) {
    if (event.key !== 'ArrowRight' && event.key !== 'ArrowLeft') return;
    event.preventDefault();
    const step = event.key === 'ArrowRight' ? 1 : -1;
    setActive((current) => Math.min(data.length - 1, Math.max(0, (current ?? (step > 0 ? -1 : data.length)) + step)));
  }

  const point = active !== null ? data[active] : undefined;
  const tipLeft = active !== null ? (x(active) / VIEW_W) * 100 : 0;

  return (
    <div className={cn('relative', className)}>
      <svg
        ref={svgRef}
        viewBox={`0 0 ${VIEW_W} ${height}`}
        className="h-auto w-full touch-pan-y select-none overflow-visible focus-visible:outline-none"
        role="img"
        aria-label={`${title}. Use the left and right arrow keys to read each value.`}
        tabIndex={0}
        onPointerMove={(e) => setActive(indexAt(e))}
        onPointerDown={(e) => setActive(indexAt(e))}
        onPointerLeave={() => setActive(null)}
        onKeyDown={onKeyDown}
        onBlur={() => setActive(null)}
      >
        <defs>
          <linearGradient id={`${id}-area`} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" style={{ stopColor: 'rgb(var(--brand))', stopOpacity: 0.22 }} />
            <stop offset="1" style={{ stopColor: 'rgb(var(--brand))', stopOpacity: 0 }} />
          </linearGradient>
        </defs>

        {/* Recessive grid and y labels */}
        {ticks.map((t) => (
          <g key={t}>
            <line x1={PAD.left} x2={VIEW_W - PAD.right} y1={y(t)} y2={y(t)} className="stroke-border" strokeWidth={1} />
            <text x={PAD.left - 8} y={y(t)} dy="0.32em" textAnchor="end" className="fill-subtle text-[11px] tabular-nums">
              {t}
            </text>
          </g>
        ))}

        {kind === 'line' ? (
          <>
            <path d={areaPath} fill={`url(#${id}-area)`} />
            <path d={linePath} fill="none" className="stroke-brand" strokeWidth={2} strokeLinejoin="round" strokeLinecap="round" />
            {active !== null && (
              <>
                <line x1={x(active)} x2={x(active)} y1={PAD.top} y2={baseline} className="stroke-border-strong" strokeWidth={1} />
                <circle cx={x(active)} cy={y(data[active]!.value)} r={5} className="fill-brand stroke-surface" strokeWidth={2} />
              </>
            )}
            {/* The last point is labelled directly, so the latest value never needs a hover. */}
            <circle cx={x(data.length - 1)} cy={y(data[data.length - 1]!.value)} r={4} className="fill-brand stroke-surface" strokeWidth={2} />
          </>
        ) : (
          data.map((d, i) => {
            const h = Math.max(d.value > 0 ? 2 : 0, baseline - y(d.value));
            const bx = x(i) - barW / 2;
            const r = Math.min(4, barW / 2, h);
            // Rounded top, square base anchored on the baseline.
            const path = `M${bx},${baseline} L${bx},${baseline - h + r} Q${bx},${baseline - h} ${bx + r},${baseline - h} L${bx + barW - r},${baseline - h} Q${bx + barW},${baseline - h} ${bx + barW},${baseline - h + r} L${bx + barW},${baseline} Z`;
            return (
              <path
                key={d.label}
                d={path}
                className={cn('fill-brand transition-opacity', active !== null && active !== i && 'opacity-55')}
              />
            );
          })
        )}

        {data.map((d, i) =>
          i % labelEvery === 0 || i === data.length - 1 ? (
            <text key={d.label} x={x(i)} y={height - 8} textAnchor="middle" className="fill-subtle text-[11px]">
              {d.label}
            </text>
          ) : null,
        )}
      </svg>

      {point && (
        <div
          role="status"
          className="pointer-events-none absolute top-0 z-10 -translate-x-1/2 rounded-lg border border-border bg-surface px-2.5 py-1.5 text-[12px] shadow-pop"
          style={{ left: `${Math.min(92, Math.max(8, tipLeft))}%` }}
        >
          <p className="font-semibold tabular-nums text-fg">
            {point.value.toLocaleString()} <span className="font-normal text-muted">{unit}</span>
          </p>
          <p className="text-subtle">{point.label}</p>
        </div>
      )}

      <table className="sr-only">
        <caption>{title}</caption>
        <thead>
          <tr>
            <th scope="col">Day</th>
            <th scope="col">{unit}</th>
          </tr>
        </thead>
        <tbody>
          {data.map((d) => (
            <tr key={d.label}>
              <td>{d.label}</td>
              <td>{d.value}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

/** "2026-11-26" → "26 Nov" for chart labels. */
export function shortDay(day: string): string {
  const date = new Date(`${day}T00:00:00`);
  return Number.isNaN(date.getTime()) ? day : date.toLocaleDateString(undefined, { day: 'numeric', month: 'short' });
}
