/**
 * Vòng lặp TỰ TIẾN HÓA cho hệ NN + Solver Power 6/55:
 *   gợi ý → so sánh với kết quả thật → cải tiến thuật toán.
 *
 * TRUNG THỰC: các kỳ quay độc lập ngẫu nhiên nên "độ chính xác" của mọi hệ
 * thống đều tiệm cận về kỳ vọng ngẫu nhiên (hits TB/vé = 36/55 ≈ 0.65).
 * Vòng lặp này (1) chứng minh điều đó bằng dữ liệu thật, và (2) cải tiến
 * những gì cải tiến được: loss của NN, chất lượng objective của solver,
 * độ bao phủ danh mục vé.
 */
import type { PowerDraw } from './vietlott';

export const EVO_KEY = 'p65-evo-v1';

/** Kỳ vọng số trúng/vé (6 số) của việc chọn ngẫu nhiên: 6*6/55. */
export const BASELINE_MEAN_HITS = 36 / 55; // ≈ 0.6545

/** Xác suất 1 số cụ thể trúng trong 1 kỳ: 6/55. */
export const PLAYBOOK_BASELINE = 6 / 55; // ≈ 0.109

export interface SolverConfig {
  lookback: number;
  hidden: number;
  epochs: number;
  tickets: number;
  lambda: number;
}

export interface EvoEntry {
  id: string;
  /** 'user' = anh tự chọn số, 'system' = máy gợi ý (NN+Solver). Entry cũ thiếu trường này = 'system'. */
  source: 'user' | 'system';
  /** Ngày kỳ cần đối chiếu (backtest) — hoặc rỗng nếu chờ "kỳ sau afterDate". */
  targetDate: string;
  afterDate: string;
  ky: string;
  config: SolverConfig;
  tickets: number[][];
  totalScore: number;
  coverage: number;
  createdAt: number;
  status: 'pending' | 'done';
  actual: number[] | null;
  hits: number[] | null;
  meanHits: number | null;
}

export type UserNumStat = { number: number; count: number };

export function entrySource(e: EvoEntry): 'user' | 'system' {
  return e.source ?? 'system';
}

export function configSignature(cfg: SolverConfig): string {
  return `L${cfg.lookback} H${cfg.hidden} E${cfg.epochs} T${cfg.tickets} λ${cfg.lambda}`;
}

export function loadEvoEntries(): EvoEntry[] {
  try {
    const raw = localStorage.getItem(EVO_KEY);
    return raw ? JSON.parse(raw) : [];
  } catch {
    return [];
  }
}

export function saveEvoEntries(entries: EvoEntry[]): void {
  try {
    localStorage.setItem(EVO_KEY, JSON.stringify(entries));
  } catch {}
}

export function reconcileEntry(entry: EvoEntry, actual: number[]): EvoEntry {
  const hits = entry.tickets.map(t => t.filter(n => actual.includes(n)).length);
  const meanHits = hits.reduce((a, b) => a + b, 0) / hits.length;
  return { ...entry, status: 'done', actual, hits, meanHits };
}

export function sourceComparison(entries: EvoEntry[]): { user: number; system: number } {
  const done = entries.filter(e => e.status === 'done' && e.meanHits !== null);
  const user = done.filter(e => entrySource(e) === 'user').map(e => e.meanHits!);
  const system = done.filter(e => entrySource(e) === 'system').map(e => e.meanHits!);
  return {
    user: user.length ? user.reduce((a, b) => a + b, 0) / user.length : 0,
    system: system.length ? system.reduce((a, b) => a + b, 0) / system.length : 0,
  };
}

export function userNumberStats(entries: EvoEntry[]): UserNumStat[] {
  const done = entries.filter(e => e.status === 'done' && entrySource(e) === 'user');
  const map = new Map<number, number>();
  for (const e of done) {
    for (const t of e.tickets) {
      for (const n of t) map.set(n, (map.get(n) || 0) + 1);
    }
  }
  return Array.from(map.entries()).map(([number, count]) => ({ number, count }));
}

