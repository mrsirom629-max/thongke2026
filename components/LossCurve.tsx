/** Đường cong loss vẽ bằng SVG đơn giản. */
export default function LossCurve({ losses }: { losses: number[] }) {
  if (losses.length < 2) return null;
  const W = 320;
  const H = 110;
  const P = 8;
  const max = Math.max(...losses);
  const min = Math.min(...losses);
  const span = max - min || 1;
  const step = (W - P * 2) / (losses.length - 1);
  const pts = losses
    .map((l, i) => {
      const x = P + i * step;
      const y = H - P - ((l - min) / span) * (H - P * 2);
      return `${x.toFixed(1)},${y.toFixed(1)}`;
    })
    .join(' ');

  return (
    <svg viewBox={`0 0 ${W} ${H}`} style={{ width: '100%', height: 130 }}>
      <polyline points={pts} fill="none" stroke="#fbbf24" strokeWidth={2} />
    </svg>
  );
}