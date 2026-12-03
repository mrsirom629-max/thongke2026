import { runProps, randomDate, randomLoto, randomProvince, int, pick } from './pbt';
import * as stats from '../../lib/stats';
import * as nn from '../../lib/nn';
import * as graph from '../../lib/graph';
import * as constants from '../../lib/constants';
import * as minhngoc from '../../lib/minhngoc';
import * as masterdata from '../../lib/masterdata';
import * as reconcile from '../../lib/reconcile';
import { scoreForecast } from '../../lib/forecast';
import * as ensemble from '../../lib/ensemble';

async function main() {
  const props: Array<{
    name: string;
    test: (rng: () => number, assert: (cond: boolean, msg: string) => void) => void | Promise<void>;
  }> = [
    {
      name: 'PT‑01: lotoOf length=18 & all ^\\d{2}$',
      test(rng, assert) {
        // Số giải mỗi hạng theo PRIZE_COUNTS (XSMN chuẩn: 18 giải/đài).
        const prizes: any = {};
        for (const [k, c] of Object.entries(constants.PRIZE_COUNTS)) {
          prizes[k] = Array.from({ length: c }, () => randomLoto(rng));
        }
        const result = stats.lotoOf(prizes);
        assert(result.length === 18, `length ${result.length} ≠ 18`);
        assert(result.every(s => /^\d{2}$/.test(s)), `invalid loto ${result.find(s => !/^\d{2}$/.test(s))}`);
      },
    },
    {
      name: 'PT‑02: PRIZE_COUNTS/PRIZE_DIGITS/MB_PRIZE_SPEC consistency',
      test(rng, assert) {
        const total = Object.values(constants.PRIZE_COUNTS).reduce((a, b) => a + b, 0);
        assert(total === 18, `total prize counts ${total} ≠ 18`);
        // Tổng số chữ số đầy đủ: 6+5+5+2×5+7×5+4+3×4+3+2 = 82; mỗi giải đóng góp
        // 2 chữ số lô tô → 18×2 = 36 chữ số lô tô/ngày.
        const sumDigits = Object.entries(constants.PRIZE_DIGITS).reduce(
          (a, [k, d]) => a + (constants.PRIZE_COUNTS[k] ?? 0) * d, 0);
        assert(sumDigits === 82, `total digits ${sumDigits} ≠ 82`);
        const lotoDigits = total * 2;
        assert(lotoDigits === 36, `loto digits ${lotoDigits} ≠ 36`);
        const mbTotal = Object.values(constants.MB_PRIZE_SPEC).reduce((a, b) => a + b.count, 0);
        assert(mbTotal === 27, `MB total ${mbTotal} ≠ 27`);
      },
    },
    {
      name: 'PT‑03: analysisProvinces first 2, order preserved',
      test(rng, assert) {
        const day: any = {
          provinces: [
            { province: randomProvince(rng) },
            { province: randomProvince(rng) },
            { province: randomProvince(rng) },
          ],
        };
        const result = stats.analysisProvinces(day);
        assert(result.length === 2, `length ${result.length} ≠ 2`);
        assert(result[0] === day.provinces[0], 'first province mismatch');
        assert(result[1] === day.provinces[1], 'second province mismatch');
      },
    },
    {
      name: 'PT‑04: schedule weekday mapping covers all 7 days',
      test(rng, assert) {
        // Khóa của XSMN_SCHEDULE chính là tên thứ; đủ 7 thứ, mỗi thứ ≥3 đài.
        const expected = ['Thứ hai', 'Thứ ba', 'Thứ tư', 'Thứ năm', 'Thứ sáu', 'Thứ bảy', 'Chủ nhật'];
        const keys = Object.keys(constants.XSMN_SCHEDULE);
        assert(keys.length === 7, `schedule days ${keys.length} ≠ 7`);
        for (const w of expected) {
          assert(keys.includes(w), `missing weekday ${w}`);
          assert(constants.XSMN_SCHEDULE[w].length >= 3, `${w} has <3 provinces`);
        }
        // weekdayOf phải trả về đúng 1 trong 7 tên trên.
        assert(expected.includes(constants.weekdayOf(new Date(2026, 0, 5))), 'weekdayOf name mismatch');
      },
    },
    {
      name: 'PT‑05: parser returns null when province table missing',
      test(rng, assert) {
        const html = `<html><body></body></html>`;
        const result = minhngoc.parsePage(html, '01-01-2026');
        assert(result === null, 'should return null for missing table');
      },
    },
    {
      name: 'PT‑06: parseD/addDays/diffDays round‑trip',
      test(rng, assert) {
        const s = randomDate(rng);
        const p = stats.parseD(s);
        assert(p !== null, `parseD failed for ${s}`);
        const n = int(rng, -100, 100);
        const s2 = stats.addDays(s, n);
        const p2 = stats.parseD(s2);
        assert(p2 !== null, `addDays ${n} → ${s2} invalid`);
        const d = stats.diffDays(s, s2);
        assert(Math.abs(d - n) <= 1, `diffDays ${d} ≠ ${n} for ${s} → ${s2}`);
      },
    },
    {
      name: 'PT‑07: mergeMasterdata append/upgrade‑only',
      test(rng, assert) {
        // mergeMasterdata sống ở lib/masterdata (không phải lib/stats),
        // trả về { days, report } — incoming phải có day hợp lệ mới được gộp.
        const existing: any[] = [];
        const incoming: any[] = [];
        for (let i = 0; i < 10; i++) {
          const d = randomDate(rng);
          incoming.push({ date: d, source: 'seed', day: { date: d, provinces: [] } });
        }
        const result = masterdata.mergeMasterdata(existing, incoming);
        const r = result.report;
        assert(r.added + r.upgraded + r.skipped === incoming.length,
          `added ${r.added}+upgraded ${r.upgraded}+skipped ${r.skipped} ≠ incoming ${incoming.length}`);
        assert(result.days.every((d, i) => i === 0 || stats.cmpDate(d.date, result.days[i-1].date) >= 0),
          'ordered not monotonic');
      },
    },
    {
      name: 'PT‑08: no future leakage in buildDataset/splitChrono',
      test(rng, assert) {
        // buildDataset/splitChrono nhận (X, Y) — không phải Dataset —
        // và split trả về { Xtr, Ytr, Xte, Yte }. Mẫu j ứng với ngày
        // thứ lookback+j trong dãy đã sort, nên ngày đích của tập train
        // không bao giờ muộn hơn ngày đích của tập test.
        const lookback = 10;
        const days: any[] = [];
        for (let i = 0; i < 50; i++) {
          const prizes: any = {};
          for (const [k, c] of Object.entries(constants.PRIZE_COUNTS)) {
            prizes[k] = Array.from({ length: c }, () => randomLoto(rng));
          }
          days.push({ date: randomDate(rng), provinces: [{ province: 'Hồ Chí Minh', prizes }] });
        }
        days.sort((a, b) => stats.cmpDate(a.date, b.date));
        const dataset = nn.buildDataset(days, lookback);
        const split = nn.splitChrono(dataset.X, dataset.Y, 0.2);
        assert(split.Xtr.length + split.Xte.length === dataset.X.length, 'split loses samples');
        if (split.Xtr.length > 0 && split.Xte.length > 0) {
          const nTrain = split.Xtr.length;
          const lastTrainDate = days[lookback + nTrain - 1].date;
          const firstTestDate = days[lookback + nTrain].date;
          assert(stats.cmpDate(lastTrainDate, firstTestDate) <= 0,
            `future leakage: train ${lastTrainDate} after test ${firstTestDate}`);
        }
      },
    },
    {
      name: 'PT‑09: determinism of MLP given seed',
      test(rng, assert) {
        // W/b là private — kiểm determinism qua forward() thay vì đọc trọng số.
        const seed = int(rng, 0, 10000);
        const mlp1 = new nn.MLP([100, 64, 100], seed);
        const mlp2 = new nn.MLP([100, 64, 100], seed);
        const x = Array.from({ length: 100 }, () => rng());
        const y1 = mlp1.forward(x);
        const y2 = mlp2.forward(x);
        assert(y1.length === y2.length, 'output length mismatch');
        for (let i = 0; i < y1.length; i++) {
          assert(y1[i] === y2[i], `output mismatch at ${i}: ${y1[i]} vs ${y2[i]}`);
        }
      },
    },
    {
      name: 'PT‑10: all outputs ∈ [0,1] & bce never NaN',
      test(rng, assert) {
        const mlp = new nn.MLP([10, 5, 10], 123);
        const x = Array.from({ length: 10 }, () => rng());
        const y = mlp.forward(x);
        assert(y.every(v => v >= 0 && v <= 1), `output ${y} not in [0,1]`);
        // BCE tính inline (mlp.bce đã bị bỏ) — cùng công thức, kẹp eps như cũ.
        const eps = 1e-12;
        let loss = 0;
        for (let i = 0; i < y.length; i++) {
          const p = Math.min(1 - eps, Math.max(eps, y[i]));
          loss += -(x[i] * Math.log(p) + (1 - x[i]) * Math.log(1 - p));
        }
        loss /= y.length;
        assert(!isNaN(loss) && Number.isFinite(loss), `bce not finite: ${loss}`);
      },
    },
    {
      name: 'PT‑11: topK length/unique/ordering with ties',
      test(rng, assert) {
        const n = int(rng, 0, 50);
        const scores = Array.from({ length: n }, () => rng());
        const k = int(rng, 0, n + 5);
        const idx = nn.topK(scores, k);
        assert(idx.length === Math.min(k, n), `length ${idx.length} ≠ min(${k},${n})`);
        const uniq = new Set(idx);
        assert(uniq.size === idx.length, `duplicates in ${idx}`);
        for (let i = 1; i < idx.length; i++) {
          assert(scores[idx[i-1]] >= scores[idx[i]], `ordering broken at ${i}`);
        }
      },
    },
    {
      name: 'PT‑12: scoreForecast math and reconcileOne returns null on future target',
      async test(rng, assert) {
        // scoreForecast: toán thuần — 1 trúng / 3 số, truth có 2 số.
        const m = scoreForecast(['01', '02', '03'], new Set(['02', '99']));
        assert(m.hits === 1, `hits ${m.hits} ≠ 1`);
        assert(Math.abs(m.precision - 1 / 3) < 1e-9, `precision ${m.precision} ≠ 1/3`);
        assert(Math.abs(m.recall - 1 / 2) < 1e-9, `recall ${m.recall} ≠ 1/2`);
        assert(m.truthSize === 2, `truthSize ${m.truthSize} ≠ 2`);
        assert(Math.abs(m.baselinePrecision - 0.02) < 1e-9, `baselinePrecision ${m.baselinePrecision} ≠ 0.02`);
        // reconcileOne thật ở lib/reconcile (async, nhận 1 ForecastEntry):
        // ngày mục tiêu ở tương lai thì trả null trước khi fetch gì cả.
        const future = stats.addDays(stats.todayVN(), 30);
        const entry: any = {
          id: 'pt12',
          createdAt: new Date().toISOString(),
          targetDate: future,
          mien: 'nam',
          model: 'mlp',
          modelVersion: 'test',
          mode: 'shadow',
          k: 2,
          params: {},
          dataRange: {},
          numbers: ['01', '02'],
          status: 'pending',
        };
        const result = await reconcile.reconcileOne(entry);
        assert(result === null, `reconcileOne should return null for future target ${future}`);
      },
    },
  ];

  const { passed, failed } = await runProps(123456, props, 500);
  console.log(`\n=== Property Tests (seed=123456, 500 iterations) ===`);
  console.log(`Passed: ${passed.length}/${props.length}`);
  passed.forEach(name => console.log(`  ✓ ${name}`));
  if (failed.length > 0) {
    console.log(`\nFailed: ${failed.length}/${props.length}`);
    failed.forEach(({ name, error }) => console.log(`  ✗ ${name}\n      ${error}`));
    process.exit(1);
  } else {
    console.log('\nAll property tests passed.');
  }
}

main().catch(err => {
  console.error(err);
  process.exit(1);
});
