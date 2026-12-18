// Weather honesty: unknown is not dry, old forecasts pick no day, IMD-named rain bands, harvest safety.
import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import { load } from './harness.js';

const open = [];
const app = (o) => { const h = load(o); open.push(h); return h; };
after(() => open.forEach(h => h.close()));

const NOW = '2026-12-18T09:00:00+05:30';
const day = (date, rain, mm) => ({ date, rain, mm, max: 31, min: 23, sky: 'sun' });
const wx = (days, ageH = 1, extra = {}) => ({ place: 'Thrissur, Kerala', free: true, at: '2026-12-18', ts: new Date(NOW).getTime() - ageH * 3600e3, days, ...extra });
// paddy sown long ago: ready now
const sow = { id: 's', date: '2026-08-01', type: 'sow', crop: 'paddy', item: 'Paddy', field: 'Field 1' };

test('a day with no rain data is never picked as a dry harvest day', () => {
  const { T } = app({ now: NOW, entries: [sow], prefs: { place: 'Thrissur, Kerala', forecast: wx([day('2026-12-18', null, null), day('2026-12-19', null, 0), day('2026-12-20', 10, 0)]) } });
  const p = T.plan(T.facts(), 'Field 1');
  assert.equal(T.iso(p.when), '2026-12-20');
  assert.ok([...T.wxAlerts()].some(a => a[1] === 'wx_unknown'));
});

test('an old forecast picks no harvest day and says so', () => {
  const { T } = app({ now: NOW, entries: [sow], prefs: { place: 'Thrissur, Kerala', forecast: wx([day('2026-12-18', 5, 0), day('2026-12-19', 5, 0)], 30) } });
  const p = T.plan(T.facts(), 'Field 1');
  assert.equal(p.inForecast, false);
  assert.equal(p.oldFc, true);
  assert.ok([...T.wxAlerts()].some(a => a[1] === 'wx_old'));
});

test('heavy rain bands follow IMD amounts', () => {
  const { T } = app({ now: NOW });
  assert.equal(T.rainBand(64.4), null);
  assert.equal(T.rainBand(64.5), 'heavy');
  assert.equal(T.rainBand(115.6), 'vheavy');
  assert.equal(T.rainBand(204.5), 'xheavy');
  assert.equal(T.rainBand(null), null);
});

test('rain in the next hours warns about spraying', () => {
  const hours = [{ time: '2026-12-18T09:00', rain: 10, mm: 0 }, { time: '2026-12-18T15:00', rain: 70, mm: 2 }];
  const { T } = app({ now: NOW, prefs: { place: 'Thrissur, Kerala', forecast: wx([day('2026-12-18', 70, 5), day('2026-12-19', 90, 80)], 1, { hours }) } });
  const ks = [...T.wxAlerts()].map(a => a[1]);
  assert.ok(ks.includes('wx_spray'));
  assert.ok(ks.includes('wx_heavy'));
  const heavy = [...T.wxAlerts()].find(a => a[1] === 'wx_heavy');
  assert.match(T.alertText(heavy), /80 mm/);
});

test('weather page shows "No data" instead of a dash or a dry day', () => {
  const { T, doc } = app({ now: NOW, prefs: { place: 'Thrissur, Kerala', forecast: wx([day('2026-12-18', null, null)]) } });
  T.R.weather(T.facts());
  const tile = doc.querySelector('#days div');
  assert.match(tile.textContent, /No data/);
  assert.ok(tile.classList.contains('unk'));
  assert.ok(!tile.classList.contains('go'));
});

test('a spray with no waiting period holds the harvest, even after an earlier safe spray', () => {
  const es = [sow,
    { id: 'p1', date: '2026-11-01', type: 'spray', item: 'Mancozeb', crop: 'paddy', field: 'Field 1', labelInterval: 7 },
    { id: 'p2', date: '2026-12-10', type: 'spray', item: 'Neem oil', crop: 'paddy', field: 'Field 1' }];
  const { T } = app({ now: NOW, entries: es, prefs: { place: 'Thrissur, Kerala', forecast: wx([day('2026-12-19', 5, 0)]) } });
  const p = T.plan(T.facts(), 'Field 1');
  assert.equal(p.blocked, true);
  assert.equal(p.inForecast, false);
});

test('a spray on the crop with no plot named also holds that crop', () => {
  const es = [sow, { id: 'p3', date: '2026-12-10', type: 'spray', item: 'Mancozeb', crop: 'paddy' }];
  const { T } = app({ now: NOW, entries: es });
  assert.equal(T.plan(T.facts(), 'Field 1').blocked, true);
});

