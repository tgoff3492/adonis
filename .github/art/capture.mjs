// Phone shots of Meritum with a demo account (made-up data, no account, nothing leaves the browser),
// for the site's header and share pictures. Run by .github/workflows/art.yml.
import { chromium } from 'playwright';
import { mkdirSync, writeFileSync } from 'fs';
const BASE = process.env.BASE || 'http://127.0.0.1:8080/';
const OUT = process.env.OUT || 'art';
mkdirSync(OUT, { recursive: true });
const log = [];

const STATUS_BAR = (ink) => `
<div id="__sb" style="position:fixed;left:0;right:0;top:0;height:54px;z-index:2147483647;pointer-events:none;display:flex;align-items:center;justify-content:space-between;padding:0 34px 0 50px;box-sizing:border-box;font:600 17px/1 -apple-system,'SF Pro Text','Helvetica Neue',Arial,sans-serif;color:${ink};letter-spacing:-.2px">
  <span style="padding-top:6px">9:41</span>
  <span style="display:flex;gap:7px;align-items:center;padding-top:6px">
    <svg width="19" height="12" viewBox="0 0 19 12"><g fill="${ink}"><rect x="0" y="8" width="3.2" height="4" rx="1"/><rect x="5" y="5.5" width="3.2" height="6.5" rx="1"/><rect x="10" y="3" width="3.2" height="9" rx="1"/><rect x="15" y="0" width="3.2" height="12" rx="1"/></g></svg>
    <svg width="17" height="12" viewBox="0 0 17 12"><path fill="${ink}" d="M8.5 2.6c2.3 0 4.4.9 6 2.4l1.2-1.2C13.8 2 11.3.9 8.5.9S3.2 2 1.3 3.8L2.5 5c1.6-1.5 3.7-2.4 6-2.4zm0 3.4c1.4 0 2.6.5 3.6 1.4l1.2-1.2c-1.3-1.2-3-1.9-4.8-1.9s-3.5.7-4.8 1.9l1.2 1.2C5.9 6.5 7.1 6 8.5 6zm0 3.4c.5 0 1 .2 1.3.5L8.5 11.2 7.2 9.9c.3-.3.8-.5 1.3-.5z"/></svg>
    <svg width="27" height="13" viewBox="0 0 27 13"><rect x=".5" y=".5" width="23" height="12" rx="3.5" fill="none" stroke="${ink}" stroke-opacity=".4"/><rect x="2" y="2" width="20" height="9" rx="2.2" fill="${ink}"/><path d="M25 4.5v4c.8-.3 1.3-1.1 1.3-2s-.5-1.7-1.3-2z" fill="${ink}" fill-opacity=".45"/></svg>
  </span>
</div>
<div id="__hi" style="position:fixed;left:50%;bottom:8px;width:144px;height:5px;margin-left:-72px;border-radius:3px;background:${ink};opacity:.85;z-index:2147483647;pointer-events:none"></div>`;

