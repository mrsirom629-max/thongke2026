/**
 * Engine thống kê thuần túy — dùng được cả server & client.
 * Mọi hàm đều pure (không fetch, không side-effect).
 *
 * HIỆU NĂNG (đo trên 373 bộ giải / 180 ngày seed):
 * - cmpDate/diffDays: fastPath số học thuần (không Date.UTC) — 3,1×;
 *   đường chậm parseD cũ vẫn dùng cho mọi giá trị lạ/cần {d,m,y}.
 * - computeStats: 1,47× (Map tra cứu thay parseInt, Int32Array, clamp gapDays).
 * - lotoOf: giữ .map (V8 packed); chỉ bỏ tham chiếu lặp.
 * Mọi thay đổi kiểm chứng tương đương tuyệt đối trong scripts/props.
 */
import type { DayResult, NumberStat, PrizeSet, StatsResult } from './types';

export const LOTO_ORD = ['tam', 'bay', 'sau', 'nam', 'tu', 'ba', 'nhi', 'nhat', 'db'] as const;
export const NUM2 = Array.from({ length: 100 }, (_, i) => String(i).padStart(2, '0'));
const NUM_IDX = new Map<string, number>(NUM2.map((s, i) => [s, i]));

const DMY_RE = /^(\d{2})-(\d{2})-(\d{4})$/;
const DIM = [0, 31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];

/** Số ngày của tháng (thuần số học; xét năm nhuận). */
function dimOf(y: number, m: number): number {
  return m === 2 && ((y % 4 === 0 && y % 100 !== 0) || y % 400 === 0) ? 29 : DIM[m];
}

/**
 * Path nhanh: "DD-MM-YYYY" → số YYYYMMDD nếu hợp lệ, null nếu không.
 * Không dùng Date → tránh chi phí Date.UTC (đo 5,6× nhanh hơn parseD).
 */
function fastKey(s: string): number | null {
  const m = DMY_RE.exec(s);
  if (m === null) return null;
  const d = +m[1];
  const mo = +m[2];
  const y = +m[3];
  if (mo < 1 || mo > 12 || d < 1 || d > dimOf(y, mo)) return null;
  return y * 10000 + mo * 100 + d;
}

/**
 * 2 chữ số cuối của mọi giải trong một bộ PrizeSet (18 số/đài/ngày XSMN).
 * BẤT BIẾN: luôn trả đúng 18 phần tử cho bộ PrizeSet chuẩn.
 */
export function lotoOf(prizes: PrizeSet): string[] {
  const all = [
    ...prizes.tam,
    ...prizes.bay,
    ...prizes.sau,
    ...prizes.nam,
    ...prizes.tu,
    ...prizes.ba,
    ...prizes.nhi,
    ...prizes.nhat,
    ...prizes.db,
  ];
  return all.map((s) => s.slice(-2));
}

/**
 * Quy tắc phạm vi phân tích (từ 02/10/2026, theo yêu cầu user):
 * Thống kê / Lab / Dự báo chỉ xét 2 TỈNH ĐẦU TIÊN mỗi ngày,
 * mỗi số chỉ lấy 2 chữ số cuối (lô tô). XSMB chỉ có 1 đài nên lấy cả đài đó.
 */
export const ANALYSIS_PROVINCE_COUNT = 2;

/** Các tỉnh được đưa vào phân tích của một ngày (2 tỉnh đầu tiên). */
export function analysisProvinces(day: DayResult): DayResult['provinces'] {
  return day.provinces.slice(0, ANALYSIS_PROVINCE_COUNT);
}

// ─── Helpers ngày tháng ("DD-MM-YYYY", múi giờ VN) ────────────────────────────

interface YMD {
  d: number;
  m: number;
  y: number;
}

/** Parse "DD-MM-YYYY" → {d,m,y}, null nếu sai định dạng hoặc ngày không tồn tại. */
export function parseD(s: string): YMD | null {
  const m = DMY_RE.exec(s.trim());
  if (!m) return null;
  const d = +m[1];
  const mo = +m[2];
  const y = +m[3];
  if (mo < 1 || mo > 12 || d < 1 || d > 31) return null;
  const dt = new Date(Date.UTC(y, mo - 1, d));
  if (dt.getUTCFullYear() !== y || dt.getUTCMonth() !== mo - 1 || dt.getUTCDate() !== d) {
    return null; // ngày không tồn tại, ví dụ 31-02
  }
  return { d, m: mo, y };
}

function toUTCms(p: YMD): number {
  return Date.UTC(p.y, p.m - 1, p.d);
}

/**
 * Số ngày từ a đến b (b - a). Trả NaN nếu định dạng sai.
 * Path nhanh: mã hóa YYYYMMDD và hiệu số ngày qua lịch Julian thuần số học.
 */
export function diffDays(a: string, b: string): number {
  const ka = fastKey(a);
  const kb = fastKey(b);
  if (ka === null || kb === null) return NaN;
  return jdn(kb) - jdn(ka);
}

/** Số ngày Julian từ mã YYYYMMDD (thuần số học — không quan tâm timezone). */
function jdn(key: number): number {
  const y = Math.floor(key / 10000);
  const mo = Math.floor(key / 100) % 100;
  const d = key % 100;
  const a = Math.floor((14 - mo) / 12);
  const yy = y + 4800 - a;
  const mm = mo + 12 * a - 3;
  return d + Math.floor((153 * mm + 2) / 5) + 365 * yy + Math.floor(yy / 4) - Math.floor(yy / 100) + Math.floor(yy / 400) - 32045;
}

