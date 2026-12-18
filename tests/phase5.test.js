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
