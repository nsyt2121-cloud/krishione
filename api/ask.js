// KrishiOne AI endpoint: the page sends a task, an AI model answers.
// Free by default: Google Gemini's free tier (GEMINI_API_KEY from aistudio.google.com).
// Optional: Claude (ANTHROPIC_API_KEY) if no Gemini key is set.
// Keys live only in Vercel's environment, never in the page.
import Anthropic from "@anthropic-ai/sdk";

const MAX_PROMPT = 12000;
const SYSTEM = `You are the AI engine of KrishiOne, a farm record and decision app for small farmers in Kerala, India.
You only help with farming: understanding what a farmer said (in any Kerala dialect, Manglish or English), their farm records, crop and market prices, weather, and farming advice.
If a request is not about farming, reply with JSON {"kind":"unclear"} and nothing else.
Follow the output format the request asks for exactly: reply with only the JSON object, no extra text. Never invent numbers.`;

// Abuse limits. Best effort: each server instance counts on its own, so this slows a misuser down, it is not a hard quota.
const WINDOW_MS = 10 * 60 * 1000, MAX_CALLS = 60, hits = new Map();
const limited = ip => {
  const now = Date.now(), list = (hits.get(ip) || []).filter(t => now - t < WINDOW_MS);
  list.push(now); hits.set(ip, list);
  if (hits.size > 5000) for (const [k, v] of hits) if (!v.length || now - v[v.length - 1] > WINDOW_MS) hits.delete(k);
  return list.length > MAX_CALLS;
};
const clientIp = req => String(req.headers['x-real-ip'] || req.headers['x-forwarded-for'] || '').split(',')[0].trim() || 'unknown';
// a browser on another website may not use this endpoint (tools without a browser can still send no Origin)
const otherSite = req => { const o = req.headers.origin; if (!o) return false; try { return new URL(o).host !== req.headers.host; } catch (e) { return true; } };

const json = (res, status, body) => { res.status(status).setHeader("content-type", "application/json"); res.send(JSON.stringify(body)); };