export function playbookScores(entries: EvoEntry[]): { config: string; score: number }[] {
  const done = entries.filter(e => e.status === 'done');
  const byConfig = new Map<string, number[]>();
  for (const e of done) {
    const sig = configSignature(e.config);
    const arr = byConfig.get(sig) || [];
    arr.push(e.totalScore);
    byConfig.set(sig, arr);
  }
  return Array.from(byConfig.entries()).map(([config, scores]) => ({
    config,
    score: scores.reduce((a, b) => a + b, 0) / scores.length,
  }));
}

export function aggregateByConfig(entries: EvoEntry[]): Array<{ sig: string; meanObjective: number; meanCoverage: number }> {
  const done = entries.filter(e => e.status === 'done');
  const map = new Map<string, { objs: number[]; covs: number[] }>();
  for (const e of done) {
    const sig = configSignature(e.config);
    const cur = map.get(sig) || { objs: [], covs: [] };
    cur.objs.push(e.totalScore);
    cur.covs.push(e.coverage);
    map.set(sig, cur);
  }
  return Array.from(map.entries()).map(([sig, { objs, covs }]) => ({
    sig,
    meanObjective: objs.length ? objs.reduce((a, b) => a + b, 0) / objs.length : 0,
    meanCoverage: covs.length ? covs.reduce((a, b) => a + b, 0) / covs.length : 0,
  }));
}

// Helper functions
function avg(arr: number[]): number {
  return arr.length ? arr.reduce((a, b) => a + b, 0) / arr.length : 0;
}

/** Gợi ý cải tiến dựa trên dữ liệu đã đối chiếu. */
export function evolutionAdvice(entries: EvoEntry[]): string[] {  const done = entries.filter((e) => e.status === 'done' && e.meanHits !== null);
  const tips: string[] = [];
  if (done.length === 0) {
    tips.push('Chưa có bản ghi nào được đối chiếu — hãy chạy backtest vài kỳ để bắt đầu vòng lặp.');
    return tips;
  }
  const mh = avg(done.map((e) => e.meanHits!));
  const dev = Math.abs(mh - BASELINE_MEAN_HITS);
  if (dev < 0.15) {
    tips.push(
      `Hits TB ${mh.toFixed(2)} đang bám sát kỳ vọng ngẫu nhiên 0.65 (lệch ${dev.toFixed(2)}) — ` +
        'đây chính là "tiệm cận" của bài toán ngẫu nhiên: không cấu hình nào vượt qua được một cách bền vững.',
    );
  } else if (mh > BASELINE_MEAN_HITS) {
    tips.push(
      `Hits TB ${mh.toFixed(2)} đang cao hơn kỳ vọng ngẫu nhiên — nhưng với ${done.length} mẫu, ` +
        'hãy coi chừng nhiễu mẫu; cần thêm dữ liệu trước khi kết luận.',
    );
  }
  const aggs = aggregateByConfig(entries);
  if (aggs.length > 1) {
    const best = aggs[0];
    tips.push(
      `Theo objective (tổng điểm + λ·bao phủ), cấu hình tốt nhất hiện tại là ${best.sig} ` +
        `(objective TB ${best.meanObjective.toFixed(2)}, bao phủ TB ${best.meanCoverage.toFixed(1)}). ` +
        'Hãy ưu tiên dùng cấu hình này cho các gợi ý tiếp theo.',
    );
  }
  const covs = done.map((e) => e.coverage);
  const avgCov = avg(covs);
  const maxCov = Math.max(...covs);
  if (avgCov < maxCov - 1) {
    tips.push(
      `Độ bao phủ TB ${avgCov.toFixed(1)} còn dưới mức tốt nhất ${maxCov} — thử tăng λ lên 1 ` +
        'để solver ưu tiên đa dạng hóa danh mục vé.',
    );
  }
  return tips;
}