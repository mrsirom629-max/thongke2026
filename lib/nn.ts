/**
 * Lab mạng nơ-ron — MLP viết tay từ đầu, không dùng thư viện ngoài.
 * Mục đích: THỰC HÀNH kỹ thuật (khởi tạo, lan truyền xuôi/ngược, SGD, BCE),
 * KHÔNG phải để dự đoán xổ số (các kỳ quay là ngẫu nhiên độc lập).
 *
 * HIỆU NĂNG: fit() dùng Float64Array đệm tái sử dụng + bảng offset hàng,
 * giữ nguyên công thức số học so với bản mảng lồng (kiểm chứng trong
 * scripts/props — PT-09 determinism, PT-13 tương đương số học).
 */
import type { DayResult } from './types';
import { analysisProvinces, LOTO_ORD } from './stats';

/** PRNG mulberry32 — tái lặp được từ seed, dùng cho khởi tạo trọng số. */
export function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** 2 chữ số cuối của một giải (lô tô). "028" -> 28, "07" -> 7. */
function last2(s: string): number {
  const n = parseInt(s.trim().slice(-2), 10);
  return Number.isNaN(n) ? -1 : n;
}

/** Trích mọi số lô tô (00–99) trong một ngày: 2 tỉnh đầu tiên, 2 chữ số cuối mỗi giải. */
export function lotoOfDay(day: DayResult): number[] {
  const out: number[] = [];
  for (const p of analysisProvinces(day)) {
    for (const g of LOTO_ORD) {
      for (const s of p.prizes[g]) {
        const n = last2(s);
        if (n >= 0) out.push(n);
      }
    }
  }
  return out;
}

/** "DD-MM-YYYY" -> số YYYYMMDD để sắp xếp thời gian. */
function dateKey(d: string): number {
  const [dd, mm, yyyy] = d.split('-').map(Number);
  return yyyy * 10000 + mm * 100 + dd;
}

/**
 * Mạng perceptron nhiều tầng (MLP): sigmoid mỗi tầng, khởi tạo Xavier,
 * hàm mất mát BCE, tối ưu SGD theo batch đầy đủ.
 */
export class MLP {
  private sizes: number[];
  /** W[l]: ma trận (sizes[l+1] x sizes[l]) — tầng l -> l+1 */
  private W: number[][][];
  /** b[l]: vector bias của tầng l+1 */
  private b: number[][];

  constructor(layers: number[], seed: number) {
    if (layers.length < 2) throw new Error('MLP cần ít nhất 2 tầng (input, output).');
    this.sizes = layers.slice();
    const rand = mulberry32(seed);
    this.W = [];
    this.b = [];
    for (let l = 0; l < layers.length - 1; l++) {
      const fanIn = layers[l];
      const fanOut = layers[l + 1];
      const limit = Math.sqrt(6 / (fanIn + fanOut)); // Xavier uniform
      const wl: number[][] = [];
      for (let i = 0; i < fanOut; i++) {
        const row: number[] = [];
        for (let j = 0; j < fanIn; j++) row.push((rand() * 2 - 1) * limit);
        wl.push(row);
      }
      this.W.push(wl);
      this.b.push(new Array(fanOut).fill(0));
    }
  }

  private static sigmoid(z: number): number {
    if (z < -30) return 0; // ổn định số học
    if (z > 30) return 1;
    return 1 / (1 + Math.exp(-z));
  }

  /** Lan truyền xuôi, trả về đầu ra tầng cuối. */
  forward(x: number[]): number[] {
    let a = x.slice();
    for (let l = 0; l < this.W.length; l++) {
      const next: number[] = [];
      for (let i = 0; i < this.W[l].length; i++) {
        let z = this.b[l][i];
        const row = this.W[l][i];
        for (let j = 0; j < row.length; j++) z += row[j] * a[j];
        if (!Number.isFinite(z)) {
          throw new Error(
            `forward: z không hữu hạn tại tầng ${l}, neuron ${i} (z=${z}). Trọng số bị tràn — kiểm lr/dữ liệu.`,
          );
        }
        next.push(MLP.sigmoid(z));
      }
      a = next;
    }
    return a;
  }