test('the farmer can say the crop is ready, and the harvest headline is a forecast, not an order', () => {
  const young = { id: 's', date: '2026-11-20', type: 'sow', crop: 'paddy', item: 'Paddy', field: 'Field 1' };
  const fcst = wx([day('2026-12-18', 70, 6), day('2026-12-19', 10, 0)]);
  const { T, doc } = app({ now: NOW, entries: [young], prefs: { place: 'Thrissur, Kerala', forecast: fcst, readyOn: { 'Field 1': '2026-12-18' } } });
  const p = T.plan(T.facts(), 'Field 1');
  assert.equal(p.confirmed, true);
  assert.equal(T.iso(p.when), '2026-12-19');
  T.R.harvest(T.facts());
  assert.match(doc.querySelector('#harvestBox h2').textContent, /looks dry .*\(forecast\)/);
  assert.ok(doc.querySelector('[data-unready]'));
  assert.ok(doc.querySelector('[data-harv]'));
});

test('without confirmation a young crop is not ready and no day is picked', () => {
  const young = { id: 's', date: '2026-11-20', type: 'sow', crop: 'paddy', item: 'Paddy', field: 'Field 1' };
  const { T } = app({ now: NOW, entries: [young], prefs: { place: 'Thrissur, Kerala', forecast: wx([day('2026-12-19', 10, 0)]) } });
  const p = T.plan(T.facts(), 'Field 1');
  assert.equal(p.confirmed, false);
  assert.equal(p.inForecast, false);
});

test('markets compare net earnings after commission and other costs, not the highest price', () => {
  const mk = [
    { n: 'Thrissur', truck: 500, comm: 10, other: 0, prices: { paddy: 3000 }, src: { paddy: { t: 'manual', d: '2026-12-18' } } },
    { n: 'Palakkad', truck: 900, comm: 0, other: 200, prices: { paddy: 2900 } },
  ];
  const { T } = app({ now: NOW, prefs: { markets: mk, mcrop: 'paddy', sellQty: { paddy: 10 } } });
  const ms = [...T.markets(T.facts(), 'paddy')];
  // Thrissur: 30000 − 10% − 500 = 26500; Palakkad: 29000 − 900 − 200 = 27900
  assert.equal(ms[0].n, 'Palakkad');
  assert.equal(ms[0].net, 27900);
  assert.equal(ms.find(m => m.n === 'Thrissur').net, 26500);
  assert.equal(ms.find(m => m.n === 'Thrissur').src.t, 'manual');
  assert.equal(ms.find(m => m.n === 'Palakkad').src.t, 'old');
});

test('a market with a bad commission or no truck cost gets no net figure and says why', () => {
  const mk = [{ n: 'A', truck: null, prices: { paddy: 3000 } }, { n: 'B', truck: 0, comm: 150, prices: { paddy: 3000 } }];
  const { T } = app({ now: NOW, prefs: { markets: mk, mcrop: 'paddy', sellQty: { paddy: 10 } } });
  const ms = [...T.markets(T.facts(), 'paddy')];
  assert.ok(ms.every(m => m.net === null));
  assert.match(T.netWhy(ms.find(m => m.n === 'A')), /truck/);
  assert.match(T.netWhy(ms.find(m => m.n === 'B')), /Commission/);
});

test('official prices are marked as Agmarknet with their date and remembered for the trend', () => {
  const { T } = app({ now: NOW, prefs: { markets: [{ n: 'Thrissur', truck: 0, prices: {} }], mcrop: 'paddy' } });
  const c = T.facts() && { k: 'paddy', en: 'Paddy', ml: 'നെല്ല്', unit: 'quintal' };
  T.applyOfficial({ ...c }, { rows: [{ market: 'Thrissur', district: 'Thrissur', modal: 2800, date: '17/12/2026' }] }, 'quintal');
  assert.deepEqual({ ...T.S.prefs.markets[0].src.paddy }, { t: 'agm', d: '2026-12-17' });
  T.rememberPrices('paddy', [{ market: 'Thrissur', modal: 2850, date: '18/12/2026' }]);
  assert.equal(T.S.prefs.phist.paddy.length, 2);
});

test('dashboard weather card is never blank: it says the forecast is not loaded', () => {
  const { T, doc } = app({ now: NOW, prefs: { place: 'Thrissur, Kerala', forecast: null } });
  T.R.farm(T.facts());
  assert.match(doc.querySelector('#wxCard').textContent, /Weather not loaded.*rain is unknown/);
});

