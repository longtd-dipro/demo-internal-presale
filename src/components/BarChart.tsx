"use client";
import { useState } from "react";

/** 単系列の棒グラフ (SVG)。ホバーで値を表示。凡例はタイトルで代替 */
export default function BarChart({ data, height = 260, digits = 0 }: { data: { label: string; value: number }[]; height?: number; digits?: number }) {
  const fmt = (v: number) => v.toLocaleString("ja-JP", { maximumFractionDigits: digits });
  const [hover, setHover] = useState<number | null>(null);
  const W = 480, pl = 44, pr = 12, pt = 18, pb = 28, iw = W - pl - pr, ih = height - pt - pb;
  const raw = Math.max(1, ...data.map((d) => d.value));
  const e = Math.pow(10, Math.floor(Math.log10(raw / 4))), f = raw / 4 / e;
  const max = (f <= 1 ? 1 : f <= 2 ? 2 : f <= 5 ? 5 : 10) * e * 4;
  const step = iw / Math.max(1, data.length), bw = Math.min(40, step * 0.6);
  const y = (v: number) => pt + ih - (v / max) * ih;
  return (
    <div className="relative">
      <svg viewBox={`0 0 ${W} ${height}`} className="block w-full" role="img">
        {[0, 1, 2, 3, 4].map((i) => (
          <g key={i}>
            <line x1={pl} x2={W - pr} y1={y((max / 4) * i)} y2={y((max / 4) * i)} stroke="#EEF1F5" />
            <text x={pl - 8} y={y((max / 4) * i) + 4} fontSize="14" fill="#8A97AA" textAnchor="end">{fmt((max / 4) * i)}</text>
          </g>
        ))}
        {data.map((d, i) => {
          const x = pl + step * i + (step - bw) / 2, top = y(d.value), h = pt + ih - top;
          return (
            <g key={d.label} onMouseEnter={() => setHover(i)} onMouseLeave={() => setHover(null)}>
              <rect x={pl + step * i} y={pt} width={step} height={ih} fill="transparent" />
              {h > 0 && <path d={`M${x},${pt + ih} V${top + Math.min(4, h)} q0,-4 4,-4 h${bw - 8} q4,0 4,4 V${pt + ih} Z`} fill="#1F5193" opacity={hover === null || hover === i ? 1 : 0.55} />}
              <text x={x + bw / 2} y={height - 9} fontSize="14" fill="#55657D" textAnchor="middle">{d.label}</text>
            </g>
          );
        })}
      </svg>
      {hover !== null && (
        <div className="pointer-events-none absolute top-1 rounded-md border border-line bg-white px-2.5 py-1.5 text-xs shadow" style={{ left: `${((pl + step * hover + step / 2) / W) * 100}%`, transform: "translateX(-50%)" }}>
          <b className="block">{data[hover].label}</b><span className="tnum">{fmt(data[hover].value)}</span>
        </div>
      )}
    </div>
  );
}