  /**
   * Gradient của đầu ra thứ outIdx theo vector đầu vào — dùng để GIẢI THÍCH
   * dự báo: đặc trưng đầu vào nào đẩy điểm của một số lên/xuống mạnh nhất.
   * Lan truyền ngược đạo hàm sigmoid qua các tầng (không cập nhật trọng số).
   * Trả về vector cùng chiều với x: grad[i] = d(score_outIdx)/d(x_i).
   * Nhân với x[i] (gradient × input) sẽ ra "đóng góp" của đặc trưng i.
   */
  inputGrad(x: number[], outIdx: number): number[] {
    // Lan truyền xuôi, giữ lại activation từng tầng
    const acts: number[][] = [x.slice()];
    for (let l = 0; l < this.W.length; l++) {
      const next: number[] = [];
      for (let i = 0; i < this.W[l].length; i++) {
        let z = this.b[l][i];
        const row = this.W[l][i];
        for (let j = 0; j < row.length; j++) z += row[j] * acts[l][j];
        next.push(MLP.sigmoid(z));
      }
      acts.push(next);
    }
    const L = this.W.length;
    // delta tại tầng cuối: chỉ lấy đạo hàm của đầu ra outIdx
    let delta = new Array<number>(acts[L].length).fill(0);
    const aOut = acts[L][outIdx];
    delta[outIdx] = aOut * (1 - aOut);
    // Lan truyền ngược về tầng 1
    for (let l = L; l >= 2; l--) {
      const prev = acts[l - 1];
      const next: number[] = new Array<number>(prev.length).fill(0);
      for (let j = 0; j < prev.length; j++) {
        let s = 0;
        for (let i = 0; i < delta.length; i++) s += this.W[l - 1][i][j] * delta[i];
        next[j] = s * prev[j] * (1 - prev[j]);
      }
      delta = next;
    }
    // Gradient theo đầu vào: W[0]^T · delta (đầu vào không qua sigmoid)
    const grad = new Array<number>(x.length).fill(0);
    for (let j = 0; j < x.length; j++) {
      let s = 0;
      for (let i = 0; i < delta.length; i++) s += this.W[0][i][j] * delta[i];
      grad[j] = s;
    }
    return grad;
  }

  /**
   * Huấn luyện SGD full-batch.
   * onEpoch(epoch, loss) gọi sau mỗi epoch — trang lab dùng để vẽ loss curve
   * và chia nhỏ quá trình train (không đơ UI).
   * loss: 'bce' (mặc định, cho bài toán multi-label 0/1) hoặc 'mse' (cho
   * gradient boosting: học phần dư đã map về [0,1]).
   */
  fit(
    X: number[][],
    Y: number[][],
    epochs: number,
    lr: number,
    onEpoch?: (epoch: number, loss: number) => void,
    loss: 'bce' | 'mse' = 'bce',
  ): void {
    const n = X.length;
    if (n === 0 || epochs <= 0) return;
    const L = this.W.length;
    const sizes: number[] = [this.W[0][0].length, ...this.W.map((wl) => wl.length)];
    // Bộ đệm dùng lại — không cấp phát trong vòng lặp
    const acts: Float64Array[] = sizes.map((s) => new Float64Array(s));
    const deltas: Float64Array[] = sizes.map((s) => new Float64Array(s));
    const Wf: Float64Array[] = this.W.map((wl) => Float64Array.from(wl.flat()));
    const bf: Float64Array[] = this.b.map((bl) => Float64Array.from(bl));
    const rowOff: number[][] = this.W.map((wl) => wl.map((_, i) => i * wl[0].length));
    const eps = 1e-12;

    for (let ep = 0; ep < epochs; ep++) {
      let lossSum = 0;
      for (let s = 0; s < n; s++) {
        const y = Y[s];
        acts[0].set(X[s]);
        // --- forward ---
        for (let l = 0; l < L; l++) {
          const a = acts[l];
          const o = acts[l + 1];
          const w = Wf[l];
          const b = bf[l];
          for (let i = 0; i < o.length; i++) {
            let z = b[i];
            const off = rowOff[l][i];
            for (let j = 0; j < a.length; j++) z += w[off + j] * a[j];
            o[i] = MLP.sigmoid(z);
          }
        }
        const out = acts[L];
        const m = out.length;
        // --- loss ---
        if (loss === 'mse') {
          let ls = 0;
          for (let i = 0; i < m; i++) {
            const d = out[i] - y[i];
            ls += d * d;
          }
          lossSum += ls / m;
        } else {
          let ls = 0;
          for (let i = 0; i < m; i++) {
            const p = out[i] < eps ? eps : out[i] > 1 - eps ? 1 - eps : out[i];
            ls += -(y[i] * Math.log(p) + (1 - y[i]) * Math.log(1 - p));
          }
          lossSum += ls / m;
        }
        // --- delta tầng cuối ---
        const dzL = deltas[L];
        if (loss === 'mse') {
          for (let i = 0; i < m; i++) {
            const a = out[i];
            dzL[i] = (2 * (a - y[i]) * a * (1 - a)) / m;
          }
        } else {
          for (let i = 0; i < m; i++) dzL[i] = (out[i] - y[i]) / m;
        }
        // --- backward + SGD ---
        for (let l = L - 1; l >= 0; l--) {
          const aPrev = acts[l];
          const dz = deltas[l + 1];
          for (let i = 0; i < dz.length; i++) {
            const step = lr * dz[i];
            if (step === 0) continue;
            const off = rowOff[l][i];
            for (let j = 0; j < aPrev.length; j++) Wf[l][off + j] -= step * aPrev[j];
            bf[l][i] -= step;
          }
          if (l > 0) {
            const dzPrev = deltas[l];
            const a = acts[l];
            dzPrev.fill(0);
            for (let i = 0; i < dz.length; i++) {
              const d = dz[i];
              if (d === 0) continue;
              const off = rowOff[l][i];
              for (let j = 0; j < dzPrev.length; j++) dzPrev[j] += Wf[l][off + j] * d;
            }
            for (let j = 0; j < dzPrev.length; j++) dzPrev[j] *= a[j] * (1 - a[j]);
          }
        }
      }
      if (onEpoch) onEpoch(ep, lossSum / n);
    }
    // Ghi ngược về this.W / this.b để forward() / inputGrad() vẫn dùng mảng gốc
    for (let l = 0; l < L; l++) {
      const w = Wf[l];
      const wl = this.W[l];
      for (let i = 0; i < wl.length; i++) {
        const off = rowOff[l][i];
        for (let j = 0; j < wl[i].length; j++) wl[i][j] = w[off + j];
      }
      const b = bf[l];
      const bl = this.b[l];
      for (let i = 0; i < bl.length; i++) bl[i] = b[i];
    }
  }
}

