/**
 * Property-based testing harness with deterministic PRNG (Mulberry32).
 */

/** Deterministic 32-bit PRNG (Mulberry32). */
export function mulberry32(a: number): () => number {
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Generate integer in [min, max] inclusive. */
export function int(rng: () => number, min: number, max: number): number {
  return Math.floor(rng() * (max - min + 1)) + min;
}

/** Pick random element from array. */
export function pick<T>(rng: () => number, arr: T[]): T {
  return arr[int(rng, 0, arr.length - 1)];
}

/** Shuffle array in-place (Fisher-Yates). */
export function shuffle<T>(rng: () => number, arr: T[]): T[] {
  for (let i = arr.length - 1; i > 0; i--) {
    const j = int(rng, 0, i);
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

/** Generate random date string "DD-MM-YYYY" between 2024-01-01 and 2026-12-31. */
export function randomDate(rng: () => number): string {
  const y = int(rng, 2024, 2026);
  const m = int(rng, 1, 12);
  const dim = new Date(y, m, 0).getDate();
  const d = int(rng, 1, dim);
  return `${d.toString().padStart(2, '0')}-${m.toString().padStart(2, '0')}-${y}`;
}

/** Generate random loto number "00"-"99". */
export function randomLoto(rng: () => number): string {
  return int(rng, 0, 99).toString().padStart(2, '0');
}

/** Generate random province name from XSMN schedule. */
export function randomProvince(rng: () => number): string {
  const provinces = [
    'An Giang', 'Bà Rịa‑Vũng Tàu', 'Bạc Liêu', 'Bến Tre', 'Bình Dương', 'Bình Phước',
    'Bình Thuận', 'Cà Mau', 'Cần Thơ', 'Đà Nẵng', 'Đồng Nai', 'Đồng Tháp', 'Hậu Giang',
    'Hồ Chí Minh', 'Kiên Giang', 'Long An', 'Nam Định', 'Ninh Thuận', 'Phú Yên',
    'Sóc Trăng', 'Tây Ninh', 'Tiền Giang', 'Trà Vinh', 'Vĩnh Long',
  ];
  return pick(rng, provinces);
}

/** Property test runner. */
export async function runProps(
  seed: number,
  props: Array<{
    name: string;
    test: (rng: () => number, assert: (cond: boolean, msg: string) => void) => void | Promise<void>;
  }>,
  iterations = 1000,
): Promise<{ passed: string[]; failed: Array<{ name: string; error: string }> }> {
  const passed: string[] = [];
  const failed: Array<{ name: string; error: string }> = [];

  for (const prop of props) {
    let ok = true;
    let error = '';
    const rng = mulberry32(seed);
    const assert = (cond: boolean, msg: string) => {
      if (!cond) {
        ok = false;
        error = msg;
        throw new Error(msg); // break early
      }
    };
    try {
      for (let i = 0; i < iterations; i++) {
        await prop.test(mulberry32(seed + i), assert);
      }
      if (ok) passed.push(prop.name);
    } catch (e: any) {
      failed.push({ name: prop.name, error: e.message || String(e) });
    }
  }

  return { passed, failed };
}
