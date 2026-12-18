// Official daily market prices for Kerala from Agmarknet, published on data.gov.in
// ("Current Daily Price of Various Commodities from Various Markets (Mandi)").
// Free key from data.gov.in, kept on the server as DATA_GOV_KEY. Prices are in ₹ per quintal.

const RESOURCE = "9ef84268-d588-465a-a308-a864a43d0070";
const BASE = `https://api.data.gov.in/resource/${RESOURCE}`;

// Agmarknet commodity names for each KrishiOne crop key
const NAMES = {
  paddy: /paddy|dhan/i, tapioca: /tapioca|cassava/i, banana: /banana|plantain/i, coconut: /^coconut|copra/i,
  arecanut: /arecanut|betelnut|supari/i, pepper: /pepper/i, rubber: /rubber/i, cashew: /cashew/i,
  ginger: /ginger/i, turmeric: /turmeric/i, yam: /yam|suran/i, colocasia: /colacasia|colocasia|arvi/i,
  urad: /black gram|urd/i, cowpea: /cowpea|cow pea|long ?beans?|yard ?long/i, okra: /bhindi|ladies ?finger|okra/i,
  bittergourd: /bitter ?gourd/i, snakegourd: /snake ?g(ou|ua)rd/i, amaranth: /amaranth/i, chilli: /green chilli|chilly|chilli/i,
  cucumber: /cucumb/i, pumpkin: /pumpkin/i, ashgourd: /ash ?gourd|ash ?pumpkin|white pumpkin/i,
};

let cache = { at: 0, rows: [] }; // one fetch per hour per warm instance

async function keralaRows(key) {
  if (Date.now() - cache.at < 3600e3 && cache.rows.length) return cache.rows;
  const tries = ["filters%5Bstate.keyword%5D=Kerala", "filters%5Bstate%5D=Kerala"];
  for (const f of tries) {
    const rows = [];
    for (let offset = 0; offset < 3000; offset += 1000) {
      const ctl = new AbortController(), t = setTimeout(() => ctl.abort(), 20000);
      let r;
      try { r = await fetch(`${BASE}?api-key=${encodeURIComponent(key)}&format=json&limit=1000&offset=${offset}&${f}`, { signal: ctl.signal }); }
      finally { clearTimeout(t); }
      if (r.status === 401 || r.status === 403) { const m = (await r.text().catch(()=>"")).slice(0, 200); throw { status: 503, error: "bad_key", detail: r.status + " " + m, keyShape: { length: key.length, looksRight: /^579b[0-9a-f]{52}$/.test(key) } }; }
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

export default async function handler(req, res) {
  res.setHeader("content-type", "application/json");
  const key = (process.env.DATA_GOV_KEY || "").trim().replace(/^["']|["']$/g, "");
  if (!key) return res.status(503).send(JSON.stringify({ error: "no_key" }));
  const crop = String(req.query?.crop || "");
  const re = NAMES[crop];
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
      .filter((x) => x.market && x.modal)
      .sort((a, b) => b.modal - a.modal)
      .slice(0, 25);
    res.setHeader("cache-control", "s-maxage=1800, stale-while-revalidate=3600");
    return res.status(200).send(JSON.stringify({ crop, unit: "quintal", rows: out, total: rows.length, source: "https://agmarknet.gov.in/" }));
  } catch (e) {
    return res.status(e?.status || 500).send(JSON.stringify({ error: e?.error || "server", detail: e?.detail, keyShape: e?.keyShape }));
  }
}
