# KrishiOne: final report

Live site: https://krishione.vercel.app
Code: https://github.com/nsyt2121-cloud/krishione
Date: 18 December 2026

KrishiOne is a personal farm book for Kerala farmers. The farmer says or types what they did, in Malayalam or English. The app turns it into records, then works out money, stock, harvest timing, weather advice and market comparisons from those records. It runs on free services only.

This report says what was changed, what was tested and how, and what is still not tested. "Tested" here means one of three things:

- **Automated:** a check in `tests/` that runs with `npm test`.
- **Live:** tried by hand on krishione.vercel.app in a browser.
- **Not tested:** said plainly in the last sections.

---

## 1. Bugs fixed

### The 11 bugs listed in the brief

| Bug in the brief | Cause | Fix | Tested |
|---|---|---|---|
| Today's paddy price showed no Kerala data | Kerala markets almost never report paddy to Agmarknet, because most paddy goes to Supplyco at the government price. Agmarknet also names the state "Keralam". | The search uses the right state name and the latest dated quotes. When nothing is reported, the app says why and lets the farmer type the price they were offered. | Live: paddy shows the explanation; banana loads real Agmarknet prices dated today |
| Harvest planning showed no plans for banana plantings | Plans needed a field name on the planting | Plantings without a field still get a plan | Automated and live |
| The land calculator accepted -5 acres | No check for negative numbers | Negative numbers and anything that is not a number are refused with a message | Automated and live ("Enter a number that is zero or more") |
| Fertiliser spending shown as a "loss" | The dashboard called the balance a loss | It shows "Balance so far" with the note "Money spent before harvest is not a loss" | Live |
| No way to edit saved records | No edit button | Every record has a Change button | Live: edited ₹2,700 to ₹2,800; the change was saved and the record count stayed the same |
| Pesticide could be saved without naming the chemical or crop | No check before saving | Saving is blocked until the product is named; the farmer can answer by voice | Live with the real AI: "which medicine did you spray?", then "neem oil" was saved |
| Malayalam notes fell back to offline reading while online | The free AI tier was busy and there was no retry | Retries, a lighter model when busy, timeouts per try | Automated; live notes were understood by the AI |
| English labels in Malayalam mode | Missing translations | All 544 app texts have Malayalam | Automated scan and live page scan |
| Plantings did not show the number of plants | The count was not shown | Rows show it ("300 banana planted") | Live |
| Dashboard stock said "1" with no unit | Count with no word | It says "1 item", or the actual stock ("10 quintal Paddy") | Live |
| Market and harvest cards showed empty dashes | No empty text | Each card says what to do ("Add a price", "Plant a crop") or the date | Live: no unexplained dashes on any page in either language |

### Found and fixed during Phase 6 and Phase 7 testing

- **Saving while signed in with no internet could hang** with no "Saved" message. Saving no longer waits for the upload.
- **The app said "Saved to your account" even when the upload failed.** It now says exactly where each record is.
- **Settings uploads that failed were silently dropped.** They are now shown and retried.
- **The AI sometimes wrote a plot name in Tamil script.** Names in another Indian script are now thrown away.
- **Chrome turned "1,5" into 15 in the calculators**, giving a wrong answer with no warning. Number boxes now refuse commas and letters.
- **Using fertiliser on a crop gave a false warning** ("banana seed purchase not recorded") and was taken from the wrong stock. It is now counted from the fertiliser stock.
- **Selling a crop with no harvest recorded said "no purchase recorded".** It now says "no harvest recorded".
- **A "did you mean" suggestion showed under answers the AI had already understood**, and rewrote words wrongly ("അടുത്ത" became "എടുത്തു"). It now shows only for offline readings.
- **A banana planted today showed "ready about 14 Oct" with no year.** It now says 2027.
- **With no internet, weeding ("kala parichu") was read as a harvest**, and a plan for tomorrow was read as a job already done. The phone now leaves these to the AI instead of guessing.
- **When only the AI was down, the badge said "no internet".** It now says the AI could not be reached.
- **In dark mode, the harvest-plan card had white text on light green** (about 2:1 contrast, hard to read outdoors). Fixed.
- **Grey help text was 4.48:1**, just under the 4.5 target. It is now darker.
- **The long "Safety status unknown…" label ran off the card** and squeezed the plot name to one word per line. It now wraps.
- **The main note box and the Ask AI box hid the focus outline.** Keyboard users now see a green ring.
- **Small layout fixes at 320px:** a button running off the screen and overlapping Malayalam menu labels.

