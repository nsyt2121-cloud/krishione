// Tests for the bugs reported in live testing and for the farm logic around them.
// Run: npm test
import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import { load } from './harness.js';

const open = [];
const app = (o) => { const h = load(o); open.push(h); return h; };
after(() => open.forEach(h => h.close()));

const sow = (o = {}) => ({ id: 's1', date: '2026-10-01', type: 'sow', crop: 'banana', item: 'Banana', qty: 100, unit: null, ...o });

test('a banana planting with no field still gets a harvest plan', () => {
  const { T } = app({ entries: [sow()], now: '2026-12-18T10:00:00' });
  const F = T.facts();
  assert.deepEqual([...Object.keys(F.fields)], ['@banana']);
  const p = T.plan(F, '@banana');
  assert.equal(p.crop.k, 'banana');
  assert.ok(p.pct > 0 && p.pct < 1);
});

test('a later banana harvest with no field closes that cycle', () => {
  const { T } = app({ entries: [sow(), { id: 'h1', date: '2026-12-10', type: 'harvest', crop: 'banana', item: 'Banana', qty: 20, unit: 'bunch' }] });
  const p = T.plan(T.facts(), '@banana');
  assert.equal(p.done, true);
});

test('a planting whose crop is unknown is not treated as paddy', () => {
  const { T } = app({ entries: [sow({ crop: null, item: 'something', field: 'North plot' })] });
  const p = T.plan(T.facts(), 'North plot');
  assert.equal(p.unknown, true);
  assert.equal(p.crop, null);
});

test('the harvest page lists the field-less banana planting', () => {
  const { T, doc } = app({ entries: [sow()], now: '2026-12-18T10:00:00' });
  T.R.harvest(T.facts());
  assert.match(doc.querySelector('#harvestBox').textContent, /Banana/);
  assert.doesNotMatch(doc.querySelector('#harvestBox').textContent, /Nothing to plan/);
});

test('the planting sentence shows the number of plants, in both languages', () => {
  const { T } = app({ entries: [sow()] });
  const e = T.facts().es[0];
  assert.match(T.sentenceEn(e), /Planted 100 Banana/);
  assert.match(T.sentenceMl(e), /100 .*നട്ടു/);
});

test('the land converter refuses negative values instead of giving -500 cents', () => {
  const { T } = app({});
  assert.equal(T.calcCheck({ tab: 'land', lv: '-5', lu: 'acre' }), 'v_neg');
  assert.equal(T.calcCheck({ tab: 'land', lv: '5', lu: 'acre' }), null);
  assert.equal(Math.round(T.calcLand(5, 'acre').cent), 500);
});

test('calculators reject empty, zero, huge and impossible inputs', () => {
  const { T } = app({});
  assert.equal(T.calcCheck({ tab: 'plants', area: '1', row: '', gap: '2', areaUnit: 'acre', sunit: 'm' }), 'v_empty');
  assert.equal(T.calcCheck({ tab: 'plants', area: '1', row: '0', gap: '2' }), 'v_zero');
  assert.equal(T.calcCheck({ tab: 'spray', dose: '2', tank: '16', water: '200', area: '99999999999' }), 'v_big');
  assert.equal(T.calcCheck({ tab: 'seed', area: '1', row: '1', gap: '1', hill: '1', germ: '150' }), 'v_germ');
  assert.equal(T.calcCheck({ tab: 'fert', basis: 'acre', area: '1', n: '', p: '', k: '' }), 'v_empty');
  assert.equal(T.calcCheck({ tab: 'fert', basis: 'acre', area: '1', n: '40', p: '', k: '' }), null);
});

test('fertilizer math: phosphorus source first, then urea, then potash', () => {
  const { T } = app({});
  const r = T.calcFert({ n: 90, p: 45, k: 45, basis: 'ha', area: 1, areaUnit: 'ha', psrc: 'factamfos' });
  assert.equal(Math.round(r.pq), 225);   // 45 / 0.20
  assert.equal(Math.round(r.urea), 98);  // (90 - 45) / 0.46
  assert.equal(Math.round(r.mop), 75);   // 45 / 0.60
});

test('spending before harvest is shown as a balance, not a loss', () => {
  const { T, doc } = app({ entries: [{ id: 'f1', date: '2026-12-01', type: 'purchase', item: 'Urea', qty: 1, unit: 'bag', amount: 900, category: 'fertiliser' }] });
  T.R.money(T.facts());
  const k = doc.querySelector('#kpi').textContent;
  assert.match(k, /Balance so far/);
  assert.doesNotMatch(k, /Loss/);
  assert.match(k, /not a loss/);
});

test('a spray record without the product or the crop cannot be saved', () => {
  const { T } = app({});
  const base = { date: '2026-12-01', type: 'spray' };
  assert.deepEqual([...T.validateRecord({ ...base, item: 'pesticide', crop: null })], ['sprayItem', 'sprayCrop']);
  assert.deepEqual([...T.validateRecord({ ...base, item: 'Mancozeb', crop: 'banana' })], []);
});