// the demo account, built inside the app with its own plan and nutrition code
function seedDemo() {
  const today = todayStr();
  const a = { track: 'lift', goal: 'muscle', experience: '2', days: '4', time: '60', where: 'gym', around: ['none'], emphasis: 'none' };
  let start = null;
  for (let back = 38; back <= 44; back++) {
    const s = addDays(today, -back), plan = E.generate({ ...a, start: s });
    const dn = back % 7 + 1, d = plan.days[dn - 1];
    if (d && !d.rest && d.ex && d.ex.filter((e) => e.type !== 'cardio' && e.type !== 'circuit').length >= 4) { start = s; S.plan = plan; break; }
  }
  if (!start) { start = addDays(today, -40); S.plan = E.generate({ ...a, start }); }
  S.settings.start = start;
  syncProfileFromPlan({ ...a, start });
  Object.assign(S.profile, { sex: 'male', age: 34, heightIn: 71 });
  S.nutri = { a: { sex: 'male', age: '34', weight: '192', hFt: '5', hIn: '11', status: 'none', bfMode: 'known', bf: '19', life: 'some', goal: 'cut', pace: 'steady', carbs: 'same' },
    adj: 0, cut: null, ramp: null, seen: {}, bfOff: '', bfFromAsk: false, snooze: '', started: start };
  S.settings.lastBackup = today;
  const base = [[/bench/i, 185], [/incline/i, 70], [/squat/i, 225], [/deadlift|rdl|romanian/i, 245], [/leg press/i, 360], [/overhead|shoulder press|military/i, 115],
    [/row/i, 155], [/pull-?down|pulldown/i, 150], [/pull-?up|chin/i, 0], [/dip/i, 0], [/curl/i, 35], [/tricep|pushdown|skull|extension/i, 55], [/lateral|raise|fly|flye/i, 25],
    [/lunge|split/i, 50], [/calf/i, 180], [/hip thrust|glute/i, 225], [/leg curl|hamstring/i, 110], [/leg ext/i, 120], [/press/i, 120], [/plank|crunch|ab/i, 0]];
  const w0 = (n) => { for (const [re, w] of base) if (re.test(n)) return w; return 60; };
  const rnd = (i) => ((Math.sin(i * 12.9898) * 43758.5453) % 1 + 1) % 1;
  const foods = [
    [['Greek yogurt with berries', 24, 32, 4], ['Scrambled eggs and toast', 28, 30, 18], ['Protein oats', 32, 55, 9]],
    [['Chicken burrito bowl', 48, 70, 16], ['Turkey sandwich', 36, 48, 12], ['Salmon and rice', 40, 60, 18]],
    [['Protein shake', 50, 8, 3], ['Apple and peanut butter', 8, 28, 16], ['Cottage cheese', 25, 8, 5]],
    [['Steak, potatoes and green beans', 52, 58, 22], ['Chicken stir-fry', 46, 62, 14], ['Lean beef pasta', 44, 72, 16]],
  ];
  const n = diff(today, start);
  for (let i = 0; i <= n; i++) {
    const d = addDays(start, i), D = day(d), info = progInfo(d), def = dayDef(info.dn), isToday = d === today;
    D.weight = String(Math.round((192 - i * 0.17 + (rnd(i) - 0.5) * 1.4) * 10) / 10);
    if (i % 14 === 0) D.bf = String(Math.round((19 - i * 0.05) * 10) / 10);
    const meals = isToday ? 3 : 4;
    for (let m = 0; m < meals; m++) { const f = foods[m][Math.floor(rnd(i * 7 + m) * 3)]; D.food.push({ name: f[0], p: f[1], c: f[2], f: f[3] }); }
    if (def && !def.rest && def.ex) {
      const lifts = def.ex.filter((e) => e.type !== 'cardio' && e.type !== 'circuit');
      lifts.forEach((e, k) => {
        const R = rx(e, info.week), reps = topRx(R.r), name = shown(e, D);
        const base = w0(name), w = base ? Math.round((base * (1 + (info.cycle - 1) * 0.04 + (info.week - 1) * 0.015)) / 5) * 5 : '';
        const sets = [];
        for (let s = 0; s < R.s; s++) {
          const done = !isToday || k < 2 || (k === 2 && s === 0);
          sets.push({ w: done ? String(w) : '', r: done ? String(/^\d+$/.test(reps) ? reps : 10) : '', done });
        }
        D.lifts[name] = sets;
      });
      if (!isToday) D.complete = true;
    } else if (!isToday && rnd(i) > 0.4) D.recovery.push(['Walking', 'Stretching', 'Hiking', 'Biking'][Math.floor(rnd(i + 3) * 4)]);
  }
  cacheLocal();
  return { start, today, plan: S.plan.title, todayDef: (dayDef(progInfo(today).dn) || {}).name };
}

