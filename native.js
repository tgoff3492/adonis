/* Meritum in the iOS app (Capacitor). Only the app's own copy of index.html loads this file
   (scripts/build-www.mjs adds it), so the website on GitHub Pages never runs it.

   window.MeritumNative:
     on                     true inside the iOS app
     webUrl                 the public web address, for links shared from the app
     saveFile(blob, name)   hands a file (a backup) to the iPhone's share sheet,
                            where "Save to Files", Messages and Mail live
     buzz()                 a haptic tap, felt even with the ring/silent switch on silent
     restPermission()       asks once (the first rest timer) to show notifications; resolves true when allowed
     restAlert(endMs)       schedules the end-of-rest chime and banner with iOS, so it sounds even when the
                            phone is locked; resolves true when iOS will play it (the page then stays quiet)
     restAlertCancel()      takes that alert back (Skip, Done, Finish workout) and clears it from the lock screen
     store                  Apple in-app purchases for Meritum Premium (StoreKit 2, through @capgo/native-purchases):
       store.products(subIds, oneTimeIds)  localized prices and trial details from the App Store
       store.buy(id, isSub)                runs Apple's purchase sheet; resolves "bought" | "cancelled" | "pending"
       store.owned()                       product ids this Apple ID owns right now (active subscriptions,
                                           Family Sharing included, and one-time purchases that weren't refunded)
       store.restore()                     syncs with the App Store, then returns owned()
       store.manage()                      Apple's own screen to change or cancel a subscription */
(() => {
  'use strict';
  const C = window.Capacitor;
  const on = !!(C && typeof C.isNativePlatform === 'function' && C.isNativePlatform());
  if (!on) { window.MeritumNative = { on: false }; return; }
  document.documentElement.classList.add('native-app');

  const plugin = (name) => (C.registerPlugin ? C.registerPlugin(name) : (C.Plugins || {})[name]);
  const Filesystem = plugin('Filesystem');
  const Share = plugin('Share');
  const Haptics = plugin('Haptics');
  const Notes = plugin('LocalNotifications');
  const Purchases = plugin('NativePurchases');
  const REST_ID = 1001;

  const toBase64 = (blob) => new Promise((res, rej) => {
    const r = new FileReader();
    r.onload = () => res(String(r.result).split(',')[1] || '');
    r.onerror = () => rej(r.error);
    r.readAsDataURL(blob);
  });

  // resolves true when the share sheet finished, false when it was closed without picking anything
  async function saveFile(blob, name, title) {
    const data = await toBase64(blob);
    const safe = String(name).replace(/[^\w.\-]+/g, '-');
    const { uri } = await Filesystem.writeFile({ path: safe, data, directory: 'CACHE' });
    try {
      await Share.share({ title: title || 'Meritum', files: [uri] });
      return true;
    } catch (e) {
      if (/cancel/i.test(String(e && (e.message || e.errorMessage || e)))) return false;
      throw e;
    }
  }

  function buzz() {
    try { Haptics.notification({ type: 'SUCCESS' }).then(() => setTimeout(() => Haptics.vibrate().catch(() => {}), 350)).catch(() => {}); } catch (e) {}
  }
  // Rest timer alerts. The rest's end is handed to iOS as a notification the moment the rest starts,
  // with Meritum's own soft chime (rest-chime.wav, in the app's web folder). iOS plays it on time
  // whether the app is open, in the background or the phone is locked, so the page never has to
  // be awake to make the sound. While the app is open it shows as a banner too.
  let perm = null;   // null: not asked yet, then true/false
  async function restPermission() {
    if (perm !== null) return perm;
    try {
      let p = await Notes.checkPermissions();
      if (p.display === 'prompt' || p.display === 'prompt-with-rationale') p = await Notes.requestPermissions();
      perm = p.display === 'granted';
    } catch (e) { perm = false; }
    return perm;
  }
  // resolves true when iOS will sound the end of the rest itself, false when the page has to
  async function restAlert(endMs) {
    try {
      if (!(endMs > Date.now() + 1000)) return false;
      if (!(await restPermission())) return false;
      await Notes.cancel({ notifications: [{ id: REST_ID }] }).catch(() => {});
      await Notes.schedule({ notifications: [{
        id: REST_ID, title: 'Rest is over', body: 'Time for your next set.',
        sound: 'rest-chime.wav', foreground: true,
        schedule: { at: new Date(endMs), allowWhileIdle: true },
      }] });
      return true;
    } catch (e) { return false; }
  }
  async function restAlertCancel() {
    try { await Notes.cancel({ notifications: [{ id: REST_ID }] }); } catch (e) {}
    try { await Notes.removeDeliveredNotificationsById({ ids: [REST_ID] }); } catch (e) {}
  }

  const SUBS = 'subs', INAPP = 'inapp';
  const store = {
    async products(subIds, oneTimeIds) {
      const [a, b] = await Promise.all([
        subIds.length ? Purchases.getProducts({ productIdentifiers: subIds, productType: SUBS }) : { products: [] },
        oneTimeIds.length ? Purchases.getProducts({ productIdentifiers: oneTimeIds, productType: INAPP }) : { products: [] },
      ]);
      return [...(a.products || []), ...(b.products || [])];
    },
    async buy(id, isSub) {
      try {
        await Purchases.purchaseProduct({ productIdentifier: id, productType: isSub ? SUBS : INAPP, quantity: 1 });
        return 'bought';
      } catch (e) {
        const m = String(e && (e.message || e.errorMessage || e));
        if (/cancel/i.test(m)) return 'cancelled';
        if (/pending/i.test(m)) return 'pending';   // Ask to Buy or a bank check: Apple finishes it later
        throw e;
      }
    },
    async owned() {
      const { purchases } = await Purchases.getPurchases({ onlyCurrentEntitlements: true });
      return (purchases || [])
        .filter((p) => !p.revocationDate && (p.isActive !== false || p.subscriptionState === 'inGracePeriod'))
        .map((p) => p.productIdentifier);
    },
    async restore() { await Purchases.restorePurchases(); return store.owned(); },
    async manage() { try { await Purchases.manageSubscriptions(); } catch (e) {} },
  };

  window.MeritumNative = { on: true, webUrl: 'https://tgoff3492.github.io/adonis/', saveFile, buzz, restPermission, restAlert, restAlertCancel, store };
})();
