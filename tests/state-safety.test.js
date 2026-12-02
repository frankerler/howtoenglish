// Checks that learning progress survives app updates.
// Run: node tests/state-safety.test.js   (needs Playwright + Chromium)
const { chromium } = require('playwright');
const path = require('path');
const URL = 'file://' + path.resolve(__dirname, '..', 'index.html');
const KEY = 'englishQuest_v1';

// A save written by the very first version of the app (schema v1, old word ids).
const OLD_SAVE = {
  v: 1, name: 'Testkind', avatar: '🦊', created: '2026-11-20',
  quests: [{ d: '2026-11-28', vr: 6, vt: 8, gr: 4, gt: 5, g: 'past', sp: 3 }, { d: '2026-11-29', vr: 7, vt: 8, gr: 5, gt: 5, g: 'perfect', sp: 3 }],
  days: ['2026-11-28', '2026-11-29'], lastDay: '2026-11-29', streak: 2,
  words: { w_nervous: { box: 3, due: '2026-12-01', r: 3, w: 0 }, w_secret: { box: 2, due: '2026-11-30', r: 2, w: 1 }, w_old_removed_word: { box: 4, due: '2026-12-05', r: 4, w: 0 } },
  grammar: { past: { r: 4, w: 1 } }, stickers: { s1: 2, s34: 1 }, chapters: 2, read: [0, 1], rescue: { r1: 1 },
  custom: [{ id: 'c_queue', topic: 'custom', unit: 'Unit 2', en: 'queue', de: 'Schlange', ex: 'queue' }],
  langMode: 'auto', rate: 0.9, sound: true, qi: 2, xi: 2, bonus: { d: '', n: 0 }, speakDone: 6
};

let failed = 0;
const check = (ok, msg) => { console.log((ok ? '  ✓ ' : '  ✗ ') + msg); if (!ok) failed++; };

async function withPage(seed, fn) {
  const b = await chromium.launch();
  const p = await (await b.newContext()).newPage();
  const errs = []; p.on('pageerror', e => errs.push(e.message)); p.on('dialog', d => d.accept());
  await p.goto(URL);
  await p.evaluate(seed => { localStorage.clear(); for (const k in seed) localStorage.setItem(k, seed[k]); }, seed);
  await p.reload();
  await fn(p);
  check(errs.length === 0, 'no JavaScript errors ' + (errs.length ? JSON.stringify(errs) : ''));
  await b.close();
}
const storage = p => p.evaluate(() => { const o = {}; for (let i = 0; i < localStorage.length; i++) { const k = localStorage.key(i); o[k] = localStorage.getItem(k); } return o; });

(async () => {
  console.log('1) Old save from the first version is kept and upgraded');
  await withPage({ [KEY]: JSON.stringify(OLD_SAVE) }, async p => {
    const st = await p.evaluate(() => S);
    check(st.name === 'Testkind', 'name kept');
    check(st.quests.length === 2 && st.streak === 2, 'quests and streak kept');
    check(st.words.w_nervous.box === 3 && st.words.w_old_removed_word.box === 4, 'word progress kept (also for words no longer in the list)');
    check(st.stickers.s34 === 1 && st.read.length === 2 && st.custom.length === 1, 'stickers, story and own words kept');
    check(st.unit === 't1a' && st.v === 2, 'new fields filled with defaults');
    const ls = await storage(p);
    check(Object.keys(ls).some(k => k.startsWith(KEY + '_bak_')), 'daily backup written');
    check(JSON.parse(ls[KEY]).quests.length === 2, 'main save still intact on disk');
  });

  console.log('2) A damaged save is set aside and the latest backup is loaded');
  await withPage({ [KEY]: '{"v":2,"name":"Testkind","quests":[{', [KEY + '_bak_2026-11-29']: JSON.stringify(OLD_SAVE) }, async p => {
    const st = await p.evaluate(() => S);
    check(st.quests.length === 2 && st.name === 'Testkind', 'progress restored from backup');
    const ls = await storage(p);
    check(Object.keys(ls).some(k => k.startsWith(KEY + '_damaged_')), 'damaged data kept aside, not deleted');
    check(await p.isVisible('text=beschädigt'), 'parent warning shown');
  });

  console.log('3) A new app version makes a backup before running');
  await withPage({ [KEY]: JSON.stringify(Object.assign({}, OLD_SAVE, { v: 2, appVersion: 'v0-test' })) }, async p => {
    const ls = await storage(p);
    check(Object.keys(ls).some(k => k.startsWith(KEY + '_pre_v0-test')), 'pre-update backup written');
    check((await p.evaluate(() => S.appVersion)) === (await p.evaluate(() => APP_VERSION)), 'version recorded');
  });

  console.log('4) Restoring an automatic backup works');
  await withPage({ [KEY]: JSON.stringify(Object.assign({}, OLD_SAVE, { v: 2, quests: [] })), [KEY + '_bak_2026-11-29']: JSON.stringify(OLD_SAVE) }, async p => {
    await p.evaluate(() => restoreKey('englishQuest_v1_bak_2026-11-29'));
    check((await p.evaluate(() => S.quests.length)) === 2, 'backup restored');
    const ls = await storage(p);
    check(Object.keys(ls).some(k => k.includes('_pre_before-restore-')), 'state before restore kept as backup');
  });

  console.log(failed ? `\n${failed} check(s) FAILED` : '\nAll checks passed');
  process.exit(failed ? 1 : 0);
})();
