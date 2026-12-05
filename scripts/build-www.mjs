// Copies the web app into www/ for the iOS app (Capacitor bundles www/ inside the app).
// GitHub Pages keeps serving the repo root as before; this only feeds the native build.
//   node scripts/build-www.mjs
import { cpSync, rmSync, mkdirSync, readdirSync, readFileSync, writeFileSync, statSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const out = join(root, 'www');

// everything at the top level except these goes into the app
const SKIP = new Set([
  '.git', '.github', '.gitignore', '.nojekyll', 'node_modules', 'www', 'ios', 'scripts', 'tools', 'tests',
  'package.json', 'package-lock.json', 'capacitor.config.json', 'firestore.rules',
  'README.md', 'IOS-SETUP.md', 'lab.html', 'sw.js', 'manifest.webmanifest', 'native.js',
]);

rmSync(out, { recursive: true, force: true });
mkdirSync(out, { recursive: true });
for (const name of readdirSync(root)) {
  if (SKIP.has(name) || name.endsWith('.md')) continue;
  cpSync(join(root, name), join(out, name), { recursive: true });
}

// Capacitor's JavaScript side (plugin calls), then Meritum's native helpers (native.js)
mkdirSync(join(out, 'vendor'), { recursive: true });
cpSync(join(root, 'node_modules', '@capacitor', 'core', 'dist', 'capacitor.js'), join(out, 'vendor', 'capacitor-core.js'));
cpSync(join(root, 'native.js'), join(out, 'native.js'));

// the in-app index.html: no web manifest (the native app is the install), plus the two scripts above
const idx = join(out, 'index.html');
let html = readFileSync(idx, 'utf8').replace(/\s*<link rel="manifest"[^>]*>/, '');
const hook = '<script src="firebase-config.js"></script>';
if (!html.includes(hook)) { console.error('index.html: firebase-config.js script tag not found'); process.exit(1); }
html = html.replace(hook, `<script src="vendor/capacitor-core.js"></script>\n<script src="native.js"></script>\n${hook}`);
// stamp the TestFlight build number on the version shown in the menu and in feedback emails,
// so a tester's note can be matched to the build they ran (GitHub Actions sets GITHUB_RUN_NUMBER,
// the same number the workflow gives the iOS build)
const build = process.env.MERITUM_BUILD || process.env.GITHUB_RUN_NUMBER;
if (build) {
  const ver = /const APP_VERSION = "([^"]*)";/;
  if (!ver.test(html)) { console.error('index.html: APP_VERSION not found'); process.exit(1); }
  html = html.replace(ver, (_, v) => `const APP_VERSION = "${v} (build ${build})";`);
}
writeFileSync(idx, html);

const size = (p) => statSync(p).isDirectory() ? readdirSync(p).reduce((s, n) => s + size(join(p, n)), 0) : statSync(p).size;
console.log(`www/ ready: ${(size(out) / 1048576).toFixed(1)} MB`);