test('dashboard weather card shows today\'s rain chance, or "no data", and the next rainy day', () => {
  const { T, doc } = app({ now: NOW, prefs: { place: 'Thrissur, Kerala', forecast: wx([day('2026-12-18', null, null), day('2026-12-19', 80, 12)]) } });
  T.R.farm(T.facts());
  const tx = doc.querySelector('#wxCard').textContent;
  assert.match(tx, /Rain chance today: no data/);
  assert.match(tx, /Rain likely/);
});

test('Today lists open plot jobs and heavy-rain warnings; crops card shows progress', () => {
  const plot = { id: 'p1', name: 'North plot', aliases: [], crop: 'banana', planted: '2026-06-01', tasks: [{ id: 't1', text: 'Prop the bunches', done: false }, { id: 't2', text: 'Done job', done: true }] };
  const { T, doc } = app({ now: NOW, entries: [{ id: 'x', date: '2026-12-01', type: 'expense', item: 'Wages', amount: 100, category: 'labour' }],
    prefs: { plots: [plot], place: 'Thrissur, Kerala', forecast: wx([day('2026-12-18', 90, 70)]) } });
  T.R.farm(T.facts());
  const todo = doc.querySelector('#todo').textContent;
  assert.match(todo, /North plot: Prop the bunches/);
  assert.doesNotMatch(todo, /Done job/);
  assert.match(todo, /heavy rain/);
  assert.equal(doc.querySelector('#cropCard').hidden, false);
  assert.match(doc.querySelector('#crops').textContent, /North plot/);
});

test('Ask AI gets worked-out facts: this month by crop, yesterday, crops near harvest', () => {
  const es = [
    { id: 'b1', date: '2026-12-02', type: 'expense', item: 'Wages', amount: 2400, category: 'labour', field: 'North plot' },
    { id: 'b2', date: '2026-12-17', type: 'purchase', item: 'Potash', qty: 1, unit: 'bag', amount: 1700, category: 'fertiliser', field: 'North plot' },
    { id: 's', date: '2026-08-01', type: 'sow', crop: 'paddy', item: 'Paddy', field: 'Field 1' },
    { id: 'o', date: '2026-10-05', type: 'expense', item: 'Wages', amount: 999, category: 'labour' },
  ];
  const plot = { id: 'p1', name: 'North plot', aliases: [], crop: 'banana', planted: '2026-06-01', tasks: [] };
  const { T } = app({ now: NOW, entries: es, prefs: { plots: [plot] } });
  const ff = T.farmFacts(T.facts());
  assert.match(ff, /This month \(2026-12\): money in ₹0, spent ₹4100/);
  assert.match(ff, /by crop: Banana: spent ₹4100/);
  assert.match(ff, /Recorded yesterday \(2026-12-17\): 2026-12-17: Bought 1 bag Potash/);
  assert.match(ff, /Paddy in Field 1: planted 2026-08-01/);
  assert.doesNotMatch(ff.split('\n').find(l => l.startsWith('This month')), /999/);
  const pr = T.chatPrompt('How much did I spend on banana this month?');
  assert.match(pr, /answer only from FARM FACTS/);
  assert.doesNotMatch(pr, /Farm data: /);
});

test('community search and crop/district filters work on the loaded posts, and the privacy note is shown', () => {
  const { T, win, doc } = app({ now: NOW });
  win.K1community = { watch: () => () => {}, uid: 'me' };
  T.R.community();
  assert.match(doc.querySelector('.cmpriv').textContent, /records, money, plots and email are never shown/);
  T.CM.posts = [
    { id: 'a', type: 'question', crop: 'banana', district: 'Thrissur', name: 'Ravi', text: 'Banana leaves turning yellow', likes: 0, at: Date.now() },
    { id: 'b', type: 'tip', crop: 'paddy', district: 'Palakkad', name: 'Sita', text: 'Drain the field before harvest', likes: 2, at: Date.now() },
  ];
  T.CM.q = 'yellow'; T.drawFeed();
  assert.equal(doc.querySelectorAll('#commFeed [data-like]').length, 1);
  T.CM.q = ''; T.CM.fdist = 'Palakkad'; T.drawFeed();
  assert.match(doc.querySelector('#commFeed').textContent, /Drain the field/);
  assert.match(doc.querySelector('#cmCount').textContent, /1 of the latest 2 posts/);
  T.CM.fdist = ''; T.CM.fcrop = 'cowpea'; T.drawFeed();
  assert.match(doc.querySelector('#commFeed').textContent, /No posts match/);
});
