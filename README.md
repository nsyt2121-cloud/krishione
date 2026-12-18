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
| Ask AI: a farm chatbot that answers crop, pest, fertilizer and market questions in Malayalam or English, using the farmer's own records | Gemini (free tier) or Claude | `R.ask`, `chatPrompt()` |
| AI answer on a community question | Same chatbot, started from the post | `data-aians` handler |
| Reading confirmations and plans aloud | Browser speech synthesis | `shim.js` |

The harvest-to-sale plan uses crop age, forecast data and the net market earnings for the selected unit and quantity. Kilograms and quintals convert by weight. Bunches, bags and counts stay separate. A blank truck cost is unknown, and a local sale with no transport cost can be entered as zero.

**Agri calculator** (works offline, no AI): fertilizer bags from an N-P-K dose (phosphorus source first, then urea for the rest of the nitrogen, then potash), spray mix per tank, plant count from spacing, seed needed, and land units (cent, acre, hectare, are, m², ft²). Crop presets are general KAU Package of Practices values; a soil test or Krishi Bhavan advice comes first.

**Farmer community**: signed-in farmers post questions, tips and experiences, like and reply, report a post, and ask the AI to answer a question. Posts show the farmer's name and district only.

An unverified or incomplete spray record puts the affected harvest plan on hold. Use the record editor to enter the product, crop, field and pre-harvest interval from the applicable product label. KrishiOne calculates dates from those entries. It does not verify product labels or choose an interval.

Every AI-understood record is confirmed by the farmer before it is saved. The built-in dialect parser handles common notes offline, and unrecognized notes wait in a queue. Without sign-in, records are stored on the current device. Rain alerts refresh in the app while it is open.

## My Farm (plots)

Each plot has a name, location, area (acres, cents or hectares), crop, variety, number of plants, planting date and an optional expected harvest date. A record belongs to a plot when its field name is the plot's name or one of its earlier names, so renaming a plot never rewrites records. When the farmer does not name a plot, the app fills it in only when there is one clear answer (a single plot, or a single plot with that crop); otherwise the voice preview asks which plot. Plots are saved with the farmer's settings and sync with the account.

## Records and money

- Records: search (Malayalam, Manglish or English words), filter by kind, month and plot, download the filtered list as CSV (opens in Excel or Google Sheets, Malayalam kept), or print / save as PDF.
- Credit sales can record part-payments ("5000 രൂപയ്ക്ക് വിറ്റു, 2000 കിട്ടി"): the received part counts as money in, the rest as still to receive.
- Money can be viewed by month, season (Virippu / Mundakan / Puncha, grouped by calendar month), year, crop and plot.
- Using more fertiliser than the records show in stock gives a warning, not a block, since not every purchase may have been recorded.

## Weather, harvest, market, Ask AI, community

- Weather (Open-Meteo, free): current conditions, the next 24 hours, 16 days, humidity, wind and the time it was updated. A day with no rain data is shown as "No data", never as dry. A forecast older than 12 hours is never used to pick a harvest day. Heavy-rain alerts use IMD's names for daily rain amounts (heavy 64.5 mm, very heavy 115.6 mm, extremely heavy 204.5 mm); they come from forecast figures and are not official warnings. Plot places get their own buttons.
- Harvest: a forecast day reads as "looks dry (forecast)". Ready dates are approximate. The farmer can say a crop is ready and record the harvest from the plan. A spray with no recorded waiting period shows "Safety status unknown" and holds the harvest.
- Market: every price shows its source (Agmarknet with date, typed by you, or sample). Markets are compared on net earnings after truck cost, commission % and other costs. Agmarknet prices fetched over time are kept as "prices you have checked". No price ever comes from the AI.
- Dashboard: a weather card that says when the forecast is not loaded, weather warnings and plot jobs in Today, and a crop-progress card.
- Ask AI: questions about your own farm are answered only from facts the app works out from your records.
- Community: search, crop and district filters over the latest posts, and a note on what is public.

## Offline, uploads and security

- Saving never waits for the internet. Each record is shown as saved on this phone, waiting to upload, or failed to upload (kept on the phone, with Try again). A record is only removed from the phone's list once the account has it.
- The app opens from its saved copy when there is no internet, and after 4 seconds on a weak signal.
- The database refuses every request that is not from the signed-in farmer (checked: unsigned reads return 403). Farm records and settings are readable only by their owner (firestore.rules).
- The AI endpoint refuses requests from other websites, refuses broken requests, and slows down one address after 60 calls in 10 minutes. Keys stay in Vercel's environment.
- Known limit: settings (including plots) are saved as one document, so two phones editing at the same moment keep the last save.

## Tests

`npm test` runs the automated tests in `tests/`. They load the real `index.html` in jsdom and check records, money, stock, calculators, plots and the pages. Speech recognition, sign-in and the live AI are not covered by these tests.

## Files

- `index.html` – the whole app (UI, dialect parser, ledger, decision engine).
- `shim.js` – connects the page to the AI endpoint and browser speech features.
- `api/ask.js` – Vercel serverless function that calls the AI model (Gemini free tier by default, Claude optional). Keys stay on the server.
- `login.js`, `firestore.rules`, `firebase-config.json` – sign-in (phone OTP or Google), the per-farmer database and the farmer community.
- `sw.js`, `manifest.webmanifest`, `icon.svg` – installable app that opens offline.
- `tests/` – automated tests (`npm test`).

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
3. **Firestore Database → Create database**, then paste `firestore.rules` into **Rules** and publish. Each farmer can read and write only `users/{their uid}`. Community posts (`posts/`, with `comments/` under each) are readable by signed-in farmers; each farmer can delete only their own, a like changes only their own entry, and `reports/` can only be created (read them in the console).
4. Phone OTP sends real SMS; Firebase may ask for a billing account on the project for it. Until Phone is switched on, keep `"phoneSignIn": false` in `firebase-config.json` so the sign-in screen shows Google only. Google sign-in and Firestore stay on the free plan.

## Run locally

```
npm install
npx vercel dev
```
