// My Farm plots: linking, planting details, money per plot, checks and the page.
import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import { load } from './harness.js';

const open = [];
const app = (o) => { const h = load(o); open.push(h); return h; };
after(() => open.forEach(h => h.close()));

const north = { id: 'p1', name: 'North plot', aliases: ['Vadakke parambu'], place: '', area: 50, areaUnit: 'cent', crop: 'banana', variety: 'Nendran', plants: 120, planted: '2026-09-01', harvestBy: null, notes: '', tasks: [] };
const field1 = { id: 'p2', name: 'Field 1', aliases: [], area: 1, areaUnit: 'acre', crop: 'paddy', variety: 'Uma', plants: null, planted: '2026-10-01', harvestBy: '2027-02-10', notes: '', tasks: [] };
const NOW = '2026-12-18T10:00:00';

test('a plot with crop and planting date gets a harvest plan without any planting record', () => {
  const { T } = app({ prefs: { plots: [north] }, now: NOW });
  const p = T.plan(T.facts(), 'North plot');
  assert.equal(p.crop.k, 'banana');
  assert.equal(p.f.sow.qty, 120);
  assert.ok(p.pct > 0.3 && p.pct < 0.4); // day 108 of 300
});

test("the farmer's expected harvest date is used instead of the crop's usual time", () => {
  const { T } = app({ prefs: { plots: [field1] }, now: NOW });
  const p = T.plan(T.facts(), 'Field 1');
  assert.equal(T.iso(p.ready), '2027-02-10');
  assert.equal(p.days, 132);
});

test('records that use an old plot name, in any case, belong to the plot', () => {
  const { T } = app({ prefs: { plots: [north] }, entries: [
    { id: 'a', date: '2026-12-01', type: 'use', item: 'Potash', qty: 1, unit: 'bag', field: 'vadakke parambu' },
    { id: 'b', date: '2026-12-02', type: 'expense', item: 'Wages', amount: 2400, category: 'labour', field: 'NORTH PLOT' },
    { id: 'c', date: '2026-12-03', type: 'sale', crop: 'banana', item: 'Banana', qty: 2, unit: 'bunch', amount: 900, field: 'North plot' },
    { id: 'd', date: '2026-12-04', type: 'sale', crop: 'banana', item: 'Banana', qty: 1, unit: 'bunch', amount: 500, field: 'North plot', unpaid: true } ] });
  const f = T.facts().fields['North plot'];
  assert.equal(f.n, 4);
  assert.equal(f.out, 2400);
  assert.equal(f.inn, 900); // the unpaid sale is not money received
  assert.equal(T.plotByName('vadakke PARAMBU').id, 'p1');
});

test('new records link to a plot only when there is one sensible answer', () => {
  const { T } = app({ prefs: { plots: [north, field1] } });
  const spray = T.autoPlot({ type: 'spray', crop: 'paddy', item: 'Mancozeb' });
  assert.equal(spray.field, 'Field 1'); // only one paddy plot
  const sow = T.autoPlot({ type: 'sow', crop: 'banana', item: 'Banana', qty: 10 });
  assert.equal(sow.field, undefined); // a new planting may be a new plot: ask
  const buy = T.autoPlot({ type: 'purchase', item: 'Urea', qty: 1, unit: 'bag' });
  assert.equal(buy.field, undefined); // purchases are for the whole farm
  const named = T.autoPlot({ type: 'use', item: 'Urea', field: 'vadakke parambu' });
  assert.equal(named.field, 'North plot');
});

test('with only one plot, only work that fits its crop goes to it', () => {
  const { T } = app({ prefs: { plots: [north] } });
  assert.equal(T.autoPlot({ type: 'use', item: 'Urea', qty: 1 }).field, 'North plot');
  assert.equal(T.autoPlot({ type: 'spray', crop: 'banana', item: 'Mancozeb' }).field, 'North plot');
  assert.equal(T.autoPlot({ type: 'spray', crop: 'paddy', item: 'Mancozeb' }).field, undefined);
  assert.equal(T.autoPlot({ type: 'sow', crop: 'tapioca', item: 'Tapioca', qty: 50 }).field, undefined);
});

