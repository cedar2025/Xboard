import { useEffect, useId, useMemo, useRef, useState } from 'react';

export interface BarSeries {
  name: string;
  /** CSS 颜色，可以是 var(--series-1) */
  color: string;
  values: number[];
}

interface Props {
  labels: string[];
  series: BarSeries[];
  height?: number;
  format?: (v: number) => string;
  /** 纵轴刻度的简写格式（默认同 format） */
  axisFormat?: (v: number) => string;
}

function niceMax(v: number): number {
  if (v <= 0) return 1;
  const exp = Math.pow(10, Math.floor(Math.log10(v)));
  const n = v / exp;
  const nice = n <= 1 ? 1 : n <= 2 ? 2 : n <= 2.5 ? 2.5 : n <= 5 ? 5 : 10;
  return nice * exp;
}

/** 跟随容器宽度的堆叠柱状图；鼠标悬停或手指按住滑动显示当天各项数值 */
export function StackedBars({ labels, series, height = 260, format = (v) => String(v), axisFormat }: Props) {
  const wrapRef = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(800);
  const [hover, setHover] = useState<number | null>(null);
  const gid = useId().replace(/:/g, '');

  useEffect(() => {
    const el = wrapRef.current;
    if (!el) return;
    const ro = new ResizeObserver(([e]) => setWidth(Math.max(240, Math.round(e.contentRect.width))));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const W = width;
  const H = height;
  const pad = { l: 52, r: 8, t: 10, b: 28 };
  const iw = W - pad.l - pad.r;
  const ih = H - pad.t - pad.b;
  const n = labels.length;
  const totals = useMemo(() => labels.map((_, i) => series.reduce((s, x) => s + (x.values[i] ?? 0), 0)), [labels, series]);
  const max = niceMax(Math.max(0, ...totals));
  const slot = n ? iw / n : iw;
  const bw = Math.max(2, Math.min(28, slot * 0.62));
  const y = (v: number) => pad.t + ih - (v / max) * ih;
  const ticks = [0, 0.25, 0.5, 0.75, 1].map((t) => t * max);
  const maxLabels = Math.max(2, Math.floor(iw / 64));
  const labelStep = Math.max(1, Math.ceil(n / maxLabels));
  const axis = axisFormat ?? format;

  const onMove = (e: React.PointerEvent<SVGSVGElement>) => {
    if (n === 0) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const i = Math.floor((e.clientX - rect.left - pad.l) / slot);
    setHover(Math.max(0, Math.min(n - 1, i)));
  };
  const cx = (i: number) => pad.l + slot * i + slot / 2;

  return (
    <div ref={wrapRef} className="chart-wrap">
      <svg width={W} height={H} className="chart" onPointerMove={onMove} onPointerDown={onMove} onPointerLeave={(e) => e.pointerType === 'mouse' && setHover(null)} role="img" aria-label="堆叠柱状图">
        {ticks.map((t, i) => (
          <g key={i}>
            <line x1={pad.l} x2={W - pad.r} y1={y(t)} y2={y(t)} className={i === 0 ? 'chart-axis' : 'chart-grid'} />
            <text x={pad.l - 10} y={y(t) + 4} textAnchor="end" className="chart-label">{axis(t)}</text>
          </g>
        ))}
        {hover != null && <rect x={pad.l + slot * hover} y={pad.t} width={slot} height={ih} className="chart-hover-band" rx={6} />}
        {labels.map((_, i) => {
          let acc = 0;
          const segs = series.map((s, si) => {
            const v = s.values[i] ?? 0;
            if (v <= 0) return null;
            const y1 = y(acc + v);
            const y0 = y(acc);
            acc += v;
            return <rect key={si} x={cx(i) - bw / 2} y={y1} width={bw} height={Math.max(0.5, y0 - y1)} fill={s.color} />;
          });
          const top = y(totals[i]);
          const r = Math.min(4, bw / 2);
          return (
            <g key={i}>
              <clipPath id={`${gid}-c${i}`}>
                <path d={`M${cx(i) - bw / 2},${y(0)} V${top + r} Q${cx(i) - bw / 2},${top} ${cx(i) - bw / 2 + r},${top} H${cx(i) + bw / 2 - r} Q${cx(i) + bw / 2},${top} ${cx(i) + bw / 2},${top + r} V${y(0)} Z`} />
              </clipPath>
              <g clipPath={`url(#${gid}-c${i})`}>{segs}</g>
            </g>
          );
        })}
        {labels.map((l, i) => {
          const last = i === n - 1;
          if (!last && (i % labelStep !== 0 || n - 1 - i < labelStep / 2)) return null;
          return <text key={i} x={cx(i)} y={H - 8} textAnchor="middle" className="chart-label">{l.slice(5)}</text>;
        })}
      </svg>
      {hover != null && (
        <div className="chart-tip" style={{ left: cx(hover), top: 8, transform: `translateX(${cx(hover) > W * 0.6 ? 'calc(-100% - 14px)' : '14px'})` }}>
          <div className="chart-tip-date">{labels[hover]}</div>
          {series.map((s) => (
            <div key={s.name} className="chart-tip-row">
              <span className="legend-dot" style={{ background: s.color }} />
              <span>{s.name}</span>
              <b>{format(s.values[hover] ?? 0)}</b>
            </div>
          ))}
          <div className="chart-tip-row chart-tip-total"><span>合计</span><b>{format(totals[hover])}</b></div>
        </div>
      )}
    </div>
  );
}
