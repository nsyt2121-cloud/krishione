// Loads the real index.html in jsdom and exposes the app's internal functions for tests.
// The page is not changed: a line that hands the functions to the test is added only here.
import { JSDOM, VirtualConsole } from 'jsdom';
import { readFileSync } from 'node:fs';

const HTML = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
const EXPOSE = ['S', 'facts', 'plan', 'sentence', 'sentenceEn', 'sentenceMl', 'localParse', 'validateRecord', 'cropOf', 'inputOf',
  'calcFert', 'calcSpray', 'calcPlants', 'calcSeed', 'calcLand', 'calcCheck', 'calcYield', 'calcTrans', 'calcCost', 'recCost', 'money', 'lowStock', 'fieldName', 'W', 't', 'iso', 'today',
  'addEntries', 'updateEntry', 'removeEntry', 'render', 'R', 'stockUnitLabel', 'priceStatus', 'sJson', 'summary', 'SAMPLE', 'plots', 'plotByName', 'autoPlot', 'plotCheck', 'plotAcres', 'areaText', 'stageOf', 'drawPending', 'plotChips', 'closeWord', 'INPUTS', 'filterRecords', 'understand', 'stockShort', 'stockKey', 'upState', 'flushOut', 'savedWhere', 'CM', 'drawFeed', 'farmFacts', 'chatPrompt', 'markets', 'quoteSrc', 'netWhy', 'applyOfficial', 'rememberPrices', 'wxAlerts', 'wxOld', 'rainBand', 'alertText', 'plan', 'recordsCSV', 'cropOn', 'csvCell', 'drawFilters', 'sumMoney', 'groupMoney', 'stockShort', 'plotFromSpeech', 'confirmAsk', 'needsPlot', 'drawDiary', 'setPending', 'unpaidText'];

export function load({ lang = 'en', entries = [], prefs = {}, now, claude } = {}) {
  // drop external scripts (shim, login) and the network; keep the app script
  let html = HTML.replace(/<script[^>]*src=[^>]*><\/script>/g, '');
  // the app runs inside one block { ... }: add the hook just before the block closes
  const i = html.lastIndexOf('}\n</script>');
  const expose = `\n;window.__T = {${EXPOSE.map(n => `${n}: typeof ${n}!=='undefined' ? ${n} : undefined`).join(', ')}};\n`;
  html = html.slice(0, i) + expose + html.slice(i);
  const errors = [];
  const vc = new VirtualConsole();
  vc.on('jsdomError', e => errors.push(e.message + (e.detail ? ' ' + (e.detail.stack || e.detail).toString().split('\n').slice(0, 3).join(' | ') : '')));
  const dom = new JSDOM(html, {
    virtualConsole: vc,
    url: 'http://localhost/#farm', runScripts: 'dangerously', pretendToBeVisual: true,
    beforeParse(w) {
      w.localStorage.setItem('k1e', JSON.stringify(entries));
      w.localStorage.setItem('k1p', JSON.stringify({ lang, guided: true, ...prefs }));
      w.matchMedia = () => ({ matches: false, addEventListener() {}, addListener() {}, removeEventListener() {} });
      w.IntersectionObserver = class { observe() {} unobserve() {} disconnect() {} };
      w.ResizeObserver = class { observe() {} unobserve() {} disconnect() {} };
      w.Element.prototype.animate = function () { return { finished: Promise.resolve(), cancel() {}, onfinish: null }; };
      w.Element.prototype.scrollIntoView = function () {};
      w.HTMLCanvasElement.prototype.getContext = () => null;
      w.SVGElement.prototype.getTotalLength = () => 100;
      w.SVGElement.prototype.getBBox = () => ({ x: 0, y: 0, width: 100, height: 100 });
      w.fetch = async () => { throw new Error('no network in tests'); };
      w.navigator.serviceWorker = undefined;
      w.scrollTo = () => {};
      if (claude) w.claude = claude;
      if (now) { const N = new Date(now).getTime(); const D = w.Date; w.Date = class extends D { constructor(...a) { super(...(a.length ? a : [N])); } static now() { return N; } }; }
    },
  });
  const T = dom.window.__T;
  if (!T) throw new Error('app script did not finish loading: ' + errors.join('\n'));
  return { T, win: dom.window, doc: dom.window.document, errors, close: () => dom.window.close() };
}
