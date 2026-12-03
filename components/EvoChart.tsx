import type { EvoEntry } from '../lib/evolution655';

const BASELINE_MEAN_HITS = 0.48; // từ evolution655.ts

/** Biểu đồ hits TB theo thời gian + đường kỳ vọng ngẫu nhiên. */
export default function EvoChart({ entries }: { entries: EvoEntry[] }) {
  const dkey = (s: string) => s.split('-').reverse().join('');
  const done = entries
    .filter((e) => e.status === 'done' && e.meanHits !== null)
    .sort((a, b) =>
      dkey(a.targetDate || a.afterDate) < dkey(b.targetDate || b.afterDate) ? -1 : 1,
    );
  if (done.length === 0)
    return <p className="muted">Chưa có bản ghi nào được đối chiếu.</p>;

  const W = 700,
    H = 260,
    pl = 44,
    pr = 16,
    pt = 16,
    pb = 34;
  const means = done.map((e) => e.meanHits!);
  const yMax = Math.max(1.6, ...means, BASELINE_MEAN_HITS) * 1.12;
  const X = (i: number) =>
    done.length === 1
      ? pl + (W - pl - pr) / 2
      : pl + (i * (W - pl - pr)) / (done.length - 1);
  const Y = (v: number) => pt + (1 - v / yMax) * (H - pt - pb);
  const yb = Y(BASELINE_MEAN_HITS);
  const pts = done.map((e, i) => `${X(i).toFixed(1)},${Y(e.meanHits!).toFixed(1)}`).join(' ');
  const step = Math.max(1, Math.ceil(done.length / 8));

  return (
    <svg viewBox={`0 0 ${W} ${H}`} style={{ width: '100%', maxWidth: 700, height: 'auto' }}>
      {[0.5, 1.0, 1.5].map((v) => (
        <g key={v}>
          <line x1={pl} y1={Y(v)} x2={W - pr} y2={Y(v)} stroke="var(--border)" strokeWidth={1} />
          <text x={pl - 6} y={Y(v) + 4} textAnchor="end" fontSize={11} fill="var(--muted)">
            {v.toFixed(1)}
          </text>
        </g>
      ))}
      <line x1={pl} y1={yb} x2={W - pr} y2={yb} stroke="#f59e0b" strokeWidth={1.5} strokeDasharray="6 4" />
      <text x={W - pr} y={yb - 6} textAnchor="end" fontSize={12} fill="#f59e0b">
        kỳ vọng ngẫu nhiên {BASELINE_MEAN_HITS.toFixed(2)}
      </text>
      <polyline points={pts} fill="none" stroke="#38bdf8" strokeWidth={2} />
      {done.map((e, i) => (
        <g key={e.id}>
          <circle
            cx={X(i)}
            cy={Y(e.meanHits!)}
            r={4.5}
            fill={entrySource(e) === 'user' ? '#4ade80' : '#38bdf8'}
          >
            <title>{`${entrySource(e) === 'user' ? 'Anh' : 'Máy'} · ${
              e.targetDate || 'kỳ sau ' + e.afterDate
            }: TB ${e.meanHits!.toFixed(2)}/vé (hits ${e.hits!.join('·')})`}</title>
          </circle>
          {i % step === 0 && (
            <text x={X(i)} y={H - 10} textAnchor="middle" fontSize={11} fill="var(--muted)">
              {(e.targetDate || e.afterDate).slice(0, 5)}
            </text>
          )}
        </g>
      ))}
    </svg>
  );
}

// Helper từ evolution655.ts (phải import thật sự)
function entrySource(e: EvoEntry): 'user' | 'system' {
  return e.source === 'user' ? 'user' : 'system';
}

function userManualConfig(ticketCount: number): any {
  return { type: 'manual', ticketCount };
}