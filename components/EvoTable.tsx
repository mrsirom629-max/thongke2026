import type { EvoEntry } from '../lib/evolution655';

const BASELINE_MEAN_HITS = 0.48;

export interface EvoTableProps {
  entries: EvoEntry[];
  filter?: 'all' | 'user' | 'system';
  onReconcile?: (id: string) => void;
  onRemove?: (id: string) => void;
}

export default function EvoTable(props: EvoTableProps) {
  const { entries, filter = 'all', onReconcile, onRemove } = props;

  const filtered = entries.filter(
    (e) => filter === 'all' || (filter === 'user' && e.source === 'user') || (filter === 'system' && e.source !== 'user'),
  );

  const fmtDate = (s: string) => s.replace(/-/g, '/');
  const fmtNumbers = (nums: number[]) => nums.slice().sort((a, b) => a - b).join(', ');

  if (filtered.length === 0) {
    return <p className="muted">Chưa có bản ghi nào.</p>;
  }

  return (
    <div style={{ overflowX: 'auto' }}>
      <table className="grid">
        <thead>
          <tr>
            <th>Nguồn</th>
            <th>Ngày đích</th>
            <th>Config</th>
            <th>Số vé</th>
            <th>Số TB/vé</th>
            <th>Hits</th>
            <th>Trạng thái</th>
            <th>Thao tác</th>
          </tr>
        </thead>
        <tbody>
          {filtered.map((e) => (
            <tr key={e.id}>
              <td>
                <span className={e.source === 'user' ? 'pill good' : 'pill warn'}>
                  {e.source === 'user' ? 'Anh' : 'Máy'}
                </span>
              </td>
              <td>{e.targetDate ? fmtDate(e.targetDate) : `sau ${fmtDate(e.afterDate)}`}</td>
              <td>
                <code style={{ fontSize: 12 }}>{configSignature(e.config)}</code>
              </td>
              <td className="num">{e.tickets.length}</td>
              <td className="num">
                {e.meanHits !== null
                  ? e.meanHits.toFixed(2)
                  : e.status === 'pending'
                    ? 'chờ'
                    : '—'}
              </td>
              <td>
                {e.hits
                  ? e.hits.map((h, i) => (
                      <span
                        key={i}
                        className="pill"
                        style={{ marginRight: 2, fontSize: 11 }}
                      >
                        {h}
                      </span>
                    ))
                  : '—'}
              </td>
              <td>
                <span
                  className={
                    e.status === 'done'
                      ? 'pill good'
                      : e.status === 'pending'
                        ? 'pill warn'
                        : 'pill muted'
                  }
                >
                  {e.status === 'done' ? 'Đã đối chiếu' : e.status === 'pending' ? 'Chờ KQ' : 'Lỗi'}
                </span>
              </td>
              <td>
                {e.status === 'pending' && onReconcile && (
                  <button
                    type="button"
                    className="ghost"
                    style={{ fontSize: 12 }}
                    onClick={() => onReconcile(e.id)}
                  >
                    Đối chiếu
                  </button>
                )}
                {onRemove && (
                  <button
                    type="button"
                    className="ghost"
                    style={{ fontSize: 12, marginLeft: 4 }}
                    onClick={() => onRemove(e.id)}
                  >
                    Xóa
                  </button>
                )}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

// Helper từ evolution655.ts
function configSignature(cfg: any): string {
  if (typeof cfg !== 'object' || cfg === null) return '?';
  if (cfg.type === 'nn') return `NN L${cfg.lookback} H${cfg.hidden}`;
  if (cfg.type === 'portfolio') return `Port λ${cfg.lambda}`;
  if (cfg.type === 'manual') return `Tay ${cfg.ticketCount} vé`;
  return '?';
}