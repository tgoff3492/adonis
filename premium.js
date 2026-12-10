/* Meritum Premium: what this Apple ID has bought, and buying it.
   Purchases belong to an Apple ID, not to a Meritum account, so the state lives on this device only
   (never in the synced profile). StoreKit keeps its own copy of what's owned, so the check works offline too.

   window.Premium:
     PRODUCTS            the three App Store products, by key
     purchased()         true when this Apple ID owns Premium (a live subscription, Family Sharing, or Lifetime)
     kind()              "lifetime" | "annual" | "monthly" | null
     available()         true inside the iOS app, where Apple's purchase sheet exists
     refresh()           asks StoreKit again (on launch and whenever the app comes back to the front)
     products()          localized prices and trial details, by key: {monthly, annual, lifetime}
     buy(key)            "bought" | "cancelled" | "pending"
     restore()           re-syncs with the App Store; resolves purchased()
     manage()            Apple's screen to change or cancel a subscription
     onChange(fn)        fn() runs when purchased() flips

   Who gets Premium features without buying: see hasPremium() in index.html (the Meritum Promise:
   anyone who was already using these features before Premium existed keeps them free). */
(function (root) {
  "use strict";
  const PRODUCTS = {
    annual:   { id: "com.getmeritum.app.premium.annual",   sub: true },
    monthly:  { id: "com.getmeritum.app.premium.monthly",  sub: true },
    lifetime: { id: "com.getmeritum.app.premium.lifetime", sub: false },
  };
  const KEY = "meritum-premium";
  const byId = {};
  for (const k in PRODUCTS) byId[PRODUCTS[k].id] = k;

  let state = read();
  let productsP = null;
  const listeners = [];

  function read() {
    try { const o = JSON.parse(root.localStorage.getItem(KEY)); if (o && Array.isArray(o.owned)) return o; } catch (e) {}
    return { owned: [], checked: 0 };
  }
  function write() { try { root.localStorage.setItem(KEY, JSON.stringify(state)); } catch (e) {} }
  const store = () => (root.MeritumNative && root.MeritumNative.on && root.MeritumNative.store) || null;

  function kind() {
    const keys = state.owned.map((id) => byId[id]).filter(Boolean);
    return ["lifetime", "annual", "monthly"].find((k) => keys.includes(k)) || null;
  }
  const purchased = () => kind() !== null;

  function set(owned) {
    const before = purchased();
    state = { owned: owned.filter((id) => byId[id]), checked: Date.now() };
    write();
    if (purchased() !== before) listeners.forEach((fn) => { try { fn(); } catch (e) {} });
  }

  async function refresh() {
    const s = store(); if (!s) return purchased();
    try { set(await s.owned()); } catch (e) { /* App Store unreachable: keep what we knew */ }
    return purchased();
  }

  function products() {
    const s = store();
    if (!s) return Promise.resolve({});
    if (!productsP) {
      const subs = [], once = [];
      for (const k in PRODUCTS) (PRODUCTS[k].sub ? subs : once).push(PRODUCTS[k].id);
      productsP = s.products(subs, once).then((list) => {
        const out = {};
        for (const p of list) if (byId[p.identifier]) out[byId[p.identifier]] = p;
        if (!Object.keys(out).length) throw new Error("no products");
        return out;
      }).catch((e) => { productsP = null; throw e; });   // try again next time the screen opens
    }
    return productsP;
  }

  async function buy(key) {
    const s = store(), p = PRODUCTS[key];
    if (!s || !p) throw new Error("Purchases are only available in the iPhone app.");
    const r = await s.buy(p.id, p.sub);
    if (r === "bought") await refresh();
    return r;
  }

  async function restore() {
    const s = store(); if (!s) return purchased();
    set(await s.restore());
    return purchased();
  }

  function manage() { const s = store(); return s ? s.manage() : Promise.resolve(); }

  // check on launch, and again whenever the app comes back (a renewal, a refund, or a purchase on another device)
  if (store()) {
    refresh();
    root.document.addEventListener("visibilitychange", () => { if (root.document.visibilityState === "visible") refresh(); });
  }

  root.Premium = {
    PRODUCTS, purchased, kind, refresh, products, buy, restore, manage,
    available: () => !!store(),
    onChange: (fn) => listeners.push(fn),
  };
})(typeof window !== "undefined" ? window : globalThis);
