// Official daily market prices for Kerala from Agmarknet, published on data.gov.in
// ("Current Daily Price of Various Commodities from Various Markets (Mandi)").
// Free key from data.gov.in, kept on the server as DATA_GOV_KEY. Prices are in ₹ per quintal.

const RESOURCE = "9ef84268-d588-465a-a308-a864a43d0070";
const BASE = `https://api.data.gov.in/resource/${RESOURCE}`;

// Agmarknet commodity names for each KrishiOne crop key
const NAMES = {
  paddy: /paddy|dhan/i, tapioca: /tapioca|cassava/i, banana: /banana|plantain/i, coconut: /^coconut$/i,
  arecanut: /arecanut|betelnut|supari/i, pepper: /pepper/i, rubber: /rubber/i, cashew: /cashew/i,
  ginger: /ginger ?\(green\)|^ginger$/i, turmeric: /turmeric/i, yam: /yam|suran/i, colocasia: /colacasia|colocasia|arvi/i,
  urad: /black gram|urd/i, cowpea: /cowpea|cow pea|long ?beans?|yard ?long/i, okra: /bhindi|ladies ?finger|okra/i,
  bittergourd: /bitter ?gourd/i, snakegourd: /snake ?g(ou|ua)rd/i, amaranth: /amaranth/i, chilli: /green chilli|chilly|chilli/i,
  cucumber: /cucumb/i, pumpkin: /pumpkin/i, ashgourd: /ash ?gourd|ash ?pumpkin|white pumpkin/i,
};

let cache = { at: 0, rows: [] }; // one fetch per hour per warm instance

async function keralaRows(key) {
  if (Date.now() - cache.at < 3600e3 && cache.rows.length) return cache.rows;
  // the dataset renamed the state from "Kerala" to "Keralam"; try both
  const tries = ["Keralam", "Kerala"].flatMap((st) => [`filters%5Bstate.keyword%5D=${st}`, `filters%5Bstate%5D=${st}`]);
  for (const f of tries) {
    const rows = [];
    for (let offset = 0; offset < 3000; offset += 1000) {
      const ctl = new AbortController(), t = setTimeout(() => ctl.abort(), 20000);
      let r;
      try { r = await fetch(`${BASE}?api-key=${encodeURIComponent(key)}&format=json&limit=1000&offset=${offset}&${f}`, { signal: ctl.signal }); }
      finally { clearTimeout(t); }
      if (r.status === 401 || r.status === 403) throw { status: 503, error: "bad_key" };
      if (!r.ok) throw { status: 502, error: "source", detail: r.status };
      const j = await r.json();
      const recs = Array.isArray(j.records) ? j.records : [];
      rows.push(...recs);
      if (recs.length < 1000) break;
    }
    if (rows.length) { cache = { at: Date.now(), rows }; return rows; }
  }
  return [];
}

const num = (v) => { const n = parseFloat(String(v ?? "").replace(/,/g, "")); return Number.isFinite(n) && n > 0 ? n : null; };
const dateKey = (v) => {
  const day = /^(\d{2})[/-](\d{2})[/-](\d{4})$/.exec(v);
  if (day) return `${day[3]}-${day[2]}-${day[1]}`;
  return /^\d{4}-\d{2}-\d{2}$/.test(v) ? v : "";
};

export default async function handler(req, res) {
  res.setHeader("content-type", "application/json");
  const key = (process.env.DATA_GOV_KEY || "").trim().replace(/^["']|["']$/g, "");
  if (!key) return res.status(503).send(JSON.stringify({ error: "no_key" }));
  if (req.query?.check === "1") { // what the dataset holds: counts only, never the key
    const r = await fetch(`${BASE}?api-key=${encodeURIComponent(key)}&format=json&limit=1000`);
    const j = await r.json().catch(() => ({}));
    const recs = j.records || [], states = {};
    recs.forEach((o) => { const st = o.state || o.State || "?"; states[st] = (states[st] || 0) + 1; });
    const kc = {}; (await keralaRows(key)).forEach((o) => { kc[o.commodity] = (kc[o.commodity] || 0) + 1; });
    return res.status(200).send(JSON.stringify({ keralaCommodities: kc, status: r.status, total: j.total, fields: (j.field || []).map((f) => f.id || f.name), sample: recs[0], states, updated: j.updated_date }));
  }
  const crop = String(req.query?.crop || "");
  const re = Object.hasOwn(NAMES, crop) ? NAMES[crop] : null;
  if (!re) return res.status(400).send(JSON.stringify({ error: "crop" }));
  try {
    const rows = await keralaRows(key);
    const pick = (o, k) => o[k] ?? o[k.charAt(0).toUpperCase() + k.slice(1)] ?? o[k.toLowerCase()];
    const out = rows
      .filter((o) => re.test(String(pick(o, "commodity") || "")))
      .map((o) => ({
        market: String(pick(o, "market") || "").replace(/\s*\(.*?\)\s*$/, "").trim(),
        district: String(pick(o, "district") || ""),
        commodity: String(pick(o, "commodity") || ""),
        variety: String(pick(o, "variety") || ""),
        date: String(pick(o, "arrival_date") || ""),
        min: num(pick(o, "min_price")), max: num(pick(o, "max_price")), modal: num(pick(o, "modal_price")),
      }))
      .filter((x) => x.market && x.modal && dateKey(x.date))
      .sort((a, b) => dateKey(b.date).localeCompare(dateKey(a.date)));
    const latest = [];
    const seen = new Set();
    for (const row of out) {
      const key = `${row.district}|${row.market}|${row.variety}`.toLowerCase();
      if (seen.has(key)) continue;
      seen.add(key);
      latest.push(row);
    }
    res.setHeader("cache-control", "s-maxage=1800, stale-while-revalidate=3600");
    return res.status(200).send(JSON.stringify({ crop, unit: "quintal", rows: latest, total: latest.length, source: "https://agmarknet.gov.in/" }));
  } catch (e) {
    return res.status(e?.status || 500).send(JSON.stringify({ error: e?.error || "server" }));
  }
}
