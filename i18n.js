/* Language and units for Meritum.
   The app keeps thinking, saving and syncing in English, pounds, inches and miles. This file changes only what
   people see and type: it translates text as it reaches the screen, shows metric numbers, and turns what is typed
   back into the units the app stores. English with US units passes through untouched.
   Translations live in lang-<code>.js. */
(function (root) {
"use strict";
const LANG_KEY = "meritum-lang", UNIT_KEY = "meritum-units";
const get = k => { try { return root.localStorage.getItem(k) || ""; } catch (e) { return ""; } };
const put = (k, v) => { try { v ? root.localStorage.setItem(k, v) : root.localStorage.removeItem(k); } catch (e) {} };
const device = String((root.navigator && root.navigator.language) || "en").toLowerCase();
const LANGS = [["en", "English"], ["pt-BR", "Português (Brasil)"]];
const saved = get(LANG_KEY);
const lang = LANGS.some(l => l[0] === saved) ? saved : device.startsWith("pt") ? "pt-BR" : "en";
const unitPick = get(UNIT_KEY);
const metric = unitPick ? unitPick === "metric" : lang === "pt-BR";
const D = lang === "en" ? null : (root.MeritumLang || {})[lang] || {};
const comma = lang === "pt-BR";

/* ---------- numbers and units ---------- */
const FACTOR = { lb: 0.45359237, in: 2.54, mi: 1.609344, yd: 0.9144 };
const NAME = { lb: "kg", in: "cm", mi: "km", yd: "m" };
const toNum = v => { const n = parseFloat(String(v).replace(",", ".")); return isFinite(n) ? n : NaN; };
function tidy(x) {   // 80.0001 -> 80, 61.249 -> 61.25, 61.23 -> 61.2, 0.567 -> 0.57
  const a = Math.abs(x), q = Math.round(x * 4) / 4;
  if (a > 2 && Math.abs(x - q) < 0.012) return q;
  return a < 2 ? Math.round(x * 100) / 100 : Math.round(x * 10) / 10;
}
const show = n => comma ? String(n).replace(".", ",") : String(n);
const U = {
  metric,
  from(v, u) { return metric && FACTOR[u] ? v * FACTOR[u] : v; },            // stored -> shown, as a number
  to(v, u) { return metric && FACTOR[u] ? v / FACTOR[u] : v; },              // shown -> stored
  tidy, name(u) { return metric ? NAME[u] || u : u; },
};
const NUM = "(?<![\\d.,/])(\\d[\\d,]*(?:\\.\\d+)?)";
const RX = {
  lb: new RegExp(NUM + " lb\\b", "g"),
  in: new RegExp(NUM + " in(?=$|[).]| (?:waist|neck|hips)\\b)", "g"),
  mi: new RegExp(NUM + " mi(?=$|[ ,·])", "g"),
  yd: new RegExp(NUM + " yd\\b", "g"),
};
const F_RX = /(\d+)\s?°F/g;
function units(s) {
  if (!metric) return s;
  for (const u in RX) if (s.includes(" " + u)) s = s.replace(RX[u], (_, n) => tidy(+n.replace(/,/g, "") * FACTOR[u]) + " " + NAME[u]);
  if (/lb/.test(s) && !/\d/.test(s)) s = s.replace(/\blb\b/g, "kg");
  if (/inches|pounds/.test(s)) s = s.replace(/\(inches\)/, "(cm)").replace(/, inches \(/, ", cm (").replace(/in inches\./, "in centimeters.").replace(/in pounds/, "in kilograms");
  return s.replace(/^Waist \(in\)$/, "Waist (cm)");
}
const celsius = s => metric && s.includes("°F") ? s.replace(F_RX, (_, f) => { const c = (f - 32) / 1.8; return (f >= 300 ? Math.round(c / 10) * 10 : Math.round(c)) + " °C"; }) : s;
// 12.5 -> 12,5 but never 1.0.0 (a version) or an email address
const decimals = s => comma ? s.replace(/(?<![\d.])(\d+)\.(\d{1,2})(?![\d.])/g, "$1,$2") : s;

/* ---------- dictionary ---------- */
const exact = new Map(), lower = new Map(), strong = [], weak = [];
const escRx = s => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
const HOLE = /\{(\w+)\}/;
function addPattern(k, v) {
  const parts = k.split(/\{(\w+)\}/), names = [], lits = [];
  let rx = "^";
  parts.forEach((p, i) => { if (i % 2) { names.push(p); rx += /^n\d/.test(p) ? "([\\d.,¼½¾⅓⅔–-]+)" : "([\\s\\S]*?)"; } else { lits.push(p); rx += escRx(p); } });
  const letters = lits.join("").replace(/[^A-Za-z]/g, "").length;
  const need = lits.reduce((a, b) => (b.length > a.length ? b : a), "");
  (letters >= 6 ? strong : weak).push({ rx: new RegExp(rx + "$"), names, v, need, letters, dot: k.includes(" · "), multi: /[.:!?] (?=[A-Z{])/.test(k) });
}
function add(k, v) {
  if (/^(, |· )/.test(k)) { add(k.slice(2), v.replace(/^(, |· )/, "")); }
  { const a = /^(Heat the oven to \d+°F\.) (.+)$/.exec(k), b = a && /^([^.]*°C\.) (.+)$/.exec(v); if (b) add(a[2], b[2]); }   // prep lists heat the oven once and drop it from each recipe
  if (!HOLE.test(k) && k.includes(" · ")) { const a = k.split(" · "), b = v.split(" · "); if (a.length === b.length) a.forEach((x, i) => { if (!exact.has(x)) add(x, b[i]); }); }   // form cues also show one at a time
  if (HOLE.test(k)) addPattern(k, v);
  else { exact.set(k, v); if (!lower.has(k.toLowerCase())) lower.set(k.toLowerCase(), v); }
}
if (D) {
  for (const k in D) {
    add(k, D[k].replace(/(\{\d\}) in\b/g, "$1 pol"));
    if (/\blb\b/.test(k)) add(k.replace(/\blb\b/g, "kg"), D[k].replace(/\blb\b/g, "kg"));
    if (/\{\d\} in(?=$|[).]| (?:waist|neck|hips))/.test(k)) add(k.replace(/(\{\d\}) in(?=$|[).]| (?:waist|neck|hips))/g, "$1 cm"), D[k].replace(/(\{\d\}) in\b/g, "$1 cm"));
  }
  const byLen = (a, b) => b.letters - a.letters;
  strong.sort(byLen); weak.sort(byLen);
}
const FRAC = { "¼": .25, "½": .5, "¾": .75, "⅓": 1 / 3, "⅔": 2 / 3 };
function amountOf(s) { let n = parseFloat(String(s).replace(",", ".")) || 0; for (const c of String(s)) if (FRAC[c]) n += FRAC[c]; return n; }
const localized = s => /^[^A-Za-z]*$/.test(s) || /^(kg|cm|km|m|g|kcal|bpm|s|x|min)$/.test(s.trim()) || WHEN.test(s.trim());
const WHEN = /^((segunda|terça|quarta|quinta|sexta)(-feira)?|sábado|domingo|seg|ter|qua|qui|sex|sáb|dom|janeiro|fevereiro|março|abril|maio|junho|julho|agosto|setembro|outubro|novembro|dezembro|jan|fev|mar|abr|mai|jun|jul|ago|set|out|nov|dez|de(?=\s)|\d|[.,–\s])+$/;
/* find(s) -> [translation, complete?]. Complete means every word was understood; a complete answer always beats a partial one. */
const memo = new Map(), missing = new Set();
function find(s, depth) {
  if (!s || localized(s)) return [s, true];
  if (exact.has(s)) return [exact.get(s), true];
  if (exact.has(s + ".")) return [exact.get(s + ".").replace(/\.$/, ""), true];
  if (depth > 6) return [s, false];
  const had = memo.get(s); if (had && (had[1] || had[2] <= depth)) return had;
  const m = /^(\s*)([\s\S]*?)(\s*)$/.exec(s);
  let r;
  if (m[1] || m[3]) { const x = find(m[2], depth); r = [m[1] + x[0] + m[3], x[1]]; }
  else r = work(s, depth);
  if (memo.size > 12000) memo.clear();
  memo.set(s, [r[0], r[1], depth]);                 // a failure deep down may only mean the depth limit, so it is retried from higher up
  return r;
}
function viaPattern(p, s, depth, full) {   // full: only a complete answer is wanted, so stop at the first unknown part
  if (p.need && !s.includes(p.need)) return null;
  const m = p.rx.exec(s); if (!m) return null;
  let ok = true; const vals = {};
  for (let i = 0; i < p.names.length; i++) {
    const c = m[i + 1], x = c === "s" ? [c, true] : p.names[i] === "f" ? [lower.get(c.toLowerCase()) || c, lower.has(c.toLowerCase())]   // {f}: a recipe flavor, never a longer phrase
      : ok || !full ? find(c, depth + 1) : [c, false];
    if (!x[1]) { if (full) return null; ok = false; }
    vals[p.names[i]] = [c, x[0]];
  }
  const out = p.v.replace(/\{(\w+)(?:\|([^|}]*)\|([^}]*)|\*([\d.]+))?\}/g, (_, n, one, many, mul) => {
    const [raw, done_] = vals[n] || ["", ""];
    if (mul) { const g = amountOf(raw) * mul; return String(g >= 30 ? Math.round(g / 5) * 5 : Math.round(g)); }
    if (one !== undefined) { const t = raw.trim(); return t === "" || amountOf(t) === 1 ? one : many; }   // "" and "s" are English plural endings
    return done_;
  });
  return [out, ok];
}
function split(s, sep, join, depth) {
  if (!s.includes(sep)) return null;
  const a = s.split(sep).map(x => find(x, depth + 1));
  return [a.map(x => x[0]).join(join), a.every(x => x[1])];
}
function sentences(s, depth) {
  const a = s.split(/(?<=[.!?]) +(?=[A-Z0-9"“¼½¾])/); if (a.length < 2) return null;
  const out = []; let ok = true, i = 0;
  while (i < a.length) {
    let hit = null, n = a.length - i;
    if (i === 0) n--;                                  // the whole string was already tried
    for (n = Math.min(n, 5); n > 1 && !hit; n--) {                       // some texts are two or three sentences long
      const c = a.slice(i, i + n).join(" ");
      const k = c.indexOf(": "), rest = c.slice(k + 2).replace(/\.$/, "");
      if (exact.has(c)) hit = [exact.get(c), true, n];
      else if (k > 0 && k < 40 && (exact.has(rest) || exact.has(rest + "."))) { const h = find(c.slice(0, k), depth + 1); if (h[1]) hit = [h[0] + ": " + (exact.get(rest) || exact.get(rest + ".")).replace(/\.$/, "") + ".", true, n]; }
      else for (const p of strong) if (p.multi) { const x = viaPattern(p, c, depth + 1, true); if (x) { hit = [x[0], x[1], n]; break; } }
    }
    if (!hit) { const x = find(a[i], depth + 1); hit = [x[0], x[1], 1]; }
    out.push(hit[0]); ok = ok && hit[1]; i += hit[2];
  }
  return [out.join(" "), ok];
}
function work(s, depth) {
  let part = null;
  const take = r => { if (!r) return false; if (r[1]) return true; if (!part && r[0] !== s) part = r; return false; };
  let r;
  const dots = s.includes(" · ");
  for (const p of strong) if (!dots || p.dot) { r = viaPattern(p, s, depth, depth > 0 || !!part); if (take(r)) return r; }
  if (dots) return (r = split(s, " · ", " · ", depth));
  const lc = lower.get(s.toLowerCase());
  if (lc !== undefined) { const c = lc.charAt(0); return [(s[0] === s[0].toLowerCase() ? c.toLowerCase() : c.toUpperCase()) + lc.slice(1), true]; }
  // short patterns ("{0} to {1}") could match someone's own words, so every gap must be something we know
  for (const p of weak) { r = viaPattern(p, s, depth, true); if (r) return r; }
  if (take(r = sentences(s, depth))) return r;
  if (/[.:]$/.test(s)) { const x = find(s.slice(0, -1), depth + 1); if (x[1]) return [x[0] + s.slice(-1), true]; }
  if (s.length > 160) return part || [s, false];
  for (const [sep, join] of [[": ", ": "], ["; ", "; "], [", and ", " e "], [", ", ", "], [" / ", " / "], [" + ", " + "], [" (", " ("]]) { r = split(s, sep, join, depth); if (r && r[1]) return r; }
  for (let i = s.indexOf(" and "); i > 0; i = s.indexOf(" and ", i + 1)) {   // "Lentil curry and Tofu and spinach curry": try each "and"
    const a = find(s.slice(0, i), depth + 1), b = a[1] && find(s.slice(i + 5), depth + 1);
    if (b && b[1]) return [a[0] + " e " + b[0], true];
  }
  return part || [s, false];
}
function t(x) {
  const text = String(x ?? ""), m = /^(\s*)([\s\S]*?)(\s*)$/.exec(text), core = m[2].replace(/\s+/g, " ");
  if (!core) return text;
  if (!D) { const u = units(core); return u === core ? celsius(text) : m[1] + celsius(u) + m[3]; }
  const src = units(core).replace(/(?<!\.)\.\.(?!\.)/g, ".");
  const [out, ok] = find(src, 0);
  if (!ok) missing.add(src);
  return m[1] + decimals(celsius(out)).replace(/(?<!\.)\.\.(?!\.)/g, ".").replace(/ (de|com) Molho /g, " $1 molho ") + m[3];
}

/* ---------- dates and number formats follow the app's language, not the phone's ---------- */
if (D) {
  const d0 = Date.prototype.toLocaleDateString, n0 = Number.prototype.toLocaleString, NF = Intl.NumberFormat;
  Date.prototype.toLocaleDateString = function (l, o) { return d0.call(this, l || lang, o); };
  Number.prototype.toLocaleString = function (l, o) { return n0.call(this, l || lang, o); };
  Intl.NumberFormat = function (l, o) { return new NF(l || lang, o); };
}

/* ---------- the screen ---------- */
const ATTRS = ["placeholder", "aria-label", "title", "alt"];
const active = !!D || metric;
const done = new WeakMap();   // text node -> what we last wrote there
const skip = el => !el || el.closest('script,style,textarea,[translate="no"]');
const CAPS = /^(segunda|terça|quarta|quinta|sexta|sábado|domingo|janeiro|fevereiro|março|abril|maio|junho|julho|agosto|setembro|outubro|novembro|dezembro|hoje|ontem|amanhã)/;
function text(node) {
  const s = node.data; if (!s || done.get(node) === s || !/\S/.test(s)) return;
  const el = node.parentElement; if (skip(el)) return;
  let out;
  if (D && s.trim() === "Back" && el.closest(".bnav")) out = "Voltar";      // the button, not the muscle
  else out = t(s);
  if (comma && node === el.firstChild && CAPS.test(out) && !el.closest("p,li")) out = out.charAt(0).toUpperCase() + out.slice(1);
  done.set(node, out);
  if (out !== s) node.data = out;
}
const proto = root.HTMLInputElement && Object.getOwnPropertyDescriptor(root.HTMLInputElement.prototype, "value");
const conv = (v, u) => { const n = toNum(v); return isNaN(n) ? v : show(tidy(U.from(n, u))); };
function field(el) {
  if (el.__u || !proto) return; el.__u = true;
  const u = metric && FACTOR[el.dataset.u] ? el.dataset.u : "";
  const raw = proto.get.call(el);
  if (raw && (u || comma)) proto.set.call(el, u ? conv(raw, u) : raw.replace(".", ","));
  const ph = el.getAttribute("placeholder");
  if (ph && u) { const m = /^(\D*)(\d[\d.]*)$/.exec(ph); if (m) el.setAttribute("placeholder", m[1] + show(tidy(U.from(+m[2], u)))); }
  // the app reads .value in its own units, with a point, whatever the keyboard typed
  Object.defineProperty(el, "value", { configurable: true,
    get() { const v = proto.get.call(this).trim().replace(",", "."); if (!u || v === "") return v; const n = toNum(v); return isNaN(n) ? v : String(Math.round(U.to(n, u) * 100) / 100); },
    set(v) { proto.set.call(this, v == null || v === "" ? "" : u ? conv(v, u) : comma ? String(v).replace(".", ",") : v); } });
}
function element(el) {
  if (el.tagName === "INPUT" && (el.dataset.u || el.getAttribute("inputmode") === "decimal")) field(el);
  if (!active || el.closest('[translate="no"]')) return;
  for (const a of ATTRS) {
    const v = el.getAttribute(a); if (!v) continue;
    const key = "__" + a; if (el[key] === v) continue;
    const out = t(v); el[key] = out; if (out !== v) el.setAttribute(a, out);
  }
}
function walk(n) {
  if (n.nodeType === 3) { if (active) text(n); return; }
  if (n.nodeType !== 1) return;
  element(n);
  const w = root.document.createTreeWalker(n, 5); let x;
  while ((x = w.nextNode())) x.nodeType === 3 ? active && text(x) : element(x);
}
function start() {
  const doc = root.document;
  doc.documentElement.lang = lang;
  walk(doc.body);
  new MutationObserver(list => { for (const m of list) {
    if (m.type === "childList") m.addedNodes.forEach(walk);
    else if (m.type === "characterData") { if (active) text(m.target); }
    else element(m.target);
  } }).observe(doc.body, { subtree: true, childList: true, characterData: true, attributes: true, attributeFilter: ATTRS });
  if (D) { const c0 = root.confirm; root.confirm = m => c0.call(root, t(m)); }
}
root.MeritumI18n = { lang, LANGS, metric, U, t, missing,
  setLang(l) { put(LANG_KEY, l); if (!get(UNIT_KEY)) put(UNIT_KEY, l === "pt-BR" ? "metric" : metric ? "metric" : "us"); },
  setUnits(u) { put(UNIT_KEY, u); } };
if (root.document && root.document.body) start();
})(typeof window !== "undefined" ? window : globalThis);
