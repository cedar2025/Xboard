import { useEffect, useId, useMemo, useRef, useState } from 'react';

export interface Series {
  name: string;
  color: string;
  values: number[];
  /** 是否画渐变填充，默认只给第一条线画 */
  fill?: boolean;
}

interface Props {
  labels: string[];
  series: Series[];
  height?: number;
  format?: (v: number) => string;
  /** 纵轴刻度的格式，默认同 format */
  axisFormat?: (v: number) => string;
  /** 横轴文字，默认把 YYYY-MM-DD 显示成 MM-DD */
  labelFormat?: (l: string) => string;
}

function niceMax(v: number): number {
  if (v <= 0) return 1;
  const exp = Math.pow(10, Math.floor(Math.log10(v)));
  const n = v / exp;
  const nice = n <= 1 ? 1 : n <= 2 ? 2 : n <= 5 ? 5 : 10;
  return nice * exp;
}

type Pt = [number, number];

/** 单调三次插值：曲线平滑，且不会冲出相邻数据点的范围（不会画出负值） */
export function smoothPath(pts: Pt[]): string {
  const n = pts.length;
  if (n === 0) return '';
  if (n < 3) return 'M' + pts.map((p) => `${p[0]},${p[1]}`).join(' L');
  const dx: number[] = [];
  const m: number[] = [];
  for (let i = 0; i < n - 1; i++) {
    dx.push(pts[i + 1][0] - pts[i][0]);
    m.push((pts[i + 1][1] - pts[i][1]) / (dx[i] || 1));
  }
  const t: number[] = [m[0]];
  for (let i = 1; i < n - 1; i++) t.push(m[i - 1] * m[i] <= 0 ? 0 : (m[i - 1] + m[i]) / 2);
  t.push(m[n - 2]);
  for (let i = 0; i < n - 1; i++) {
    if (m[i] === 0) {
      t[i] = 0;
      t[i + 1] = 0;
      continue;
    }
    const a = t[i] / m[i];
    const b = t[i + 1] / m[i];
    const s = a * a + b * b;
    if (s > 9) {
      const k = 3 / Math.sqrt(s);
      t[i] = k * a * m[i];
      t[i + 1] = k * b * m[i];
    }
  }
  let d = `M${pts[0][0].toFixed(1)},${pts[0][1].toFixed(1)}`;
  for (let i = 0; i < n - 1; i++) {
    const h = dx[i] / 3;
    d += ` C${(pts[i][0] + h).toFixed(1)},${(pts[i][1] + t[i] * h).toFixed(1)} ${(pts[i + 1][0] - h).toFixed(1)},${(pts[i + 1][1] - t[i + 1] * h).toFixed(1)} ${pts[i + 1][0].toFixed(1)},${pts[i + 1][1].toFixed(1)}`;
  }
  return d;
}

