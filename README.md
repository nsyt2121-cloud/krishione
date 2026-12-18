# KrishiOne

An AI-powered, Malayalam-first farm book for small farmers in Kerala. The farmer speaks in their own dialect, checks what the app understood, and saves it. Records then drive stock, money, spray safety and a harvest-to-sale plan.

## Where AI is used

| Feature | AI | Code |
|---|---|---|
| Speech to text | Browser speech recognition in Malayalam (`ml-IN`) | `index.html` (`webSpeech`) |
| Understanding a note in any Kerala dialect or Manglish into structured records, corrections, clarifying questions and answers about the farm | Claude (Anthropic API) | `api/ask.js`, `understand()` in `index.html` |
| Today's market price for each crop and market | Claude with web search | `#getPrices` handler |
| 7-day weather forecast | Claude with web search | `#getWx` handler |
| Personal tips from the farmer's own records | Claude | `#getTips` handler |
| Reading confirmations and plans aloud | Browser speech synthesis | `shim.js` |

The harvest-to-sale decision engine itself (ripeness, spray waiting time, first dry day, best market after truck cost) is deterministic, so safety does not depend on an AI guess. Every AI-understood record is confirmed by the farmer before it is saved. Without internet, a built-in dialect word list still understands common notes, and other notes wait in a queue.

## Files

- `index.html` – the whole app (UI, dialect parser, ledger, decision engine).
- `shim.js` – connects the page to the AI endpoint and browser speech features.
- `api/ask.js` – Vercel serverless function that calls Claude. The API key stays on the server.
- `sw.js`, `manifest.webmanifest`, `icon.svg` – installable app that opens offline.

## Deploy on Vercel

1. Import this repository at vercel.com → **Add New… → Project**.
2. In **Settings → Environment Variables** add:
   - `ANTHROPIC_API_KEY` – your key from console.anthropic.com (required).
   - `APP_ACCESS_CODE` – any code; visitors are asked for it once, so strangers cannot spend your API credits (recommended).
   - `AI_MODEL` – optional; defaults to `claude-opus-5-5`.
3. Deploy, then open the site in Chrome. On a phone, use **Add to Home screen**.

## Run locally

```
npm install
npx vercel dev
```