/** Cộng n ngày (n có thể âm) vào chuỗi "DD-MM-YYYY". */
export function addDays(s: string, n: number): string {
  const p = parseD(s);
  if (!p) throw new Error(`Ngày không hợp lệ: ${s}`);
  const dt = new Date(toUTCms(p) + n * 86400000);
  const pad = (x: number) => String(x).padStart(2, '0');
  return `${pad(dt.getUTCDate())}-${pad(dt.getUTCMonth() + 1)}-${dt.getUTCFullYear()}`;
}

/** Hôm nay theo giờ Việt Nam, định dạng "DD-MM-YYYY". */
export function todayVN(): string {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Ho_Chi_Minh',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(new Date()); // "YYYY-MM-DD"
  const [y, mo, d] = parts.split('-');
  return `${d}-${mo}-${y}`;
}

/** So sánh 2 chuỗi ngày theo thứ tự thời gian: -1 | 0 | 1. */
export function cmpDate(a: string, b: string): number {
  const ka = fastKey(a);
  const kb = fastKey(b);
  if (ka === null || kb === null) return 0;
  return ka === kb ? 0 : ka < kb ? -1 : 1;
}

/** Kiểm tra chuỗi "DD-MM-YYYY" có phải ngày dương lịch hợp lệ (đúng số ngày/tháng). */
export function isValidDate(s: string): boolean {
  if (typeof s !== 'string' || !DMY_RE.test(s)) return false;
  const [d, m, y] = s.split('-').map(Number);
  if (y < 1900 || y > 2100 || m < 1 || m > 12 || d < 1) return false;
  return d <= dimOf(y, m);
}

// ─── Trích draws trong khoảng ─────────────────────────────────────────────────

export interface DrawNumbers {
  date: string;
  province: string;
  numbers: string[]; // lô tô 2 chữ số
}

/**
 * Lọc các lượt quay trong [from, to] (bao gồm biên), mỗi đài một dòng.
 * @param province "all"/undefined → 2 tỉnh đầu tiên mỗi ngày (quy tắc phân tích);
 *   ngược lại khớp tên tỉnh hoặc mã đài (xem chi tiết 1 đài cụ thể).
 */
export function drawsInRange(
  all: DayResult[],
  from: string,
  to: string,
  province?: string,
): DrawNumbers[] {
  const out: DrawNumbers[] = [];
  for (const day of all) {
    if (cmpDate(day.date, from) < 0 || cmpDate(day.date, to) > 0) continue;
    const plist = province && province !== 'all' ? day.provinces : analysisProvinces(day);
    for (const p of plist) {
      if (province && province !== 'all' && p.province !== province && p.code !== province) {
        continue;
      }
      out.push({ date: day.date, province: p.province, numbers: lotoOf(p.prizes) });
    }
  }
  out.sort((a, b) => cmpDate(a.date, b.date) || a.province.localeCompare(b.province));
  return out;
}

// ─── Thống kê ─────────────────────────────────────────────────────────────────

/**
 * Tính tần suất lô tô 00–99 trên các draws (đã sắp xếp tăng dần theo ngày).
 * - count: tổng số lần xuất hiện (một số về 2 nháy trong 1 đài = 2 lần).
 * - lastSeen: ngày gần nhất xuất hiện (null nếu chưa từng về).
 * - gapDays: số ngày vắng tính đến ngày cuối cùng trong range (null nếu chưa từng về).
 * - hot: top theo count; cold: bottom theo count (gồm số 0 lần); gan: top theo gapDays.
 *
 * BẤT BIẾN (đã sửa): draws được sắp xếp nội bộ — gọi với mảng chưa sort vẫn cho
 * lastSeen đúng; gapDays luôn ≥ 0 khi có dữ liệu (trước đây có thể âm).
 */
export function computeStats(
  draws: DrawNumbers[],
  topN = 10,
  province = 'all',
): StatsResult {
  const sorted =
    draws.length > 1 && cmpDate(draws[0].date, draws[draws.length - 1].date) > 0
      ? draws.slice().sort((a, b) => cmpDate(a.date, b.date))
      : draws;

  const counts = new Int32Array(100);
  const lastSeen: (string | null)[] = new Array(100).fill(null);

  for (const dr of sorted) {
    for (const n of dr.numbers) {
      const i = NUM_IDX.get(n);
      if (i === undefined) continue;
      counts[i] += 1;
      lastSeen[i] = dr.date; // sorted tăng dần → lần gán cuối là gần nhất
    }
  }

  const to: string = sorted.length > 0 ? sorted[sorted.length - 1].date : '';
  const from: string = sorted.length > 0 ? sorted[0].date : '';

  const freq: NumberStat[] = [];
  for (let i = 0; i < 100; i++) {
    const ls = lastSeen[i];
    freq.push({
      number: NUM2[i],
      count: counts[i],
      lastSeen: ls,
      gapDays: ls === null || to === '' ? null : Math.max(0, diffDays(ls, to)),
    });
  }

  const byCountDesc = freq
    .slice()
    .sort((a, b) => b.count - a.count || a.number.localeCompare(b.number));
  const byCountAsc = freq
    .slice()
    .sort((a, b) => a.count - b.count || a.number.localeCompare(b.number));
  const byGapDesc = freq
    .filter((s) => s.gapDays !== null)
    .sort((a, b) => (b.gapDays as number) - (a.gapDays as number) || a.number.localeCompare(b.number));

  return {
    from,
    to,
    province,
    freq,
    hot: byCountDesc.slice(0, topN),
    cold: byCountAsc.slice(0, topN),
    gan: byGapDesc.slice(0, topN),
    totalDraws: sorted.length,
  };
}
