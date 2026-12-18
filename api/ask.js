// KrishiOne AI endpoint: the page sends a task, Claude answers.
// The Anthropic API key lives only in Vercel's environment (ANTHROPIC_API_KEY).
import Anthropic from "@anthropic-ai/sdk";

const client = new Anthropic();
const MODEL = process.env.AI_MODEL || "claude-opus-5-5";
const MAX_PROMPT = 12000;

const SYSTEM = `You are the AI engine of KrishiOne, a farm record and decision app for small farmers in Kerala, India.
You only help with farming: understanding what a farmer said (in any Kerala dialect, Manglish or English), their farm records, crop and market prices, weather, and farming advice.
If a request is not about farming, reply with JSON {"kind":"unclear"} and nothing else.
Follow the output format the request asks for exactly. Never invent numbers.`;

const json = (res, status, body) => { res.status(status).setHeader("content-type", "application/json"); res.send(JSON.stringify(body)); };

export default async function handler(req, res) {
  if (req.method !== "POST") return json(res, 405, { error: "method" });

  const code = process.env.APP_ACCESS_CODE;
  if (code && req.headers["x-access-code"] !== code) return json(res, 401, { error: "access_code" });
  if (!process.env.ANTHROPIC_API_KEY) return json(res, 503, { error: "no_key" });

  const body = typeof req.body === "string" ? JSON.parse(req.body || "{}") : (req.body || {});
  const prompt = String(body.prompt || "");
  const webSearch = body.webSearch === true;
  if (!prompt || prompt.length > MAX_PROMPT) return json(res, 400, { error: "prompt" });

  const params = {
    model: MODEL,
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
    // web search can pause a long turn; continue it a few times
    for (let i = 0; i < 4; i++) {
      response = await client.beta.messages.create(params);
      if (response.stop_reason !== "pause_turn") break;
      params.messages = [...params.messages, { role: "assistant", content: response.content }];
    }
    if (response.stop_reason === "refusal") return json(res, 422, { error: "refusal" });

    const text = response.content.filter((b) => b.type === "text").map((b) => b.text).join("");
    const sources = [];
    for (const b of response.content) {
      if (b.type === "web_search_tool_result" && Array.isArray(b.content)) {
        for (const r of b.content) if (r.url && sources.length < 6) sources.push({ url: r.url, title: r.title || "" });
      }
    }
    return json(res, 200, { text, sources });
  } catch (error) {
    if (error instanceof Anthropic.RateLimitError) return json(res, 429, { error: "rate_limited" });
    if (error instanceof Anthropic.AuthenticationError) return json(res, 503, { error: "bad_key" });
    if (error instanceof Anthropic.APIError) return json(res, 502, { error: "api", status: error.status });
    return json(res, 500, { error: "server" });
  }
}