## 2. Features improved

**Voice notes**
- Malayalam first, with any Kerala dialect.
- Shows what was heard, the English meaning and what will be saved, and asks before saving.
- The farmer can answer by voice: "yes", "no", or a correction.
- Asks which plot when it is not clear.

**Records**
- Search, filters by month, type and plot.
- CSV and print export. The CSV is protected against formula injection.
- Delete with Undo.
- Each record shows its upload state.

**Money**
- Money by month, Kerala season (Virippu, Mundakan, Puncha), year, crop and plot.
- Part-payments: "₹10,000 received, ₹14,000 still to come", with a one-tap "Received" button.

**Stock**
- Worked out from purchases, use, harvests and sales.
- Warns before a save that would take stock below zero, and knows the units.

**Weather (Open-Meteo)**
- Current conditions, the next 24 hours and 16 days, with the update time.
- Heavy-rain alerts named as IMD levels.
- Missing data is shown as unknown, never as "dry".

**Harvest**
- The timing is shown as an estimate.
- The farmer can confirm a crop is ready.
- Harvest is held while a spray's waiting period is unknown or not over.

**Market**
- Each price shows where it came from: Agmarknet with its date, typed by the farmer, or sample.
- Net comparison after truck cost, commission and other costs.

**Ask AI**
- Farm questions are answered only from numbers worked out from the farmer's own records.
- General advice is kept separate.

**Community**
- Search, crop and district filters, likes, replies and reports.
- A clear note on what is public and what stays private.

## 3. New features

- **My Farm plots:** crop, variety, area, plants and dates for each plot, with its progress, money, jobs and history.
- **Agri calculator** (8 tabs): fertiliser bags, spray mix (ml or g), plant count, seed, land units, harvest estimate, transport cost, and cost per plant and per kg filled from records.
  - Recommended values are tagged "KAU / common practice", separate from the "Calculation only" tag.
- **Ask AI** chat page.
- **Farmer community.**
- **Sign-in with Google**, with each farmer's data in their own place in the database.
- **Light and dark theme.**
- **Works offline:** the app opens from its saved copy; records are kept on the phone and uploaded later.

## 4. Database and backend changes

**Firestore**
- Each farmer's records are stored at `users/{uid}/entries/{id}`; settings and plots are stored with the farmer's profile.
- Community posts and reports are kept in their own collections.
- `firestore.rules` lets only the owner read or write their own data. Posts and replies can be read by signed-in farmers and deleted only by their author; the only change anyone can make to someone else's post is adding or removing their own like.

**`api/ask.js`** (AI calls)
- Uses Gemini's free tier, with Claude as an optional fallback.
- Limit of 60 calls per 10 minutes per address.
- Refuses other websites (403) and broken requests (400).

**`api/prices.js`**
- Calls Agmarknet through data.gov.in. The key is kept on Vercel, never in the browser.
- Returns the latest dated Kerala quotes.

**Upload queue on the phone**
- Sends waiting records in parallel and retries with backoff (up to 5 minutes).
- Marks a record as failed only when the database refuses it for good.

**Service worker**
- Loads from the network first, but uses the saved copy after 4 seconds on a weak signal.

## 5. UI and UX improvements

- Malayalam is used throughout. Small Malayalam text is at least 14px, because Malayalam letters are hard to read smaller.
- Every page was checked at 320, 360, 375, 390, 430, 768, 1024, 1440 and 1920px wide: no sideways scrolling and nothing past the edge, in English and Malayalam.
- Every button and field has a name for screen readers (checked on all 12 pages in both languages).
- The contrast check passes on 10 pages in light and dark mode. The only remaining low reading was a measuring error: the label sits on a see-through colour that the check could not measure, and a screenshot shows it reads clearly.
- Clear empty, loading and error states: "Searching", "No Kerala market reported this crop…", "The forecast is unavailable. Try again shortly", "waiting to upload", "could not upload" with Try again.

## 6. Automated test results

`npm test` runs **84 tests, 84 pass, 0 fail** (Node test runner with jsdom, about 60 seconds).

