/* checks for the wearable recalibration (nutrition.js calibrate) on made-up people with known answers */
require("../nutrition.js");
const N = globalThis.AdonisNutrition;
let pass = 0, fail = 0;
const ok = (c, m) => { if (c) pass++; else { fail++; console.log("FAIL " + m); } };
const add = (d, n) => { const x = new Date(d + "T12:00:00"); x.setDate(x.getDate() + n); return x.toISOString().slice(0, 10); };
// a person who burns bmr + trueK*active + 10% of food, eats `eat`, logs every day; their weight follows the energy balance
function person({ bmr = 1700, trueK = 0.8, watch = 700, eat = 2300, days = 28, bf = null, leanShare = 0, logEvery = 1 }) {
  const burned = bmr + trueK * watch + 0.1 * eat, start = "2026-11-01";
  const perDay = (eat - burned);   // cal stored per day
  const L = [], W = [], B = [];
  let w = 175;
  for (let i = 0; i < days; i++) {
    const d = add(start, i);
    L.push({ d, eaten: i % logEvery === 0 ? eat : 0, active: watch + (i % 3 - 1) * 60 });
    // recomp: part of the change is lean (830 cal/lb), the rest fat (3500 cal/lb)
    const lb = leanShare ? perDay * (1 - leanShare) / 3500 + perDay * leanShare / 830 : perDay / 3500;
    w += lb;
    if (i % 2 === 0) W.push({ d, w: Math.round(w * 10) / 10 });
  }
  return { L, W, B, burned };
}
// 1) watch reads high: true k 0.8
let p = person({});
let c = N.calibrate(p.L, p.W, [], 1700);
ok(c && Math.abs(c.k - 0.8) < 0.08, "k ≈ 0.8, got " + (c && c.k));
ok(c && Math.abs(c.burned - p.burned) < 60, "burned ≈ " + p.burned + ", got " + (c && c.burned));
// 2) watch reads low: true k 1.1
p = person({ trueK: 1.1, eat: 2700 });
c = N.calibrate(p.L, p.W, [], 1700);
ok(c && Math.abs(c.k - 1.1) < 0.08, "k ≈ 1.1, got " + (c && c.k));
// 3) not enough logged days
p = person({ logEvery: 3 });
ok(N.calibrate(p.L, p.W, [], 1700) === null, "too few logged days → null");
// 4) too few weigh-ins
p = person({});
ok(N.calibrate(p.L, p.W.slice(0, 5), [], 1700) === null, "too few weigh-ins → null");
// 5) missed food logs (eaten far too low) → nonsense k → null
p = person({});
ok(N.calibrate(p.L.map(x => ({ ...x, eaten: x.eaten ? 900 : 0 })), p.W, [], 1700) === null, "under-logged food → null");
// 6) recomp: weight flat, fat down and lean up; body fat readings let it count properly
{
  const start = "2026-11-01", L = [], W = [], days = 28, bmr = 1700, watch = 700, eat = 2250, trueK = 0.85;
  const burned = bmr + trueK * watch + 0.1 * eat;               // ≈ 2520: a ~270 cal/day deficit
  // all of the deficit comes from fat, and some lean is added: fat -x lb, lean +y lb with weight change ~0
  // stored = -270/day = dFat*3500 + dLean*830 with dFat = -dLean → dFat = -270/(3500-830)
  const dFat = -(burned - eat) / (3500 - 830);
  let fat = 175 * 0.22, lean = 175 - fat;
  for (let i = 0; i < days; i++) { const d = add(start, i); L.push({ d, eaten: eat, active: watch }); fat += dFat; lean -= dFat; if (i % 2 === 0) W.push({ d, w: Math.round((fat + lean) * 10) / 10 }); }
  const bfs = [{ d: start, bf: 22 }, { d: add(start, days - 1), bf: Math.round(fat / (fat + lean) * 1000) / 10 }];
  const withBf = N.calibrate(L, W, bfs, bmr), noBf = N.calibrate(L, W, [], bmr);
  ok(withBf && withBf.recomp && Math.abs(withBf.k - 0.85) < 0.1, "recomp with body fat: k ≈ 0.85, got " + (withBf && withBf.k));
  ok(noBf && noBf.k < withBf.k - 0.2, "recomp without body fat reads the watch as far too high (scale is flat): " + (noBf && noBf.k));
}
// 7) clamps
p = person({ trueK: 0.3, eat: 2000 });
c = N.calibrate(p.L, p.W, [], 1700);
ok(!c || c.k >= 0.4, "k never below 0.4");
// 8) learned maintenance
ok(Math.abs(N.learnedTdee(1700, 0.8, 700) - (1700 + 560) / 0.9) < 1, "learnedTdee");
// 9) compute uses a learned maintenance
const base = { sex: "male", age: 33, heightIn: 70, weight: 173, life: "some", goal: "maintain", bfMode: "known", bf: 22 };
const r1 = N.compute(base, { today: "2026-12-11", trainingDays: 5 }), r2 = N.compute(base, { today: "2026-12-11", trainingDays: 5, tdee: 2500 });
ok(r2.tdee === 2500 && r2.learned && !r1.learned && r2.cal === 2500, "compute with o.tdee: " + r2.tdee + " / " + r2.cal);
console.log(`\ncalibrate: ${pass} passed, ${fail} failed`);
if (fail) process.exit(1);
