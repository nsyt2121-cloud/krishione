// Records search/filters/export, stock warnings, money views, part-payments, spoken plot answers.
import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import { load } from './harness.js';

const open = [];
const app = (o) => { const h = load(o); open.push(h); return h; };
after(() => open.forEach(h => h.close()));

const north = { id: 'p1', name: 'വടക്കേ പറമ്പ്', aliases: [], area: 50, areaUnit: 'cent', crop: 'banana', variety: '', plants: 100, planted: '2026-09-01', harvestBy: null, notes: '', tasks: [] };
const field1 = { id: 'p2', name: 'ഒന്നാം കണ്ടം', aliases: [], area: 1, areaUnit: 'acre', crop: 'paddy', variety: '', plants: null, planted: '2026-10-01', harvestBy: null, notes: '', tasks: [] };
const ES = [
  { id: 'a', date: '2026-11-03', type: 'purchase', item: 'Urea', item_ml: 'യൂറിയ', qty: 2, unit: 'bag', amount: 1800, category: 'fertiliser' },
  { id: 'b', date: '2026-11-10', type: 'use', item: 'Urea', item_ml: 'യൂറിയ', qty: 1, unit: 'bag', field: 'വടക്കേ പറമ്പ്' },
  { id: 'c', date: '2026-12-02', type: 'expense', item: 'Wages', item_ml: 'കൂലി', amount: 2400, category: 'labour', field: 'ഒന്നാം കണ്ടം', said: 'മൂന്ന് പണിക്കാർക്ക് 2400 രൂപ കൂലി' },
  { id: 'd', date: '2026-12-05', type: 'sale', crop: 'banana', item: 'Banana', item_ml: 'ഏത്തപ്പഴം', qty: 10, unit: 'bunch', amount: 5000, field: 'വടക്കേ പറമ്പ്' },
  { id: 'e', date: '2026-12-06', type: 'sale', crop: 'tapioca', item: 'Tapioca', item_ml: 'കപ്പ', qty: 50, unit: 'kg', amount: 1500, unpaid: true, received: 500 },
];

test('search finds records by Malayalam words, English words and what was said', () => {
  const { T } = app({ entries: ES, prefs: { plots: [north, field1] } });
  const es = T.facts().es, f = q => [...T.filterRecords(es, { q })].map(e => e.id).sort().join('');
  assert.equal(f('യൂറിയ'), 'ab');
  assert.equal(f('urea'), 'ab');
  assert.equal(f('പണിക്കാർക്ക്'), 'c');
  assert.equal(f('banana 5000'), '');      // amounts are not in the text; words must all match
  assert.equal(f('banana'), 'd');
});

test('filters by kind, month and plot, including records with no plot', () => {
  const { T } = app({ entries: ES, prefs: { plots: [north, field1] } });
  const es = T.facts().es, ids = rf => [...T.filterRecords(es, rf)].map(e => e.id).sort().join('');
  assert.equal(ids({ type: 'sale' }), 'de');
  assert.equal(ids({ month: '2026-11' }), 'ab');
  assert.equal(ids({ plot: 'p1' }), 'bd');
  assert.equal(ids({ plot: 'none' }), 'ae');
  assert.equal(ids({ plot: 'p1', type: 'sale' }), 'd');
});

test('the records page shows the filtered count and totals', () => {
  const { T, doc } = app({ entries: ES, prefs: { plots: [north, field1] } });
  T.S.ui.rf = { q: '', type: 'sale', plot: '', month: '' };
  T.R.records(T.facts());
  const sum = doc.querySelector('#rsum').textContent;
  assert.match(sum, /2 \/ 5 records/);
  assert.match(sum, /Money in ₹5,500/);       // 5000 + 500 received so far
  assert.match(sum, /Still to receive ₹1,000/);
  assert.equal(doc.querySelectorAll('#diary .row').length, 2);
});

test('CSV export has a header, keeps Malayalam and quotes commas', () => {
  const { T } = app({ entries: ES, prefs: { plots: [north, field1] } });
  const csv = T.recordsCSV(T.facts().es);
  const lines = csv.replace(/^\ufeff/, '').split('\r\n');
  assert.match(lines[0], /^date,type,plot,crop,item/);
  assert.equal(lines.length, 6);
  assert.ok(csv.startsWith('\ufeff'));        // so spreadsheet apps read Malayalam correctly
  assert.match(csv, /വടക്കേ പറമ്പ്/);
  const tap = lines.find(l => l.includes('Tapioca'));
  assert.match(tap, /,yes,500,/);
});

test('part-payment: received money counts as money in, the rest is still to receive', () => {
  const { T } = app({ entries: ES });
  const F = T.facts();
  assert.equal(F.inn, 5500);
  assert.equal(F.due, 1000);
  assert.match(T.sentenceEn(F.es.find(e => e.id === 'e')), /₹500 received, ₹1,000 still to come/);
  assert.ok([...T.validateRecord({ date: '2026-12-01', type: 'sale', item: 'Tapioca', crop: 'tapioca', amount: 100, unpaid: true, received: 300 })].includes('received'));
});

