# KrishiOne

An AI-powered, Malayalam-first farm book for small farmers in Kerala. The farmer speaks in their own dialect, checks what the app understood, and saves it. Records then drive stock, money, spray safety and a harvest-to-sale plan.

## Where AI is used
| Feature | AI | Code |
|---|---|---|
| Speech to text | Browser speech recognition in Malayalam (`ml-IN`) | `index.html` (`webSpeech`) |
| Understanding a note in any Kerala dialect or Manglish into structured records, corrections, clarifying questions and answers about the farm | Gemini (free tier) or Claude | `api/ask.js`, `understand()` in `index.html` |
| Reported market prices by crop and market | Official Agmarknet prices from data.gov.in. Each quote shows its reported date and variety. | `api/prices.js`, `#getPrices` handler |
| 16-day weather forecast and place search | Open-Meteo (free, no key, no AI limit) | `getForecast()`, `geoSearch()` |
| Planting advice ("is now a good time to plant kappa?") | Season calendar + forecast + market prices on the phone; AI with web search for more detail | `plantAdvice()`, `#plantGo` |
| Personal tips from the farmer's own records | Calculated from the ledger, market comparison and forecast | `#getTips` handler |
| Reading confirmations and plans aloud | Browser speech synthesis | `shim.js` |

The harvest-to-sale plan uses crop age, forecast data and the net market earnings for the selected unit and quantity. Kilograms and quintals convert by weight. Bunches, bags and counts stay separate. A blank truck cost is unknown, and a local sale with no transport cost can be entered as zero.

An unverified or incomplete spray record puts the affected harvest plan on hold. Use the record editor to enter the product, crop, field and pre-harvest interval from the applicable product label. KrishiOne calculates dates from those entries. It does not verify product labels or choose an interval.

Every AI-understood record is confirmed by the farmer before it is saved. The built-in dialect parser handles common notes offline, and unrecognized notes wait in a queue. On Vercel, records and trips are stored on the current device. Rain alerts refresh in the app while it is open. Shared-trip suggestions use trips and neighbours already entered in the planner.

## Files

- `index.html` – the whole app (UI, dialect parser, ledger, decision engine).
- `shim.js` – connects the page to the AI endpoint and browser speech features.
- `api/ask.js` – Vercel serverless function that calls the AI model (Gemini free tier by default, Claude optional). Keys stay on the server.
- `login.js`, `firestore.rules`, `firebase-config.json` – sign-in (phone OTP or Google) and the per-farmer database.
- `sw.js`, `manifest.webmanifest`, `icon.svg` – installable app that opens offline.

## Deploy on Vercel

1. Import this repository at vercel.com → **Add New… → Project**.
2. In **Settings → Environment Variables** add:
   - `GEMINI_API_KEY` – free key from aistudio.google.com/apikey (no card needed). This keeps the whole app free: Vercel Hobby, Gemini free tier, browser speech.
   - `DATA_GOV_KEY` – free key from data.gov.in (sign up, then My Account → API key) for official daily market prices (Agmarknet).
   - `APP_ACCESS_CODE` – any code; visitors are asked for it once, so strangers cannot use up your free AI limit (recommended).
   - Optional: `GEMINI_MODEL` (default `gemini-flash-latest`), or `ANTHROPIC_API_KEY` and `AI_MODEL` to use Claude (paid) instead when no Gemini key is set.
3. Deploy, then open the site in Chrome. On a phone, use **Add to Home screen**.

## Sign-in and database (Firebase)

`login.js` adds sign-in with a phone OTP or Google, and saves each farmer's records in Firestore. Without `firebase-config.json` the app runs on the device only, with no sign-in.

1. At console.firebase.google.com create a project, then **Add app → Web**. Copy the `firebaseConfig` values into `firebase-config.json` (`apiKey`, `authDomain`, `projectId`, `appId`). This config is public by design; the rules below protect the data.
2. **Authentication → Sign-in method**: turn on **Google** and **Phone**. Under **Settings → Authorized domains** add your Vercel domain.
3. **Firestore Database → Create database**, then paste `firestore.rules` into **Rules** and publish. Each farmer can read and write only `users/{their uid}`.
4. Phone OTP sends real SMS; Firebase may ask for a billing account on the project for it. Until Phone is switched on, keep `"phoneSignIn": false` in `firebase-config.json` so the sign-in screen shows Google only. Google sign-in and Firestore stay on the free plan.

## Run locally

```
npm install
npx vercel dev
```