export interface Dataset {
  X: number[][];
  Y: number[][];
}

/**
 * Dựng dataset từ kết quả các ngày.
 * - Sắp xếp ngày tăng dần theo thời gian.
 * - Feature: vector 100 chiều = tần suất từng đài (0→1) của các số 00–99
 *   trong `lookback` kỳ quay gần nhất (dùng 2 chữ số cuối mỗi giải).
 * - Label: vector 100 chiều multi-hot = các số lô tô xuất hiện ở kỳ TIẾP THEO.
 * - Mỗi mẫu chỉ dùng các kỳ quá khứ -> KHÔNG leakage; giữ thứ tự thời gian
 *   (không shuffle ngẫu nhiên toàn cục).
 */
export function buildDataset(days: DayResult[], lookback: number): Dataset {
  const sorted = days.slice().sort((a, b) => dateKey(a.date) - dateKey(b.date));
  const lotos = sorted.map(lotoOfDay);
  const X: number[][] = [];
  const Y: number[][] = [];
  for (let i = lookback; i < sorted.length; i++) {
    const counts = new Array(100).fill(0);
    let total = 0;
    for (let j = i - lookback; j < i; j++) {
      for (const n of lotos[j]) {
        counts[n]++;
        total++;
      }
    }
    X.push(counts.map((c) => (total > 0 ? c / total : 0)));
    const y = new Array(100).fill(0);
    for (const n of lotos[i]) y[n] = 1;
    Y.push(y);
  }
  return { X, Y };
}

export interface Split {
  Xtr: number[][];
  Ytr: number[][];
  Xte: number[][];
  Yte: number[][];
}

/**
 * Chia theo thời gian: train = quá khứ, test = tương lai (không shuffle).
 * BẤT BIẾN: không bao giờ trùng mẫu giữa train và test; n = 0 → cả hai rỗng;
 * n = 1 → train có mẫu duy nhất, test rỗng.
 */
export function splitChrono(X: number[][], Y: number[][], testRatio = 0.3): Split {
  const n = X.length;
  if (n === 0) return { Xtr: [], Ytr: [], Xte: [], Yte: [] };
  if (n === 1) return { Xtr: X, Ytr: Y, Xte: [], Yte: [] };
  const nTest = Math.max(1, Math.floor(n * testRatio));
  const nTrain = n - nTest;
  return {
    Xtr: X.slice(0, nTrain),
    Ytr: Y.slice(0, nTrain),
    Xte: X.slice(nTrain),
    Yte: Y.slice(nTrain),
  };
}

/**
 * Chỉ số của k giá trị lớn nhất (sắp xếp giảm dần theo giá trị).
 * Dùng selection O(n·k) trên mảng 100 phần tử — nhanh hơn sort toàn mảng
 * và không phụ thuộc tie-break của Array#sort.
 */
export function topK(v: number[], k: number): number[] {
  const kk = Math.max(0, Math.min(k, v.length));
  const out: number[] = [];
  for (let i = 0; i < v.length; i++) {
    const val = v[i];
    let pos = out.length;
    while (pos > 0 && (v[out[pos - 1]] < val || (v[out[pos - 1]] === val && out[pos - 1] > i))) pos--;
    if (pos >= kk) continue;
    out.splice(pos, 0, i);
    if (out.length > kk) out.pop();
  }
  return out;
}