| File | Tests | Covers |
|---|---|---|
| app.test.js | 21 | Voice reading, money, stock, Malayalam texts |
| plots.test.js | 17 | Plots, linking records to plots, Malayalam and English place names |
| phase4.test.js | 13 | Records filters, CSV, part-payments, stock warnings |
| phase5.test.js | 17 | Weather, harvest, market sources, Ask AI facts |
| phase6.test.js | 13 | Offline save, upload failure and retry, calculators, number checks, other-script guard, fertiliser stock, missing-harvest note, cautious offline reading |
| api.test.js | 3 | Other website 403, broken request 400, 61st call 429 |

## 7. Live checks in this phase (krishione.vercel.app)

| Check | Result |
|---|---|
| Malayalam voice note: "planted 300 Nendran banana suckers in the south plot" (real AI) | Understood; saved as 300 banana, South plot |
| Pressed "Yes, save" twice quickly | One record only |
| Bought 2 bags of Factamfos for ₹2,700, then used 1 bag on the banana | Both saved; no false warning (after the fix) |
| Spray with no product named | Blocked until "neem oil" was given |
| Banana sale of ₹24,000 with ₹10,000 received | Money page: ₹10,000 in, ₹14,000 still to receive |
| Edit a record, delete a record, Undo | All worked |
| AI service returns an error, then no network | Offline reading used, with the correct badge |
| Market: paddy, banana, price service down | Explanation for paddy; real prices dated today for banana; clear message when the service is down |
| Weather service down | A message appears; the old forecast stays, labelled with its place and update time |
| Console errors across all pages | None |

## 8. Known limitations

- **Account deletion is not built.** A farmer cannot delete their account and cloud data from inside the app.
- **Settings and plots edited on two phones at the same moment:** the last save wins. Records are not affected, because each one is saved separately.
- **Phone-number sign-in is switched off.** Only Google sign-in is on. Phone sign-in sends real SMS, and Firebase may ask for a billing account to turn it on.
- **The AI limit of 60 calls per 10 minutes is best effort.** Each Vercel server copy counts on its own.
- **The AI service does not check who the user is.** It does not check a signed-in token, so anyone using the site can use the free AI quota up to the limit.
- **The phone's own reading is simple.** With no internet it understands common notes only, and leaves unclear ones for the AI.
- **Harvest dates are estimates** from usual crop durations. Spray waiting periods must come from the product label; the app does not guess them.
- **The market price for paddy is usually missing** in Agmarknet for Kerala (explained in the app).
- **The weather is a model forecast** from Open-Meteo, not an official IMD forecast.

## 9. External services KrishiOne depends on

| Service | Used for | Cost |
|---|---|---|
| Google Gemini API | Understanding voice notes, Ask AI, AI answers in the community | Free tier, with rate limits |
| Anthropic Claude | Optional fallback for the AI | Only if a key is set |
| Open-Meteo | Weather and place search | Free, no key |
| data.gov.in (Agmarknet) | Official market prices | Free; key stored on Vercel |
| Firebase Auth and Firestore | Sign-in and cloud storage | Free tier |
| Vercel | Hosting and the two API functions | Free Hobby plan |
| Browser speech recognition and microphone | Voice input | Built in; Gemini is used to transcribe where the browser cannot |

## 10. Features that need real-world testing

These were not tested, or only partly tested, and need a real farmer, a real phone or a signed-in account:

1. **Signed-in cloud sync** with a real Google account: uploading, the waiting, uploaded and failed states, retry, and logging in on a second phone. So far tested only with a fake database in the automated tests.
2. **Account isolation:** that farmer A cannot read farmer B's records. Checked only that a request with no sign-in is refused (403 on profiles, records, posts and reports). Proving it fully needs two signed-in test accounts.
3. **Real microphone** on Android phones, with Kerala dialects and background noise. Voice was tested by typing the same sentences.
4. **Printing** the records report.
5. **Community on the live site** while signed in: posting, replying, reporting.
6. **Weak 2G/3G signal in the field.** The 4-second fallback to the saved copy was not tested on a slow network; offline loading from the saved copy was.
7. **Browser compatibility:** tested in the built-in Chromium browser only. Brave, Firefox, Samsung Internet and Safari on iPhone were not tested.
8. **Screen readers** (TalkBack): only names and contrast were checked, not a real screen-reader session.
9. **Usefulness to farmers:** whether calculator values and harvest timing match what Kerala farmers and Krishi Bhavan officers expect.
