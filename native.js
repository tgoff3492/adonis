/* Meritum in the iOS app (Capacitor). Only the app's own copy of index.html loads this file
   (scripts/build-www.mjs adds it), so the website on GitHub Pages never runs it.

   window.MeritumNative:
     on                     true inside the iOS app
     webUrl                 the public web address, for links shared from the app
     saveFile(blob, name)   hands a file (a backup) to the iPhone's share sheet,
                            where "Save to Files", Messages and Mail live
     buzz()                 a haptic tap, felt even with the ring/silent switch on silent
     restPermission()       asks once (the first rest timer) to show notifications
     restAlert(endMs)       a notification when the rest ends, for when the app is in the background or the phone is locked
     restAlertCancel()      takes that notification back (the app is open again, so the timer shows itself) */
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
  let asked = false;
  async function restPermission() {
    if (asked) return; asked = true;
    try {
      const p = await Notes.checkPermissions();
      if (p.display === 'prompt' || p.display === 'prompt-with-rationale') await Notes.requestPermissions();
    } catch (e) {}
  }
  async function restAlert(endMs) {
    try {
      if (!(endMs > Date.now() + 1000)) return;
      await Notes.cancel({ notifications: [{ id: REST_ID }] }).catch(() => {});
      await Notes.schedule({ notifications: [{ id: REST_ID, title: 'Rest is over', body: 'Time for your next set.', schedule: { at: new Date(endMs), allowWhileIdle: true } }] });
    } catch (e) {}
  }
  async function restAlertCancel() {
    try { await Notes.cancel({ notifications: [{ id: REST_ID }] }); } catch (e) {}
  }

  window.MeritumNative = { on: true, webUrl: 'https://tgoff3492.github.io/adonis/', saveFile, buzz, restPermission, restAlert, restAlertCancel };
})();