test('money by plot, crop, month, season and year', () => {
  const { T } = app({ entries: ES, prefs: { plots: [north, field1] } });
  const F = T.facts();
  const byPlot = Object.fromEntries([...T.groupMoney(F, 'plot')].map(x => [x.label, [x.in, x.out]]));
  assert.deepEqual(byPlot['വടക്കേ പറമ്പ്'], [5000, 0]);
  assert.deepEqual(byPlot['ഒന്നാം കണ്ടം'], [0, 2400]);
  assert.deepEqual(byPlot['Whole farm'], [500, 1800]);
  const byCrop = Object.fromEntries([...T.groupMoney(F, 'crop')].map(x => [x.k, x.out]));
  assert.equal(byCrop.paddy, 2400);           // wages on the paddy plot count for paddy
  const months = [...T.groupMoney(F, 'month')].map(x => x.k);
  assert.deepEqual([...months], ['2026-12', '2026-11']);
  const seasons = [...T.groupMoney(F, 'season')].map(x => x.label);
  assert.deepEqual([...seasons], ['Mundakan 2026']);
  assert.equal(T.groupMoney(F, 'year')[0].due, 1000);
});

test('using more than the recorded stock gives a warning, not a block', () => {
  const { T } = app({ entries: ES });
  const short = [...T.stockShort([{ date: '2026-12-10', type: 'use', item: 'Urea', qty: 3, unit: 'bag' }])];
  assert.equal(short.length, 1);
  assert.equal(short[0].have, 1);
  assert.equal([...T.stockShort([{ date: '2026-12-10', type: 'use', item: 'Urea', qty: 1, unit: 'bag' }])].length, 0);
  assert.equal([...T.validateRecord({ date: '2026-12-10', type: 'use', item: 'Urea', qty: 3, unit: 'bag' })].length, 0);
});

test('a spoken plot answer is understood in Malayalam and Manglish', () => {
  const { T } = app({ prefs: { plots: [north, field1] } });
  assert.equal(T.plotFromSpeech('വടക്കേ പറമ്പിൽ').id, 'p1');
  assert.equal(T.plotFromSpeech('vadakke parambil').id, 'p1');
  assert.equal(T.plotFromSpeech('ഒന്നാം കണ്ടത്തിൽ').id, 'p2');
  assert.equal(T.plotFromSpeech('Field 1').id, 'p2');
  assert.equal(T.plotFromSpeech('ഇന്നലെ 10 വാഴ നട്ടു പിന്നെ 3 ചാക്ക് വളം ഇട്ടു'), null);
  assert.equal(T.plotFromSpeech('തെക്കേ പറമ്പ്'), null);
});

test('money by crop uses the crop planted on the plot at that time', () => {
  const plot = { ...north, crop: 'banana', planted: null };
  const es = [
    { id: 's1', date: '2026-01-10', type: 'sow', crop: 'paddy', item: 'Paddy', field: 'വടക്കേ പറമ്പ്' },
    { id: 'w1', date: '2026-02-01', type: 'expense', item: 'Wages', amount: 1000, category: 'labour', field: 'വടക്കേ പറമ്പ്' },
    { id: 's2', date: '2026-09-01', type: 'sow', crop: 'banana', item: 'Banana', qty: 100, field: 'വടക്കേ പറമ്പ്' },
    { id: 'w2', date: '2026-10-01', type: 'expense', item: 'Wages', amount: 3000, category: 'labour', field: 'വടക്കേ പറമ്പ്' },
  ];
  const { T } = app({ entries: es, prefs: { plots: [plot] } });
  const by = Object.fromEntries([...T.groupMoney(T.facts(), 'crop')].map(x => [x.k, x.out]));
  assert.equal(by.paddy, 1000);
  assert.equal(by.banana, 3000);
});

test('stock warning says why: no purchase, other unit, or not enough', () => {
  const { T } = app({ entries: [
    { id: 'a', date: '2026-11-03', type: 'purchase', item: 'Urea', qty: 50, unit: 'kg', amount: 1300 },
    { id: 'b', date: '2026-11-03', type: 'purchase', item: 'Potash', qty: 1, unit: 'bag', amount: 1700 },
  ] });
  const why = r => [...T.stockShort([r])].map(x => x.why).join();
  assert.equal(why({ date: '2026-12-10', type: 'use', item: 'Urea', qty: 1, unit: 'bag' }), 'unit');
  assert.equal(why({ date: '2026-12-10', type: 'use', item: 'Factamfos', qty: 1, unit: 'bag' }), 'none');
  assert.equal(why({ date: '2026-12-10', type: 'use', item: 'Potash', qty: 2, unit: 'bag' }), 'short');
  assert.equal(why({ date: '2026-12-10', type: 'use', item: 'Urea', qty: 20, unit: 'kg' }), '');
});

test('CSV keeps farmer text from running as a spreadsheet formula', () => {
  const { T } = app({});
  assert.equal(T.csvCell('=HYPERLINK("x")'), `"'=HYPERLINK(""x"")"`);
  assert.equal(T.csvCell(-5), '-5');
});

test('a filter for a plot or month that no longer exists is dropped', () => {
  const { T, doc } = app({ entries: ES, prefs: { plots: [north] } });
  T.S.ui.rf = { q: '', type: '', plot: 'gone', month: '1999-01' };
  T.R.records(T.facts());
  assert.equal(T.S.ui.rf.plot, '');
  assert.equal(T.S.ui.rf.month, '');
  assert.equal(doc.querySelectorAll('#diary .row').length, 5);
});

test('"did you mean" leaves everyday money words alone', () => {
  const { T } = app({});
  for (const w of ['ബാക്കി', 'baakki', 'കിട്ടി', 'തരും', 'രൂപയ്ക്ക്']) assert.equal(T.closeWord(w), null, w);
});
