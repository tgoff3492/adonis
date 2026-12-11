/* Meritum nutrition engine: daily targets from body data, activity, training plan and goal.
   Runs entirely on the phone. Shared by index.html and lab.html. */
(function (root) {
"use strict";

const LB = 0.45359237, IN = 2.54;
const round = (n, s) => Math.round(n / (s || 1)) * (s || 1);

function dateNum(s) { const [y, m, d] = s.split("-").map(Number); return Date.UTC(y, m - 1, d); }
function daysBetween(a, b) { return Math.round((dateNum(a) - dateNum(b)) / 864e5); }

/* ---------- body fat ---------- */
// U.S. Navy circumference method (inches). Returns % or null.
function navyBF(sex, heightIn, waist, neck, hips) {
  if (!heightIn || !waist || !neck) return null;
  let bf;
  if (sex === "female") {
    if (!hips || waist + hips - neck <= 0) return null;
    bf = 163.205 * Math.log10(waist + hips - neck) - 97.684 * Math.log10(heightIn) - 78.387;
  } else {
    if (waist - neck <= 0) return null;
    bf = 86.010 * Math.log10(waist - neck) - 70.041 * Math.log10(heightIn) + 36.76;
  }
  if (!isFinite(bf)) return null;
  return Math.max(3, Math.min(60, bf));
}
// Skinfold calipers: Jackson-Pollock 3-site body density, then the Siri equation. Folds in millimeters.
// Men: chest, abdomen, thigh. Women: triceps, suprailiac, thigh. Returns % or null.
const CALIPER_SITES = {
  male: [["chest", "Chest", "Diagonal fold halfway between the front of your armpit and your nipple"],
         ["abdomen", "Abdomen", "Vertical fold about 1 inch to the right of your belly button"],
         ["thigh", "Thigh", "Vertical fold on the front of your thigh, halfway between hip crease and kneecap"]],
  female: [["triceps", "Triceps", "Vertical fold on the back of your upper arm, halfway between shoulder and elbow"],
           ["suprailiac", "Hip (suprailiac)", "Diagonal fold just above the front of your hip bone"],
           ["thigh", "Thigh", "Vertical fold on the front of your thigh, halfway between hip crease and kneecap"]]
};
function caliperBF(sex, age, folds) {
  const sites = CALIPER_SITES[sex === "female" ? "female" : "male"];
  const vals = sites.map(([k]) => +(folds || {})[k]);
  if (!(+age > 0) || vals.some(v => !(v > 0 && v < 100))) return null;
  const s = vals.reduce((a, b) => a + b, 0);
  const bd = sex === "female"
    ? 1.0994921 - 0.0009929 * s + 0.0000023 * s * s - 0.0001392 * age
    : 1.10938 - 0.0008267 * s + 0.0000016 * s * s - 0.0002574 * age;
  const bf = 495 / bd - 450;
  if (!isFinite(bf)) return null;
  return Math.max(3, Math.min(60, bf));
}

/* ---------- pregnancy ---------- */
// Weeks pregnant on a given date from the due date (40 weeks).
function gestWeeks(dueDate, on) {
  if (!dueDate) return null;
  return 40 - daysBetween(dueDate, on) / 7;
}
function trimesterOf(dueDate, on) {
  const w = gestWeeks(dueDate, on);
  if (w == null) return null;
  return w < 14 ? 1 : w < 28 ? 2 : 3;
}

/* ---------- activity ---------- */
const LIFE = { sit: 1.25, some: 1.35, most: 1.45, physical: 1.6 };
const LIFE_LBL = { sit: "Mostly sitting", some: "On my feet some", most: "On my feet most of the day", physical: "Physical job" };
const CUT = { steady: 0.005, moderate: 0.0075, aggressive: 0.01 };
const BULK = { slow: 0.0025, standard: 0.005 };

/* Inputs:
   p = { sex, age, heightIn, weight, bfMode: "known"|"tape"|"skip", bf, waist, neck, hips,
         life, goal: "cut"|"maintain"|"bulk", pace, carbs: "same"|"cycle",
         status: "none"|"pregnant"|"breastfeeding", dueDate, babyMonths }
   o = { today: "YYYY-MM-DD", trainingDays: 0-7, weight (latest 7-day average, optional),
         bf (latest logged %, optional), waist (latest logged, optional),
         adj (accepted calorie adjustment), cut: {start, weeks} | null, ramp: {start, from, days} | null } */
function compute(p, o) {
  o = o || {};
  const notes = [];
  const sex = p.sex === "female" ? "female" : "male";
  const weight = +o.weight || +p.weight;
  const hIn = +p.heightIn;
  const kg = weight * LB, cm = hIn * IN;
  const today = o.today || new Date().toISOString().slice(0, 10);

  // body fat: newest logged value > tape (with newest waist) > known > none
  let bf = null, bfSource = "";
  if (o.bf) { bf = +o.bf; bfSource = "your latest check-in"; }
  else if (p.bfMode === "tape") {
    bf = navyBF(sex, hIn, +o.waist || +p.waist, +p.neck, +p.hips);
    if (bf != null) bfSource = "tape measurements";
  } else if (p.bfMode === "known" && +p.bf) { bf = +p.bf; bfSource = "what you entered"; }

  const bmi = kg / Math.pow(cm / 100, 2);

  // resting burn
  let bmr, bmrHow;
  if (bf != null) { const lbm = kg * (1 - bf / 100); bmr = 370 + 21.6 * lbm; bmrHow = "Katch-McArdle (uses lean mass)"; }
  else { bmr = 10 * kg + 6.25 * cm - 5 * (+p.age || 30) + (sex === "male" ? 5 : -161); bmrHow = "Mifflin-St Jeor"; }

  const td = Math.max(0, Math.min(7, +o.trainingDays || 0));
  const mult = Math.min(1.9, (LIFE[p.life] || 1.3) + 0.06 * td);
  // o.tdee: maintenance learned from this person's own food log, weigh-ins and wearable (calibrate below)
  const learned = +o.tdee > 0;
  const tdee = learned ? +o.tdee : bmr * mult;

  // status
  const status = sex === "female" ? (p.status || "none") : "none";
  let tri = null, extra = 0, goal = p.goal || "maintain", pace = p.pace;
  if (status === "pregnant") {
    tri = trimesterOf(p.dueDate, today) || 1;
    extra = tri === 1 ? 0 : tri === 2 ? 340 : 450;
    if (goal !== "maintain") { notes.push("Pregnancy isn't the time to cut or bulk, so your targets are set to support you and your baby."); goal = "maintain"; }
  }
  if (status === "breastfeeding") {
    extra = (+p.babyMonths || 0) >= 6 ? 400 : 330;
    if (goal === "cut" && pace !== "steady") { pace = "steady"; notes.push("While breastfeeding, cuts are limited to the steady pace to protect your milk supply."); }
    if (goal === "bulk") goal = "maintain";
  }

  // cut window from the "Start a cut" button
  let cutInfo = null;
  if (o.cut && o.cut.start && status !== "pregnant") {
    const day = daysBetween(today, o.cut.start);
    const total = o.cut.weeks * 7;
    if (day >= 0 && day < total) { goal = "cut"; pace = o.cut.pace || pace || "steady"; if (status === "breastfeeding") pace = "steady"; cutInfo = { week: Math.floor(day / 7) + 1, weeks: o.cut.weeks, daysLeft: total - day }; }
    else if (day >= total) cutInfo = { done: true, weeks: o.cut.weeks };
  }

  let delta = 0;
  if (goal === "cut") delta = -(weight * (CUT[pace] || CUT.steady)) * 500;
  // bulk: 0.25-0.5% of body weight a week, from a surplus no bigger than ~20% of maintenance (Iraki et al., 2019)
  if (goal === "bulk") delta = Math.min((weight * (BULK[pace] || BULK.slow)) * 500, tdee * 0.2);
  if (goal === "bulk" && ((bf != null && bf > (sex === "male" ? 25 : 32)) || (bf == null && bmi >= 30)))
    notes.push("Bulking research is done on lean lifters. At your current body fat, eating at maintenance or a small cut while you train usually builds muscle with less fat gain. You can switch your goal any time.");

  let cal = tdee + delta + extra + (+o.adj || 0);

  // gradual step back up after a cut
  let rampInfo = null;
  if (o.ramp && o.ramp.start) {
    const d = daysBetween(today, o.ramp.start);
    if (d >= 0 && d < o.ramp.days) {
      const t = (d + 1) / o.ramp.days;
      cal = o.ramp.from + (cal - o.ramp.from) * t;
      rampInfo = { day: d + 1, days: o.ramp.days };
    }
  }

  // safety floors
  let floor = Math.max(bmr, sex === "male" ? 1500 : 1200);
  if (status === "breastfeeding") floor = Math.max(floor, 1800);
  if (status === "pregnant") floor = Math.max(floor, tdee + extra);
  if (cal < floor) { cal = floor; if (goal === "cut") notes.push("Your cut is capped so calories never drop below what your body burns at rest."); }
  cal = round(cal, 10);

  // macros. Research basis (see tests/research-audit.js for the checks):
  //   protein 1.6-2.2 g/kg building or maintaining (Morton 2018, ISSN 2017, Iraki 2019);
  //   2.3-3.1 g/kg of LEAN mass on a cut (Helms 2014); fat 20-35% of calories (IOM AMDR), 15-30% on a cut (Helms 2014);
  //   pregnancy/breastfeeding carbs at least the RDA (175 / 210 g).
  let protein;
  const lbmLb = bf != null ? weight * (1 - bf / 100) : null;
  const highBF = bf != null && (sex === "male" ? bf > 30 : bf > 38);
  const nursing = status === "pregnant" || status === "breastfeeding";
  if (highBF) protein = lbmLb * 1.2;
  else if (goal === "cut" && !nursing) protein = lbmLb != null ? Math.min(weight * 1.0, lbmLb * 1.3) : weight * 1.0;  // 1.3 g/lb lean ≈ 2.9 g/kg lean
  else protein = weight * 0.85;
  // at low calories a body-weight target can crowd out everything else: keep protein under 40% of calories on a cut
  // (35% otherwise, the IOM range), but never below 1.6 g/kg (Morton 2018) or the lean-mass target for high body fat
  const pFloor = highBF ? lbmLb * 1.0 : kg * 1.6;   // 1.0 g/lb lean ≈ 2.2 g/kg lean; 1.6 g/kg body weight
  protein = Math.max(Math.min(protein, cal * (goal === "cut" ? 0.40 : 0.35) / 4), Math.min(protein, pFloor));
  protein = round(protein, 5);
  let fat = weight * (goal === "cut" ? 0.35 : 0.4);
  fat = Math.min(fat, cal * (goal === "cut" ? 0.30 : 0.35) / 9);        // heavier people: keep fat inside the ranges
  const minFatPct = nursing ? 0.25 : 0.2;
  fat = Math.max(fat, cal * minFatPct / 9, kg * 0.5);
  fat = round(fat, 5);
  let carbs = (cal - protein * 4 - fat * 9) / 4;
  const carbFloor = status === "pregnant" ? 175 : status === "breastfeeding" ? 210 : 50;
  if (carbs < carbFloor) {
    // make room for carbs: protein down toward the RDA-plus level, then fat down to its minimum
    const pMin = round(kg * (nursing ? 1.3 : 1.6), 5);
    const need = (carbFloor - carbs) * 4;
    const fromP = Math.min(need, Math.max(0, (protein - pMin) * 4));
    protein = round(protein - fromP / 4, 5);
    const fatMin = Math.max(cal * minFatPct / 9, kg * 0.5);
    const fromF = Math.min(need - fromP, Math.max(0, (fat - fatMin) * 9));
    fat = round(fat - fromF / 9, 5);
    carbs = (cal - protein * 4 - fat * 9) / 4;
    if (carbs < carbFloor && nursing) { cal = round(cal + (carbFloor - carbs) * 4, 10); carbs = carbFloor; notes.push("Calories are set a little higher so you get enough carbs for you and your baby."); }
  }
  carbs = round(Math.max(carbs, 0), 5);

  let carbsTrain = carbs, carbsRest = carbs;
  if (p.carbs === "cycle" && td > 0 && td < 7) {
    const x = Math.min(0.15, 0.2 * (7 - td) / td); // rest days never drop below ~80% of the average
    carbsTrain = round(carbs * (1 + x), 5);
    carbsRest = round((carbs * 7 - carbsTrain * td) / (7 - td), 5);
  }

  return {
    cal, protein, fat, carbs, carbsTrain, carbsRest, cycle: p.carbs === "cycle",
    bmr: round(bmr, 10), tdee: round(tdee, 10), mult: Math.round(mult * 100) / 100, bmrHow, learned,
    bf: bf != null ? Math.round(bf * 10) / 10 : null, bfSource, bmi: Math.round(bmi * 10) / 10,
    weight: Math.round(weight * 10) / 10, goal, pace, delta: round(delta, 10), extra,
    status, trimester: tri, gestWeeks: status === "pregnant" ? Math.floor(gestWeeks(p.dueDate, today)) : null,
    cut: cutInfo, ramp: rampInfo, notes, lifeLbl: LIFE_LBL[p.life] || ""
  };
}

/* ---------- weekly check: does the scale trend match the goal? ----------
   weights: [{d:"YYYY-MM-DD", w:Number}] sorted. Returns a suggestion or null. */
function trendCheck(weights, goal, pace, today, weightNow) {
  const inRange = (from, to) => weights.filter(x => { const k = daysBetween(today, x.d); return k >= from && k <= to; });
  const recent = inRange(0, 6), prior = inRange(7, 13);
  if (recent.length < 4 || prior.length < 4) return null;
  const avg = a => a.reduce((s, x) => s + x.w, 0) / a.length;
  const change = avg(recent) - avg(prior); // lb per week
  const w = weightNow || avg(recent);
  let target = 0;
  if (goal === "cut") target = -w * (CUT[pace] || CUT.steady);
  if (goal === "bulk") target = w * (BULK[pace] || BULK.slow);
  const r = { change: Math.round(change * 10) / 10, target: Math.round(target * 10) / 10 };
  if (goal === "cut") {
    if (change > target * 0.5) return { ...r, adj: -150, why: "You're losing weight slower than planned" };
    if (change < target * 1.5) return { ...r, adj: 150, why: "You're losing weight faster than planned, which can cost muscle" };
  } else if (goal === "bulk") {
    if (change < target * 0.5) return { ...r, adj: 150, why: "You're gaining slower than planned" };
    if (change > target * 1.75) return { ...r, adj: -150, why: "You're gaining faster than planned, which adds more fat" };
  } else {
    if (Math.abs(change) > w * 0.005) return { ...r, adj: change > 0 ? -150 : 150, why: change > 0 ? "Your weight is creeping up" : "Your weight is drifting down" };
  }
  return null;
}

/* ---------- wearable recalibration ----------
   How far off is this person's watch? Energy in minus energy stored is what they really burned:
     burned = eaten − stored,  stored = the weight trend × ~3,500 cal per lb
   (or, with body fat readings near both ends, fat change × 3,500 + lean change × ~830, so a recomp,
   where the scale barely moves, still counts). The watch's share of that is its active calories:
     burned = resting burn + k × watch active + ~10% of what's eaten (digestion)
   k is the person's own correction for the watch (0.85 = it reads ~15% high for them).
   days:    [{ d, eaten, active }] the window, oldest first. eaten = 0 on days not fully logged; active = 0 with no watch data
   weights: [{ d, w }] sorted; bfs: [{ d, bf }] sorted (optional); bmr: resting burn
   Returns null when the data can't support it, else { k, raw, burned, eaten, active, stored, n, lbPerWeek, recomp } */
const FAT_CAL = 3500, LEAN_CAL = 830, TEF = 0.1;
function calibrate(days, weights, bfs, bmr, opts) {
  opts = opts || {};
  if (!days.length || !(bmr > 0)) return null;
  const good = days.filter(x => x.eaten > 0 && x.active > 0);
  if (good.length < (opts.minDays || 14)) return null;
  const first = days[0].d, last = days[days.length - 1].d;
  const ws = weights.filter(x => x.d >= first && x.d <= last);
  if (ws.length < 8 || daysBetween(ws[ws.length - 1].d, ws[0].d) < 14) return null;
  const mean = a => a.reduce((t, v) => t + v, 0) / a.length;
  const xs = ws.map(x => daysBetween(x.d, first)), ys = ws.map(x => x.w), mx = mean(xs), my = mean(ys);
  const sxx = xs.reduce((t, x) => t + (x - mx) * (x - mx), 0);
  if (!sxx) return null;
  const slope = xs.reduce((t, x, i) => t + (x - mx) * (ys[i] - my), 0) / sxx;   // lb per day
  const fit = d => my + slope * (daysBetween(d, first) - mx);
  let stored = slope * FAT_CAL, recomp = false;
  const near = (d) => (bfs || []).filter(b => Math.abs(daysBetween(b.d, d)) <= 7 && b.bf > 3 && b.bf < 60);
  const b0 = near(first)[0], b1 = near(last).slice(-1)[0];
  if (b0 && b1 && daysBetween(b1.d, b0.d) >= 14) {
    const w0 = fit(b0.d), w1 = fit(b1.d), f0 = w0 * b0.bf / 100, f1 = w1 * b1.bf / 100, span = daysBetween(b1.d, b0.d);
    stored = (f1 - f0) / span * FAT_CAL + ((w1 - f1) - (w0 - f0)) / span * LEAN_CAL;
    recomp = true;
  }
  const eaten = mean(good.map(x => x.eaten)), active = mean(good.map(x => x.active));
  const burned = eaten - stored;
  const raw = (burned - TEF * eaten - bmr) / active;
  if (!(raw > 0.1 && raw < 1.8)) return null;   // far outside what watches do: usually missed food logs, so don't learn from it
  const k = Math.max(0.4, Math.min(1.3, raw));
  return { k, raw, burned: Math.round(burned), eaten: Math.round(eaten), active: Math.round(active), stored: Math.round(stored),
           n: good.length, lbPerWeek: Math.round(slope * 7 * 100) / 100, recomp };
}
/* maintenance from a calibrated watch: resting burn + k × recent active calories, plus digestion */
function learnedTdee(bmr, k, active) { return (bmr + k * active) / (1 - TEF); }

root.AdonisNutrition = { compute, trendCheck, calibrate, learnedTdee, navyBF, caliperBF, CALIPER_SITES,trimesterOf, gestWeeks, daysBetween };
})(typeof window !== "undefined" ? window : globalThis);
