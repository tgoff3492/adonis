/* Meritum in the iOS app (Capacitor). Only the app's own copy of index.html loads this file
   (scripts/build-www.mjs adds it), so the website on GitHub Pages never runs it.

   window.MeritumNative:
     on                     true inside the iOS app
     webUrl                 the public web address, for links shared from the app
     saveFile(blob, name)   hands a file (a backup) to the iPhone's share sheet,
                            where "Save to Files", Messages and Mail live */
(() => {
  'use strict';
  const C = window.Capacitor;
  const on = !!(C && typeof C.isNativePlatform === 'function' && C.isNativePlatform());
  if (!on) { window.MeritumNative = { on: false }; return; }
  document.documentElement.classList.add('native-app');

  const plugin = (name) => (C.registerPlugin ? C.registerPlugin(name) : (C.Plugins || {})[name]);
  const Filesystem = plugin('Filesystem');
  const Share = plugin('Share');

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

  window.MeritumNative = { on: true, webUrl: 'https://tgoff3492.github.io/adonis/', saveFile };
})();
