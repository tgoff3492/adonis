/* Language and units checks. Run:  node tests/i18n-tests.js */
"use strict";
const fs = require("fs"), path = require("path"), vm = require("vm");
const read = f => fs.readFileSync(path.join(__dirname, "..", f), "utf8");
let pass = 0, fail = 0;
const is = (name, got, want) => { if (got === want) pass++; else { fail++; console.log(`FAIL  ${name}\n      got  ${got}\n      want ${want}`); } };
function load(store, language, files) {
  const w = { localStorage: { getItem: k => store[k] || null, setItem(k, v) { store[k] = v; }, removeItem(k) { delete store[k]; } }, navigator: { language } };
  w.window = w; const c = vm.createContext(w);
  ["lang-pt-BR.js", "i18n.js", ...(files || [])].forEach(f => vm.runInContext(read(f), c));
  return w;
}
// which language starts
is("English phone", load({}, "en-US").MeritumI18n.lang, "en");
is("Brazilian phone", load({}, "pt-BR").MeritumI18n.lang, "pt-BR");
is("own choice wins", load({ "meritum-lang": "en" }, "pt-BR").MeritumI18n.lang, "en");
is("Portuguese starts metric", load({}, "pt-BR").MeritumI18n.metric, true);
is("Portuguese with US units", load({ "meritum-units": "us" }, "pt-BR").MeritumI18n.metric, false);
// English with US units is untouched
const en = load({}, "en-US", ["coach.js", "foods.js"]), pt = load({}, "pt-BR", ["coach.js", "foods.js"]), em = load({ "meritum-units": "metric" }, "en-US").MeritumI18n;
for (const s of ["Last time: 135 lb × 8.", "33.5 in waist", "3.1 mi", "Heat the oven to 425°F. ..", "Weight (lb)"]) is("English unchanged: " + s, en.MeritumI18n.t(s), s);
const T = pt.MeritumI18n.t;
is("weights in kg", T("Last time: 135 lb × 8. Try 140 lb today."), "Última vez: 61,2 kg × 8. Tente 63,5 kg hoje.");
is("English metric", em.t("33.5 in waist"), "85,1 cm waist".replace(",", "."));
is("fractions of a pound are left alone", em.t("1/4 lb burger"), "1/4 lb burger");
is("version number keeps its points", T("Meritum version 1.0.0"), "Meritum versão 1.0.0");
is("singular", T("1 new record"), "1 novo recorde");
is("someone's own words stay", T("Focus on sleep to recover"), "Focus on sleep to recover");
is("a recipe keeps every step", T("Black bean burrito bowl, 6 servings: multiply the amounts by 6. Warm the rinsed black beans in a small pot with ½ tsp taco blend and a splash of water, 5 minutes. Build the bowl: rice, beans, greens, salsa and cheddar. Top with the Greek yogurt in place of sour cream. Finish with the salsa verde.").replace("col. ", "").split(". ").length, 5);
is("two meals stay two meals", T("Cook Lemon herb roast chicken, potatoes and salad and Thai peanut tempeh rice bowl. Covers lunches and dinners through domingo."), "Cozinhe Frango assado, batatas e salada, sabor Limão e ervas e Bowl de arroz com tempeh, sabor Amendoim tailandês. Cobre almoços e jantares até domingo.");
// safe cooking temperatures: every °F in the English has the right °C in the Portuguese
const D = pt.MeritumLang["pt-BR"], C = { 165: "74 °C", 160: "71 °C", 145: "63 °C", 425: "220 °C", 400: "200 °C" };
for (const k in D) for (const m of k.matchAll(/(\d{3})°F/g)) is("temperature " + m[1] + " in: " + k.slice(0, 40), D[k].includes(C[m[1]]), true);
// every blank in a translation exists in the English
for (const k in D) { const has = new Set([...k.matchAll(/\{(\w+)\}/g)].map(m => m[1])); for (const m of D[k].matchAll(/\{(\w+)/g)) if (!has.has(m[1])) is("blank {" + m[1] + "} in " + k, false, true); }
// suggestions use plates and dumbbells that exist in kg, and are saved in pounds
const sets = kg => [[1, 2, 3].map(() => ({ w: String(Math.round(kg / .45359237 * 100) / 100), r: "10", done: true }))]; sets.rx = "10";
const s1 = pt.AdonisCoach.suggest("Barbell Bench Press", sets(60), "10", {});
is("60 kg bench goes to 62.5", /Try 62\.5 kg today/.test(s1.text), true); is("saved in pounds", s1.w, 137.79);
const s2 = en.AdonisCoach.suggest("Barbell Bench Press", [[1, 2, 3].map(() => ({ w: "135", r: "10", done: true }))], "10", {});
is("135 lb bench goes to 140", s2.text, "Last time: 135 lb × 10. Try 140 lb today.");
is("search in Portuguese", pt.AdonisFoods.search("peito de frango", [])[0].name, "Chicken breast, cooked");
is("search in English still works in Portuguese", pt.AdonisFoods.search("chicken breast", [])[0].name, "Chicken breast, cooked");
console.log(`${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