/** 跟随容器宽度的 SVG 曲线面积图，带悬停十字线和提示 */
export function LineChart({ labels, series, height = 280, format = (v) => String(v), axisFormat = format, labelFormat = (l) => l.slice(5) }: Props) {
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
  const max = useMemo(() => niceMax(Math.max(0, ...series.flatMap((s) => s.values))), [series]);
  // 左边距按最长的刻度文字留，避免「131.3 GB」这类刻度被裁掉
  const longest = Math.max(...[0, 0.25, 0.5, 0.75, 1].map((t) => axisFormat(t * max).length));
  const pad = { l: Math.max(48, longest * 7 + 16), r: 12, t: 12, b: 28 };
  const iw = W - pad.l - pad.r;
  const ih = H - pad.t - pad.b;
  const n = labels.length;

  const x = (i: number) => pad.l + (n <= 1 ? iw / 2 : (i / (n - 1)) * iw);
  const y = (v: number) => pad.t + ih - (v / max) * ih;
  const ticks = [0, 0.25, 0.5, 0.75, 1].map((t) => t * max);
  const maxLabels = Math.max(2, Math.floor(iw / 72));
  const labelStep = Math.max(1, Math.ceil(n / maxLabels));

  // 鼠标悬停、手指按住左右滑动都能看每个点的数值（touch-action: pan-y 保留上下滚动）
  const onMove = (e: React.PointerEvent<SVGSVGElement>) => {
    if (n === 0) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const px = e.clientX - rect.left;
    const i = Math.round(((px - pad.l) / iw) * (n - 1));
    setHover(Math.max(0, Math.min(n - 1, i)));
  };

  return (
    <div ref={wrapRef} className="chart-wrap">
      <svg width={W} height={H} className="chart" onPointerMove={onMove} onPointerDown={onMove} onPointerLeave={(e) => e.pointerType === 'mouse' && setHover(null)} role="img" aria-label="趋势图">
        <defs>
          {series.map((s, si) => (
            <linearGradient key={si} id={`${gid}-g${si}`} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0" stopColor={s.color} className="chart-fill-top" />
              <stop offset="1" stopColor={s.color} stopOpacity={0} />
            </linearGradient>
          ))}
        </defs>
        {ticks.map((t, i) => (
          <g key={i}>
            <line x1={pad.l} x2={W - pad.r} y1={y(t)} y2={y(t)} className={i === 0 ? 'chart-axis' : 'chart-grid'} />
            <text x={pad.l - 10} y={y(t) + 4} textAnchor="end" className="chart-label">
              {axisFormat(t)}
            </text>
          </g>
        ))}
        {labels.map((l, i) => {
          const last = i === n - 1;
          if (!last && (i % labelStep !== 0 || n - 1 - i < labelStep / 2)) return null;
          return (
            <text key={i} x={x(i)} y={H - 8} textAnchor={last && n > 1 ? 'end' : i === 0 ? 'start' : 'middle'} className="chart-label">
              {labelFormat(l)}
            </text>
          );
        })}
        {series.map((s, si) => {
          if (n === 0) return null;
          const pts: Pt[] = s.values.map((v, i) => [x(i), y(v)]);
          const line = smoothPath(pts);
          const fill = s.fill ?? si === 0;
          return (
            <g key={s.name}>
              {fill && <path d={`${line} L${x(n - 1)},${y(0)} L${x(0)},${y(0)} Z`} fill={`url(#${gid}-g${si})`} />}
              <path d={line} fill="none" stroke={s.color} strokeWidth={si === 0 ? 2.4 : 2} strokeLinejoin="round" strokeLinecap="round" />
            </g>
          );
        })}
        {hover != null && (
          <g>
            <line x1={x(hover)} x2={x(hover)} y1={pad.t} y2={pad.t + ih} className="chart-cross" />
            {series.map((s) => (
              <circle key={s.name} cx={x(hover)} cy={y(s.values[hover] ?? 0)} r={4.5} fill="var(--surface)" stroke={s.color} strokeWidth={2.5} />
            ))}
          </g>
        )}
      </svg>
      {hover != null && (
        <div className="chart-tip" style={{ left: x(hover), top: 8, transform: `translateX(${x(hover) > W * 0.6 ? 'calc(-100% - 14px)' : '14px'})` }}>
          <div className="chart-tip-date">{labels[hover]}</div>
          {series.map((s) => (
            <div key={s.name} className="chart-tip-row">
              <span className="legend-dot" style={{ background: s.color }} />
              <span>{s.name}</span>
              <b>{format(s.values[hover] ?? 0)}</b>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

/** 卡片里的迷你趋势线 */
export function Sparkline({ values, color = 'currentColor', width = 120, height = 36 }: { values: number[]; color?: string; width?: number; height?: number }) {
  if (values.length < 2) return null;
  const max = Math.max(...values);
  const min = Math.min(...values);
  const span = max - min || 1;
  const pts: Pt[] = values.map((v, i) => [(i / (values.length - 1)) * width, height - 3 - ((v - min) / span) * (height - 6)]);
  return (
    <svg className="sparkline" viewBox={`0 0 ${width} ${height}`} preserveAspectRatio="none" aria-hidden="true">
      <path d={smoothPath(pts)} fill="none" stroke={color} strokeWidth={2} strokeLinecap="round" vectorEffect="non-scaling-stroke" />
    </svg>
  );
}