test("a newer planting record wins over the plot's setup", () => {
  const { T } = app({ prefs: { plots: [north] }, entries: [
    { id: 's2', date: '2026-12-10', type: 'sow', crop: 'banana', item: 'Banana', qty: 80, field: 'North plot' } ] });
  const f = T.facts().fields['North plot'];
  assert.equal(f.sow.date, '2026-12-10');
  assert.equal(f.sow.qty, 80);
});

test('the did-you-mean helper leaves plot names alone', () => {
  const { T } = app({ prefs: { plots: [{ ...north, name: 'വടക്കേ പറമ്പ്' }] } });
  assert.equal(T.closeWord('വടക്കേ'), null);
  assert.equal(T.closeWord('പറമ്പിൽ'), null);
});

test('real product names pass the spray check; a bare crop name does not', () => {
  const { T } = app({});
  const names = ['Neem oil', 'Mancozeb', 'Bordeaux mixture', 'Copper oxychloride', 'Coconut oil soap', 'Banana pseudostem trap', 'Pseudomonas', 'മാങ്കോസെബ്', 'വേപ്പെണ്ണ'];
  const bad = names.filter(n => [...T.validateRecord({ date: '2026-12-01', type: 'spray', item: n, crop: 'paddy' })].includes('sprayItem'));
  assert.deepEqual([...bad], []);
  for (const n of ['Paddy', 'നെല്ല്', 'banana']) assert.ok([...T.validateRecord({ date: '2026-12-01', type: 'spray', item: n, crop: 'paddy' })].includes('sprayItem'), n);
});

test('the voice preview asks which plot, and a tap sets it', () => {
  const { T, doc } = app({ prefs: { plots: [north, field1] } });
  const html = T.plotChips({ type: 'sow', crop: 'banana' }, 0);
  assert.match(html, /Which plot\?/);
  assert.match(html, /North plot/);
  assert.match(html, /Field 1/);
  assert.equal(T.plotChips({ type: 'purchase' }, 0), '');
});

test('plot checks: name, duplicates, area, plants and dates', () => {
  const { T } = app({ now: NOW });
  const others = [north];
  assert.equal(T.plotCheck({ name: '' }, others), 'pl_v_name');
  assert.equal(T.plotCheck({ name: 'north PLOT' }, others), 'pl_v_dup');
  assert.equal(T.plotCheck({ name: 'Vadakke parambu' }, others), 'pl_v_dup');
  assert.equal(T.plotCheck({ name: 'X', area: '-5' }, others), 'pl_v_area');
  assert.equal(T.plotCheck({ name: 'X', area: '0' }, others), 'pl_v_area');
  assert.equal(T.plotCheck({ name: 'X', plants: '2.5' }, others), 'pl_v_plants');
  assert.equal(T.plotCheck({ name: 'X', planted: '2027-01-05' }, others), 'pl_v_planted');
  assert.equal(T.plotCheck({ name: 'X', planted: '2026-10-01', harvestBy: '2026-09-01' }, others), 'pl_v_harvest');
  assert.equal(T.plotCheck({ name: 'South', area: '25', plants: '40', planted: '2026-10-01' }, others), null);
});