const browser = await chromium.launch();
async function phone(dark) {
  const ctx = await browser.newContext({
    viewport: { width: 440, height: 956 }, deviceScaleFactor: 3, isMobile: true, hasTouch: true,
    userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148',
    locale: 'en-US', timezoneId: 'America/Chicago', colorScheme: dark ? 'dark' : 'light',
  });
  await ctx.route('**/firebase-config.js', (r) => r.fulfill({ contentType: 'application/javascript', body: 'window.ADONIS_FIREBASE = null;' }));
  await ctx.route(/\/(index\.html)?(\?.*)?$/, async (r) => {
    if (r.request().resourceType() !== 'document') return r.continue();
    const res = await r.fetch(); let html = await res.text();
    html = html.replace(/env\(\s*safe-area-inset-(top|bottom|left|right)\s*(,[^()]*(\([^()]*\))?[^()]*)?\)/g, (_, side) => ({ top: '59px', bottom: '34px', left: '0px', right: '0px' })[side]);
    r.fulfill({ response: res, body: html, headers: { ...res.headers(), 'content-type': 'text/html' } });
  });
  const page = await ctx.newPage();
  page.on('pageerror', (e) => log.push(`[pageerror] ${e.message}`));
  page.on('console', (m) => { if (m.type() === 'error') log.push(`[error] ${m.text()}`); });
  return { ctx, page };
}
const sb = (page, ink) => page.evaluate((h) => { document.getElementById('__sb')?.remove(); document.getElementById('__hi')?.remove(); document.body.insertAdjacentHTML('beforeend', h); }, STATUS_BAR(ink));
async function open(page) {
  await page.goto(BASE, { waitUntil: 'load', timeout: 120000 });
  await page.waitForFunction(() => typeof S !== 'undefined' && window.AdonisEngine, null, { timeout: 60000 });
  await page.waitForTimeout(1500);
  const home = await page.$('#home'); if (home) { await home.click().catch(() => {}); }
  await page.waitForTimeout(1200);
  await page.evaluate(() => { const h = document.getElementById('home'); if (h) h.style.display = 'none'; try { hideAuth(); } catch (e) {} });
  await page.addStyleTag({ content: '#auth{display:none!important}' });
  await page.evaluate(() => {
    const re = /env\(\s*safe-area-inset-(top|bottom|left|right)\s*(,[^()]*(\([^()]*\))?[^()]*)?\)/g;
    const px = { top: '59px', bottom: '34px', left: '0px', right: '0px' };
    for (const st of document.querySelectorAll('style')) st.textContent = st.textContent.replace(re, (_, side) => px[side]);
    try { S.recapSeen[addDays(weekStartOf(todayStr()), -7)] = true; cacheLocal(); render(); } catch (e) {}
  });
  await page.waitForTimeout(500);
}
async function tabTo(page, t, bs) {
  await page.evaluate(([t, bs]) => { tab = t; if (bs !== undefined) bsub = bs; cur = todayStr(); render(); window.scrollTo(0, 0); }, [t, bs]);
  await page.waitForTimeout(1200);
}
async function shot(page, name, ink = '#fff') { await sb(page, ink); await page.waitForTimeout(300); await page.screenshot({ path: `${OUT}/${name}.png` }); log.push('shot ' + name); }

for (const dark of [false, true]) {
  const tag = dark ? '-dark' : '';
  const { ctx, page } = await phone(dark);
  try {
    await open(page);
    log.push('seed ' + JSON.stringify(await page.evaluate(seedDemo)));
    await page.reload({ waitUntil: 'load' }); await open(page);
    for (const [t, bs, name] of [['today', undefined, 'today'], ['train', undefined, 'train'], ['eat', undefined, 'eat'], ['body', 'progress', 'progress'], ['body', 'records', 'records'], ['body', 'history', 'history']]) {
      try { await tabTo(page, t, bs); await shot(page, `m-${name}${tag}`); } catch (e) { log.push(`[failed] ${name}: ${e.message.split('\n')[0]}`); }
    }
    try { await tabTo(page, 'train'); await page.evaluate(() => startRest(90)); await page.waitForTimeout(3500); await shot(page, `m-rest${tag}`); } catch (e) { log.push(`[failed] rest: ${e.message.split('\n')[0]}`); }
    try { await page.evaluate(() => { REST = null; }); await tabTo(page, 'train'); await page.evaluate(() => openFocus()); await page.waitForTimeout(1500); await shot(page, `m-focus${tag}`); } catch (e) { log.push(`[failed] focus: ${e.message.split('\n')[0]}`); }
  } catch (e) { log.push(`[failed] ${tag}: ${e.message.split('\n')[0]}`); }
  await ctx.close();
}
writeFileSync(`${OUT}/log.txt`, log.join('\n') + '\n');
console.log(log.join('\n'));
await browser.close();
