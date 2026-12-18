// Phase 6: honest upload states, calculators, offline.
import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import { load as load0 } from './harness.js';
const open = []; const load = o => { const h = load0(o); open.push(h); return h; }; after(() => open.forEach(h => h.close()));

const tick = (ms = 0) => new Promise(r => setTimeout(r, ms));
// a fake account database: `set` behaves as the test says
const fakeCloud = setImpl => {
  const writes = [];
  const db = {
    doc: p => ({ set: d => { writes.push(p); return setImpl(p, d); }, delete: async () => {}, onSnapshot: (cb) => { setTimeout(() => cb({ exists: false, data: () => ({}) }), 0); return () => {}; } }),
    collection: () => ({ onSnapshot: (cb) => { setTimeout(() => cb({ docs: [] }), 0); return () => {}; } }),
  };
  return { claude: { use: async k => k === 'db' ? db : k === 'user' ? { id: async () => 'u1' } : null }, writes };
};
const rec = { date: '2026-12-18', type: 'expense', item: 'Wages', amount: 500, category: 'labour' };

test('offline: saving never waits for the upload, and the record shows "waiting to upload", not uploaded', async () => {
  const f = fakeCloud(p => p.includes('settings') ? Promise.resolve() : new Promise(() => {}));
  const { T, doc } = load({ claude: f.claude, now: '2026-12-18T10:00:00' });
  await tick(20);
  const done = await Promise.race([T.addEntries([rec]).then(() => 'returned'), tick(200).then(() => 'hung')]);
  assert.equal(done, 'returned');
  await tick(10);
  assert.equal(T.upState().st, 'wait');
  assert.match(doc.querySelector('#sync').textContent, /1 waiting to upload/);
  assert.equal(T.S.out.length, 1);
});

test('a refused upload is marked failed, kept on the phone, and offered a retry', async () => {
  const f = fakeCloud(p => p.includes('settings') ? Promise.resolve() : Promise.reject({ code: 'permission-denied' }));
  const { T, doc } = load({ claude: f.claude, now: '2026-12-18T10:00:00' });
  await tick(20);
  await T.addEntries([rec]); await tick(20);
  assert.equal(T.upState().st, 'fail');
  assert.equal(T.S.out.length, 1);
  assert.match(doc.querySelector('#sync').textContent, /could not upload.*Try again/);
  assert.doesNotMatch(doc.querySelector('#sync').textContent, /Saved to your account/);
});

test('a dropped connection is retried, and the record is uploaded when the server accepts it', async () => {
  let n = 0;
  const f = fakeCloud(p => p.includes('settings') ? Promise.resolve() : (++n === 1 ? Promise.reject({ code: 'unavailable' }) : Promise.resolve()));
  const { T } = load({ claude: f.claude, now: '2026-12-18T10:00:00' });
  await tick(20);
  await T.addEntries([rec]); await tick(20);
  assert.ok(n >= 1);
  T.flushOut(); await tick(20);
  assert.equal(T.S.out.length, 0);
  assert.equal(T.upState().st, 'ok');
});

test('the saved message says where the record is', () => {
  const { T } = load({});
  assert.equal(T.savedWhere(), 'saved_local');
  assert.equal(T.t('saved_local'), 'Saved on this phone');
});

test('transport: quintals and vehicle capacity give whole trips and a cost per quintal', () => {
  const { T } = load({});
  const r = T.calcTrans({ qty: 25, qunit: 'quintal', cap: 1, capunit: 'tonne', rate: 1500, load: 0.5 });
  assert.equal(r.kg, 2500); assert.equal(r.trips, 3); assert.equal(r.cost, 3 * 1500 + 2500 * 0.5);
  assert.ok(Math.abs(r.perQ - r.cost / 25) < 1e-9);
});

test('cost per plant and per kg; no harvest kg means no per-kg figure', () => {
  const { T } = load({});
  assert.deepEqual({ ...T.calcCost({ spend: 10000, plants: 200, kg: 0 }) }, { perPlant: 50, perKg: null, margin: null });
  const r = T.calcCost({ spend: 10000, plants: 0, kg: 500, price: 30 });
  assert.equal(r.perKg, 20); assert.equal(r.margin, 10);
});

test('cost from records counts only this crop, names whole-farm spending, converts quintals', () => {
  const es = [
    { id: 'a', date: '2026-11-01', type: 'expense', item: 'Wages', amount: 3000, category: 'labour', crop: 'banana' },
    { id: 'b', date: '2026-11-02', type: 'expense', item: 'Diesel', amount: 700, category: 'other' },
    { id: 'c', date: '2026-12-01', type: 'harvest', item: 'Banana', crop: 'banana', qty: 2, unit: 'quintal' },
    { id: 'd', date: '2026-12-02', type: 'harvest', item: 'Banana', crop: 'banana', qty: 5, unit: 'bunch' },
  ];
  const { T } = load({ entries: es });
  const r = T.recCost('banana');
  assert.equal(r.spend, 3000); assert.equal(r.farm, 700); assert.equal(r.kg, 200); assert.equal(r.other, true);
});