test('area is shown with a conversion', () => {
  const { T } = app({});
  assert.equal(T.plotAcres({ area: 50, areaUnit: 'cent' }), 0.5);
  assert.match(T.areaText({ area: 50, areaUnit: 'cent' }), /50 cent \(0.5 acre\)/);
  assert.match(T.areaText({ area: 1, areaUnit: 'hectare' }), /1 hectare \(247/);
});

test('the My Farm page lists plots and opens one with its money, tasks and history', () => {
  const { T, doc } = app({ prefs: { plots: [{ ...north, tasks: [{ id: 't1', text: 'Weeding', done: false }] }] }, now: NOW, entries: [
    { id: 'b', date: '2026-12-02', type: 'expense', item: 'Wages', amount: 2400, category: 'labour', field: 'North plot' } ] });
  T.R.plots(T.facts());
  const list = doc.querySelector('#plotBox').textContent;
  assert.match(list, /North plot/);
  assert.match(list, /Growing/);
  assert.match(list, /1 jobs to do/);
  doc.querySelector('[data-plot-open="p1"]').click(); T.R.plots(T.facts());
  const d = doc.querySelector('#plotBox').textContent;
  assert.match(d, /Nendran/);
  assert.match(d, /Weeding/);
  assert.match(d, /Paid for Wages/);
  assert.match(d, /Spent per plant so far/);
});

test('places named in old records can be turned into plots in one tap', () => {
  const { T, doc } = app({ entries: [{ id: 'a', date: '2026-12-01', type: 'use', item: 'Urea', qty: 1, unit: 'bag', field: 'East field' }] });
  T.R.plots(T.facts());
  assert.match(doc.querySelector('#plotBox').textContent, /East field/);
  doc.querySelector('[data-plot-import]').click();
  assert.deepEqual([...T.plots().map(p => p.name)], ['East field']);
});

test('adding a plot through the form saves it; a bad area is refused', () => {
  const { T, doc, win } = app({ now: NOW });
  T.R.plots(T.facts());
  doc.querySelector('[data-plot-new]').click(); T.R.plots(T.facts());
  const f = doc.querySelector('#plotForm');
  f.elements.name.value = 'South'; f.elements.area.value = '-3';
  f.dispatchEvent(new win.Event('submit', { bubbles: true, cancelable: true }));
  assert.equal(T.plots().length, 0);
  assert.match(doc.querySelector('#plotErr').textContent, /more than zero/);
  f.elements.area.value = '25'; f.elements.crop.value = 'tapioca'; f.elements.planted.value = '2026-11-01';
  f.dispatchEvent(new win.Event('submit', { bubbles: true, cancelable: true }));
  assert.equal(T.plots().length, 1);
  assert.equal(T.plots()[0].crop, 'tapioca');
});

test('renaming a plot keeps old records linked through the old name', () => {
  const { T, doc, win } = app({ prefs: { plots: [north] }, entries: [{ id: 'a', date: '2026-12-01', type: 'use', item: 'Urea', qty: 1, unit: 'bag', field: 'North plot' }] });
  T.S.ui.plotForm = 'p1'; T.R.plots(T.facts());
  const f = doc.querySelector('#plotForm');
  f.elements.name.value = 'Banana garden';
  f.dispatchEvent(new win.Event('submit', { bubbles: true, cancelable: true }));
  assert.equal(T.plots()[0].name, 'Banana garden');
  assert.equal(T.facts().fields['Banana garden'].n, 1);
});

test('records written with an old plot name show the current plot name', () => {
  const { T } = app({ prefs: { plots: [north] } });
  assert.equal(T.fieldName('Vadakke parambu'), 'North plot');
  assert.match(T.sentenceEn({ type: 'use', item: 'Urea', qty: 1, unit: 'bag', field: 'vadakke parambu', date: '2026-12-01' }), /in North plot/);
});

test('a plot named in Malayalam matches the same place said in English or Manglish', () => {
  const { T } = app({ prefs: { plots: [{ ...north, name: 'വടക്കേ പറമ്പ്', aliases: [] }, { ...field1, name: 'ഒന്നാം കണ്ടം' }] } });
  assert.equal(T.plotByName('North plot').id, 'p1');
  assert.equal(T.plotByName('vadakke parambu').id, 'p1');
  assert.equal(T.plotByName('Field 1').id, 'p2');
  assert.equal(T.plotByName('South plot'), null);
});