test('record checks: negative amounts, zero quantity, future dates, missing planting crop', () => {
  const { T } = app({ now: '2026-12-18T10:00:00' });
  assert.ok(T.validateRecord({ date: '2026-12-01', type: 'purchase', item: 'Urea', amount: -5 }).includes('negative'));
  assert.ok(T.validateRecord({ date: '2026-12-01', type: 'harvest', item: 'Banana', crop: 'banana', qty: 0 }).includes('zero'));
  assert.ok(T.validateRecord({ date: '2027-03-01', type: 'expense', item: 'Wages', amount: 100 }).includes('date'));
  assert.ok(T.validateRecord({ date: '2026-12-01', type: 'sow', item: 'xyz' }).includes('sowCrop'));
});

test('low stock depends on the unit: 1 bag is low, 1 nut of produce is not an alert', () => {
  const { T } = app({});
  assert.equal(T.lowStock({ key: 'in:urea', unit: 'bag', qty: 1 }), true);
  assert.equal(T.lowStock({ key: 'in:urea', unit: 'kg', qty: 20 }), false);
  assert.equal(T.lowStock({ key: 'crop:coconut', unit: 'nut', qty: 1 }), false);
  assert.equal(T.lowStock({ key: 'x:thing', unit: '', qty: 1 }), false);
});

test('dashboard cards explain themselves instead of showing a bare number or a dash', () => {
  const { T, doc } = app({ entries: [{ id: 'f1', date: '2026-12-01', type: 'purchase', item: 'Urea', qty: 2, unit: 'bag', amount: 1800, category: 'fertiliser' }] });
  T.R.farm(T.facts());
  const g = doc.querySelector('#glance').textContent;
  assert.match(g, /1 item(?!s)/);
  assert.match(g, /Add a price/);
  assert.match(g, /Record a planting/);
  assert.doesNotMatch(g, /—/);
});

test('every saved record has a Change button', () => {
  const { T, doc } = app({ entries: [sow(), { id: 'p1', date: '2026-12-01', type: 'purchase', item: 'Urea', qty: 1, unit: 'bag', amount: 900 }] });
  T.R.records(T.facts());
  assert.equal(doc.querySelectorAll('#diary [data-edit]').length, 2);
});

test('saving the same record twice keeps one copy', async () => {
  const { T } = app({});
  const r = { id: 'dup1', date: '2026-12-01', type: 'expense', item: 'Wages', amount: 2400, category: 'labour' };
  await T.addEntries([r]);
  await T.addEntries([r]);
  assert.equal(T.facts().es.filter(e => e.id === 'dup1').length, 1);
});

test('a sale whose money has not come is kept apart from cash received', () => {
  const { T, doc } = app({ entries: [
    { id: 'u1', date: '2026-12-10', type: 'sale', crop: 'tapioca', item: 'Tapioca', qty: 50, unit: 'kg', amount: 1500, unpaid: true },
    { id: 'p1', date: '2026-12-11', type: 'sale', crop: 'coconut', item: 'Coconut', qty: 20, unit: 'nut', amount: 400 } ] });
  const F = T.facts();
  assert.equal(F.inn, 400);
  assert.equal(F.due, 1500);
  assert.match(T.sentenceEn(F.es.find(e => e.id === 'u1')), /money not received yet/);
  T.R.money(F);
  assert.match(doc.querySelector('#kpi').textContent, /Still to receive/);
  T.R.records(F);
  assert.equal(doc.querySelectorAll('#diary [data-paid]').length, 1);
});

test('marking an unpaid sale as received moves it into cash received', async () => {
  const { T } = app({ entries: [{ id: 'u1', date: '2026-12-10', type: 'sale', crop: 'tapioca', item: 'Tapioca', qty: 50, unit: 'kg', amount: 1500, unpaid: true }] });
  const { unpaid, ...rest } = T.facts().es[0];
  await T.updateEntry(rest);
  const F = T.facts();
  assert.equal(F.inn, 1500);
  assert.equal(F.due, 0);
});

test('market explains when no Kerala market reported paddy, and when the service failed', () => {
  const { T, doc } = app({});
  T.S.prefs.mcrop = 'paddy';
  T.S.prefs.offCheck = { paddy: { at: Date.now(), ok: true, n: 0 } };
  T.R.market(T.facts());
  const txt = doc.querySelector('[data-pg="market"]').textContent;
  assert.match(txt, /No Kerala market reported/);
  assert.match(txt, /Supplyco/);
  T.S.prefs.offCheck = { paddy: { at: Date.now(), ok: false, n: 0 } };
  T.R.market(T.facts());
  assert.match(doc.querySelector('[data-pg="market"]').textContent, /did not answer/);
});

test('the AI never sees an internal crop-cycle key as a field name', () => {
  const { T } = app({ entries: [sow()] });
  T.S.entries.length; // loaded
  const s = T.summary(T.facts());
  assert.doesNotMatch(s, /@banana/);
  assert.match(s, /"plants":100/);
});

test('a spray whose product is a crop name is not accepted', () => {
  const { T } = app({});
  assert.ok([...T.validateRecord({ date: '2026-12-01', type: 'spray', item: 'Paddy', crop: 'paddy' })].includes('sprayItem'));
});

test('a spray record shows the product name and the crop', () => {
  const { T } = app({});
  const e = { date: '2026-12-01', type: 'spray', item: 'Mancozeb', item_ml: 'മാങ്കോസെബ്', crop: 'paddy', field: 'Field 1' };
  assert.match(T.sentenceEn(e), /Sprayed Mancozeb on Paddy/);
  assert.match(T.sentenceMl(e), /മാങ്കോസെബ് അടിച്ചു \(നെല്ല്\)/);
});