test('calculator inputs: empty, negative, zero, too large and not-a-number each get their own message', () => {
  const { T } = load({});
  const base = { tab: 'trans', tqty: '10', tqunit: 'quintal', tcap: '5', tcapunit: 'quintal', trate: '800', tload: '' };
  assert.equal(T.calcCheck({ ...base, trate: '' }), 'v_empty');
  assert.equal(T.calcCheck({ ...base, tqty: '-2' }), 'v_neg');
  assert.equal(T.calcCheck({ ...base, tcap: '0' }), 'v_zero');
  assert.equal(T.calcCheck({ ...base, tqty: '99999999' }), 'v_big');
  assert.equal(T.calcCheck({ ...base, _bad: { tqty: true } }), 'v_bad');
  assert.equal(T.calcCheck({ ...base, tqty: '1,5' }), 'v_bad');
  assert.equal(T.calcCheck({ ...base, tqty: '2.5.1' }), 'v_bad');
  assert.equal(T.calcCheck({ ...base, tqty: '.5' }), null);
  assert.equal(T.calcCheck(base), null);
  assert.equal(T.calcCheck({ tab: 'cost', cspend: '500', cplants: '', ckg: '' }), 'v_empty');
});

test('the calculator page draws every tab without errors, with a calculation tag', () => {
  const { T, doc, errors } = load({});
  for (const tab of ['fert', 'spray', 'plants', 'seed', 'yield', 'trans', 'cost', 'land']) {
    T.S.prefs.calc = { ...(T.S.prefs.calc || {}), tab }; T.R.calc();
    assert.ok(doc.querySelector('#calcOut'), tab);
    assert.match(doc.querySelector('#calcBox').textContent, /Calculation only/, tab);
  }
  assert.deepEqual(errors, []);
});

test('a plot or item name the AI wrote in another script (Tamil) is not kept', async () => {
  const fake = { json: async () => ({ kind: 'records', said_en: 'Paid wages', records: [{ type: 'expense', item: 'Wages', item_ml: 'கூலி', field: 'வாழத்தோட்டம்', amount: 2400, category: 'labour', date: '2026-12-17' }] }) };
  const { T } = load({ now: '2026-12-18T10:00:00', claude: { use: async k => k === 'sample' ? fake : null } });
  await tick(20);
  const r = await T.understand('ഇന്നലെ 3 പണിക്കാർക്ക് 2400 രൂപ കൂലി കൊടുത്തു');
  const rec = r.records[0];
  assert.equal(rec.amount, 2400);
  assert.equal(rec.field, null);
  assert.equal(rec.item_ml, null);
});

test('fertiliser given to a crop is taken from the fertiliser stock, not the crop seed', () => {
  const es = [{ id: 'p', date: '2026-12-18', type: 'purchase', item: 'Factamfos', qty: 2, unit: 'bag', amount: 2700, category: 'fertiliser', at: 1 }];
  const { T } = load({ entries: es, now: '2026-12-18T10:00:00' });
  const use = { date: '2026-12-18', type: 'use', item: 'Factamfos', crop: 'banana', qty: 1, unit: 'bag', field: 'South plot' };
  assert.equal(T.stockKey(use).startsWith('in:'), true);
  assert.deepEqual([...T.stockShort([use])], []);
  assert.equal(T.stockKey({ type: 'purchase', item: 'Banana sucker', crop: 'banana', qty: 300 }), 'seed:banana');
  const F = T.facts([use]); const st = Object.values(F.stock).find(x => x.key.startsWith('in:'));
  assert.equal(st.qty, 1);
});

test('selling a crop with no harvest recorded says the harvest is missing, not a purchase', () => {
  const { T } = load({ now: '2026-12-18T10:00:00' });
  const s = [...T.stockShort([{ date: '2026-12-18', type: 'sale', item: 'Banana', crop: 'banana', qty: 40, unit: 'bunch', amount: 24000 }])];
  assert.equal(s[0].why, 'noharv');
  assert.match(T.t('sw_noharv'), /No harvest/);
});

test('offline reading does not guess a harvest from weeding, or a done job from a plan for tomorrow', () => {
  const { T } = load({ now: '2026-12-18T10:00:00' });
  assert.equal(T.localParse('വാഴത്തോട്ടത്തിൽ കള പറിച്ചു, നാളെ വളം ഇടണം'), null);
  assert.equal(T.localParse('വാഴത്തോട്ടത്തിൽ കള പറിച്ചു'), null);
  assert.equal(T.localParse('നാളെ 2 ചാക്ക് യൂറിയ വാങ്ങണം'), null);
  // ordinary notes still work offline
  assert.equal(T.localParse('2 ചാക്ക് പൊട്ടാഷ് 900 രൂപയ്ക്ക് മേടിച്ചു')?.type, 'purchase');
  assert.equal(T.localParse('40 കുല കായ 24000 രൂപയ്ക്ക് വിറ്റു')?.type, 'sale');
  assert.equal(T.localParse('കപ്പ പറിച്ചു 6 ക്വിന്റൽ')?.type, 'harvest');
});
