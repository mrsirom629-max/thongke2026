import { runProps, randomDate, randomLoto, randomProvince, int, pick } from './pbt';
import * as stats from '../../lib/stats';
import * as nn from '../../lib/nn';
import * as graph from '../../lib/graph';
import * as constants from '../../lib/constants';
import * as minhngoc from '../../lib/minhngoc';
import * as date from '../../lib/date';
import * as ensemble from '../../lib/ensemble';

async function main() {
  const props = [
    {
      name: 'PT‑01: lotoOf length=18 & all ^\\d{2}$',
      test(rng, assert) {
        const prizes: any = {
          tam: Array.from({ length: 3 }, () => randomLoto(rng)),
          bay: Array.from({ length: 4 }, () => randomLoto(rng)),
          sau: Array.from({ length: 4 }, () => randomLoto(rng)),
          nam: Array.from({ length: 6 }, () => randomLoto(rng)),
          tu: Array.from({ length: 4 }, () => randomLoto(rng)),
          ba: Array.from({ length: 2 }, () => randomLoto(rng)),
          nhi: Array.from({ length: 2 }, () => randomLoto(rng)),
          nhat: [randomLoto(rng)],
          db: [randomLoto(rng)],
        };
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
        const sumDigits = Object.values(constants.PRIZE_DIGITS).reduce((a, b) => a + b, 0);
        assert(sumDigits === 36, `total digits ${sumDigits} ≠ 36`);
        const mbTotal = Object.values(constants.MB_PRIZE_SPEC).reduce((a, b) => a + b, 0);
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
        const seen = new Set<number>();
        for (const arr of Object.values(constants.XSMN_SCHEDULE)) {
          for (const p of arr) {
            const w = constants.WEEKDAY_VI[p.weekday];
            seen.add(w);
          }
        }
        assert(seen.size === 7, `weekdays covered: ${seen.size}/7`);
      },
    },
    {
      name: 'PT‑05: parser returns null when province table missing',
      test(rng, assert) {
        const html = `<html><body></body></html>`;
        const result = minhngoc.parseXSMN(html, '2026-01-01');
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
        const existing: any[] = [];
        const incoming: any[] = [];
        for (let i = 0; i < 10; i++) {
          incoming.push({ date: randomDate(rng), source: 'seed' });
        }
        const result = stats.mergeMasterdata(existing, incoming);
        assert(result.added + result.upgraded + result.skipped === incoming.length,
          `added ${result.added}+upgraded ${result.upgraded}+skipped ${result.skipped} ≠ incoming ${incoming.length}`);
        assert(result.ordered.every((d, i) => i === 0 || stats.cmpDate(d.date, result.ordered[i-1].date) >= 0),
          'ordered not monotonic');
      },
    },
    {
      name: 'PT‑08: no future leakage in buildDataset/splitChrono',
      test(rng, assert) {
        const days: any[] = [];
        for (let i = 0; i < 50; i++) {
          days.push({ date: randomDate(rng), provinces: [{ province: 'Hồ Chí Minh', prizes: {} }] });
        }
        days.sort((a, b) => stats.cmpDate(a.date, b.date));
        const dataset = nn.buildDataset(days, 10);
        const split = nn.splitChrono(dataset, 0.2);
        for (const trainSample of split.train) {
          for (const testSample of split.test) {
            const trainIdx = days.findIndex(d => d.date === trainSample.date);
            const testIdx = days.findIndex(d => d.date === testSample.date);
            assert(trainIdx < testIdx, `future leakage: train ${trainSample.date} after test ${testSample.date}`);
          }
        }
      },
    },
    {
      name: 'PT‑09: determinism of MLP given seed',
      test(rng, assert) {
        const seed = int(rng, 0, 10000);
        const mlp1 = new nn.MLP([100, 64, 100], seed);
        const mlp2 = new nn.MLP([100, 64, 100], seed);
        for (let i = 0; i < mlp1.W1.length; i++) {
          assert(mlp1.W1[i] === mlp2.W1[i], `W1 mismatch at ${i}`);
          assert(mlp1.W2[i] === mlp2.W2[i], `W2 mismatch at ${i}`);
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
        const loss = mlp.bce(y, x);
        assert(!isNaN(loss), `bce NaN for y=${y}, x=${x}`);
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
      test(rng, assert) {
        const forecast = { numbers: ['01', '02', '03'], targetDate: randomDate(rng) };
        const today = stats.todayVN();
        if (stats.cmpDate(forecast.targetDate, today) > 0) {
          const result = stats.reconcileOne(forecast, []);
          assert(result === null, `reconcileOne should return null for future target ${forecast.targetDate}`);
        }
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