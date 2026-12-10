// Meritum Premium: purchase state from StoreKit, with a fake store standing in for the App Store.
//   node tests/premium-tests.js
const fs = require("fs"), path = require("path");
let pass = 0, fail = 0;
const ok = (c, m) => { if (c) pass++; else { fail++; console.log("FAIL", m); } };

function load(owned, opts = {}) {
  const ls = {}, listeners = [];
  const store = opts.web ? null : {
    async products() { return [{ identifier: "com.getmeritum.app.premium.annual", priceString: "$49.99" }]; },
    async buy(id) { if (opts.cancel) return "cancelled"; owned = [id]; return "bought"; },
    async owned() { return owned; },
    async restore() { return owned; },
    async manage() {},
  };
  const root = {
    localStorage: { getItem: k => ls[k] ?? null, setItem: (k, v) => { ls[k] = String(v); } },
    document: { visibilityState: "visible", addEventListener: (e, f) => listeners.push(f) },
    MeritumNative: store ? { on: true, store } : { on: false },
  };
  new Function("window", "globalThis", fs.readFileSync(path.join(__dirname, "..", "premium.js"), "utf8"))(root, root);
  return { P: root.Premium, ls };
}
const tick = () => new Promise(r => setTimeout(r, 0));

(async () => {
  let { P } = load([]); await tick();
  ok(P.available() && !P.purchased() && P.kind() === null, "nothing owned");

  ({ P } = load(["com.getmeritum.app.premium.lifetime", "com.getmeritum.app.premium.monthly"])); await tick();
  ok(P.purchased() && P.kind() === "lifetime", "lifetime wins over monthly");

  ({ P } = load(["com.other.app.thing"])); await tick();
  ok(!P.purchased(), "other apps' products don't count");

  ({ P } = load([])); await tick();
  let flips = 0; P.onChange(() => flips++);
  ok(await P.buy("annual") === "bought" && P.kind() === "annual" && flips === 1, "buying annual turns Premium on once");

  ({ P } = load([], { cancel: true })); await tick();
  ok(await P.buy("monthly") === "cancelled" && !P.purchased(), "cancelled purchase changes nothing");

  ({ P } = load([], { web: true }));
  ok(!P.available() && !P.purchased(), "website: no purchases");
  let threw = false; try { await P.buy("annual"); } catch (e) { threw = true; }
  ok(threw, "website: buy() refuses");

  const prods = await (load([]).P.products());
  ok(prods.annual && prods.annual.priceString === "$49.99" && !prods.monthly, "products keyed by plan");

  console.log(`premium: ${pass} passed, ${fail} failed`);
  process.exit(fail ? 1 : 0);
})();