/* ---------- Gemini (free tier) ---------- */
// The free tier is sometimes briefly busy (500/503): wait and retry, then try a lighter model.
async function gemini(body, model) {
  const lite = process.env.GEMINI_FALLBACK_MODEL || "gemini-flash-lite-latest";
  const tries = [[model, 15000], [model, 12000], [lite, 15000]];
  let r = null;
  for (let i = 0; i < tries.length; i++) {
    const [m, ms] = tries[i];
    const b = { ...body, generationConfig: { ...body.generationConfig, thinkingConfig: { thinkingLevel: "low" } } };
    const call = async (payload) => {
      const ctl = new AbortController(), t = setTimeout(() => ctl.abort(), ms);
      try {
        return await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(m)}:generateContent`, {
          method: "POST", signal: ctl.signal,
          headers: { "content-type": "application/json", "x-goog-api-key": process.env.GEMINI_API_KEY },
          body: JSON.stringify(payload),
        });
      } catch (e) { return null; } finally { clearTimeout(t); }
    };
    r = await call(b);
    if (r && r.status === 400) { const txt = await r.clone().text(); if (/thinking/i.test(txt)) r = await call(body); }
    if (r && r.status === 429 && m !== lite) { i = tries.length - 2; continue; } // own limit used up: go to the lighter model
    if (r && r.status !== 500 && r.status !== 503) return r;
    await new Promise((res) => setTimeout(res, 500));
  }
  return r || new Response("{}", { status: 504 });
}

async function askGemini(prompt, webSearch) {
  const model = process.env.GEMINI_MODEL || "gemini-flash-latest";
  const body = {
    systemInstruction: { parts: [{ text: SYSTEM }] },
    contents: [{ role: "user", parts: [{ text: prompt }] }],
    generationConfig: { temperature: 0.2, maxOutputTokens: 8192 },
  };
  // Google Search grounding for prices and weather; JSON mode for everything else
  if (webSearch) body.tools = [{ google_search: {} }];
  else body.generationConfig.responseMimeType = "application/json";

  const r = await gemini(body, model);
  if (r.status === 429) return { status: 429, body: { error: "rate_limited" } };
  if (r.status === 400 || r.status === 401 || r.status === 403) return { status: 503, body: { error: "bad_key" } };
  if (!r.ok) return { status: 502, body: { error: "api", status: r.status } };

  const data = await r.json();
  const cand = data.candidates?.[0];
  if (!cand) return { status: 422, body: { error: "refusal" } };
  const text = (cand.content?.parts || []).map((p) => p.text || "").join("");
  const sources = (cand.groundingMetadata?.groundingChunks || [])
    .map((c) => c.web).filter((w) => w?.uri?.startsWith("https://"))
    .slice(0, 6).map((w) => ({ url: w.uri, title: w.title || "" }));
  return { status: 200, body: { text, sources, ai: "gemini" } };
}

/* ---------- voice -> text (Gemini hears audio) ---------- */
async function transcribeGemini(audio) {
  const model = process.env.GEMINI_MODEL || "gemini-flash-latest";
  const body = {
    contents: [{ role: "user", parts: [
      { inline_data: { mime_type: audio.mime, data: audio.data } },
      { text: "A farmer in Kerala is speaking, in Malayalam (any dialect), Manglish or English. Write down exactly what they said, in the same language: Malayalam words in Malayalam script, English words as spoken, numbers as digits (രണ്ട് -> 2). They talk about farm work, so expect words like: ഏത്തപ്പഴം, ഏത്തക്കായ, നേന്ത്രൻ, വാഴക്കുല, കുല, കപ്പ, കൊള്ളി, മരച്ചീനി, നെല്ല്, തേങ്ങ, അടയ്ക്ക, കുരുമുളക്, റബ്ബർ, ഇഞ്ചി, മഞ്ഞൾ, ചേന, പയർ, വെണ്ടയ്ക്ക, പാവയ്ക്ക, യൂറിയ, പൊട്ടാഷ്, ഫാക്ടംഫോസ്, ചാണകം, കുമ്മായം, മരുന്ന്, കിലോ, ക്വിന്റൽ, ചാക്ക്, ലിറ്റർ, രൂപ, കിട്ടി, വിറ്റു, വാങ്ങി, മേടിച്ചു, പിഴുതു, കൊയ്തു, വെട്ടി, നട്ടു, തളിച്ചു, കൂലി, ഇന്നലെ, കണ്ടം, പറമ്പ്. Prefer these spellings when the sound is close. Reply with only the words said. If nothing is said, reply with nothing." },
    ] }],
    generationConfig: { temperature: 0, maxOutputTokens: 1024 },
  };
  const r = await gemini(body, model);
  if (r.status === 429) return { status: 429, body: { error: "rate_limited" } };
  if (!r.ok) return { status: 502, body: { error: "api", status: r.status } };
  const data = await r.json();
  const text = (data.candidates?.[0]?.content?.parts || []).map((p) => p.text || "").join("").trim();
  return { status: 200, body: { text } };
}

/* ---------- Claude (optional, paid API) ---------- */
async function askClaude(prompt, webSearch) {
  const client = new Anthropic();
  const params = {
    model: process.env.AI_MODEL || "claude-opus-5-5",
    max_tokens: 16000,
    system: SYSTEM,
    output_config: { effort: webSearch ? "medium" : "low" },
    betas: ["server-side-fallback-2026-07-01"],
    fallbacks: "default",
    messages: [{ role: "user", content: prompt }],
  };
  if (webSearch) params.tools = [{ type: "web_search_20260318", name: "web_search", max_uses: 5, user_location: { type: "approximate", country: "IN", region: "Kerala" } }];
  try {
    let response;
    for (let i = 0; i < 4; i++) { // web search can pause a long turn; continue it
      response = await client.beta.messages.create(params);
      if (response.stop_reason !== "pause_turn") break;
      params.messages = [...params.messages, { role: "assistant", content: response.content }];
    }
    if (response.stop_reason === "refusal") return { status: 422, body: { error: "refusal" } };
    const text = response.content.filter((b) => b.type === "text").map((b) => b.text).join("");
    const sources = [];
    for (const b of response.content) {
      if (b.type === "web_search_tool_result" && Array.isArray(b.content)) {
        for (const r of b.content) if (r.url && sources.length < 6) sources.push({ url: r.url, title: r.title || "" });
      }
    }
    return { status: 200, body: { text, sources, ai: "claude" } };
  } catch (error) {
    if (error instanceof Anthropic.RateLimitError) return { status: 429, body: { error: "rate_limited" } };
    if (error instanceof Anthropic.AuthenticationError) return { status: 503, body: { error: "bad_key" } };
    if (error instanceof Anthropic.APIError) return { status: 502, body: { error: "api", status: error.status } };
    throw error;
  }
}

export default async function handler(req, res) {
  if (req.method !== "POST") return json(res, 405, { error: "method" });

  const code = process.env.APP_ACCESS_CODE;
  if (code && req.headers["x-access-code"] !== code) return json(res, 401, { error: "access_code" });

  if (otherSite(req)) return json(res, 403, { error: "origin" });
  if (limited(clientIp(req))) return json(res, 429, { error: "rate_limited" });
  let body;
  try { body = typeof req.body === "string" ? JSON.parse(req.body || "{}") : (req.body || {}); } catch (e) { return json(res, 400, { error: "body" }); }
  if (!body || typeof body !== "object") return json(res, 400, { error: "body" });

  // a voice recording to write down
  if (body.audio) {
    const audio = { data: String(body.audio.data || ""), mime: String(body.audio.mime || "audio/webm") };
    if (!audio.data || audio.data.length > 3_500_000 || !/^audio\/[a-z0-9.+-]+$/.test(audio.mime)) return json(res, 400, { error: "audio" });
    if (!process.env.GEMINI_API_KEY) return json(res, 503, { error: "no_key" });
    try { const out = await transcribeGemini(audio); return json(res, out.status, out.body); }
    catch (e) { return json(res, 500, { error: "server" }); }
  }
  const prompt = String(body.prompt || "");
  const webSearch = body.webSearch === true;
  if (!prompt || prompt.length > MAX_PROMPT) return json(res, 400, { error: "prompt" });

  try {
    let out;
    if (process.env.GEMINI_API_KEY) {
      out = await askGemini(prompt, webSearch);
      if (webSearch && out.status === 429) { // free key: Google Search quota is tiny or none
        out = await askGemini(prompt + "\n\nNote: live web search is not available right now. Answer from general knowledge and the facts given. Do not invent current prices: use null for any price you do not know.", false);
        if (out.status === 200) out.body.searched = false;
      }
    }
    else if (process.env.ANTHROPIC_API_KEY) out = await askClaude(prompt, webSearch);
    else return json(res, 503, { error: "no_key" });
    return json(res, out.status, out.body);
  } catch (e) {
    return json(res, 500, { error: "server" });
  }
}
