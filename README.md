# BolQuote AI — Speak the Quote

**Voice-first Pre-Sale Custom Quoting, Job-Costing & Margin Guard for Indian Service & B2B Contractors**  
*Demo company: Solar Tech, Avadi, Chennai (Proprietor: Ramesh · State Code: 33 · Demo VPA: `solartech@okicici`)*

---

## Architecture: Direct Audio → Gemini Multimodal + Zero-Key Fallback

1. **Real Mic Audio Capture (`MediaRecorder` + Web Audio Volume Bar):** Clicking **Start Mic** records `audio/webm` (or `audio/mp4` fallback) with a live Web Audio API volume meter. Clicking **Stop & Run** sends `{ audioBase64, mimeType }` to `POST /api/analyze`.
2. **Direct Gemini Multimodal JSON (`gemini-3.5-flash-lite`):** When `GEMINI_API_KEY` (or the session-only **API Key** button in the top bar) is present, `/api/analyze` calls Gemini `generateContent` with `inlineData` audio + strict `responseSchema` to auto-detect `en` / `ta` / `hi` / `mixed`, return the `transcript`, and map fuzzy speech strictly onto the **6 MVP SKUs**.
3. **Zero-Key Built-in Engine:** When no API key is present (or on timeout/error), the app falls back to browser `SpeechRecognition` + `src/lib/fallbackParser.ts` and displays **"Running Built-in Engine"**. Plain TypeScript (`src/lib/marginEngine.ts`) computes every price, GST split, and margin.
4. **Confirmation Gate & Terms:** `DRAFT` → **Generate Quote** → `PREVIEW` → explicit **Confirm & Send** → `QUOTED` (simulated WhatsApp frame + real `Open in WhatsApp` share) → `JOB` → **Create Invoice** (variations, **40% advance / 60% balance after commissioning**, **Customer Dues** in `localStorage`).
   - **Work Schedule:** `3 to 5 days after delivery of goods`
   - **Payment Terms:** `40% advance on confirmation; 60% balance after installation & commissioning`

---

## Quickstart (Zero-Key Docker Boot)

No database, no `.env` file, and no API key required:

```bash
docker compose up --build -d
# Open http://localhost:3000
```

*(Optional)* Copy `.env.example` or export `GEMINI_API_KEY` (and optionally `GEMINI_MODEL`, default `gemini-3.5-flash-lite`) or paste a key into the header's session-only **API Key** button to test live multilingual Gemini audio.

---

## Verified Engine Outputs (`scripts/verify.ts`)

All numbers below were computed directly by running `npx tsx scripts/verify.ts`:

| Scenario | Customer & GST Rule | Exact Computed Numbers |
|---|---|---|
| **1. English · 3kW Solar + Installation** (`check margin at 205000 all in`) | Surya · Avadi (TN `33`, `CGST + SGST`) | Catalog: Taxable `₹2,26,500.00` · CGST `₹10,830.00` + SGST `₹10,830.00` · Grand Total `₹2,48,160.00` · Cost `₹1,89,500.00` · Profit `₹37,000` · 40% Advance `₹99,264.00` · Counter `₹2,12,590 + GST` (`₹2,32,920` all-in). At `₹2,05,000` all-in: **RED** (`-₹2,393`, `-1.3%`) |
| **2. தமிழ் · CCTV & 50m Cable** (`2 CCTV + 50 Mtrs cable`) | Karthik · Ambattur (TN `33`, `CGST + SGST`) | Taxable `₹33,250.00` · CGST `₹2,992.50` + SGST `₹2,992.50` · Grand Total `₹39,235.00` · Cost `₹24,700.00` · Profit `₹8,550` (`34.6%`, **GREEN**) · 40% Advance `₹15,694.00` |
| **3. हिन्दी · B2B Inverter & Battery** (`95000 all in`) | Kaveri Factory · Peenya, Bengaluru (GSTIN `29...`, `IGST 18%`) | Catalog: Taxable `₹90,000.00` · IGST `₹16,200.00` · Grand Total `₹1,06,200.00` · Cost `₹74,000.00` · Profit `₹16,000` · 40% Advance `₹42,480.00`. At `₹95,000` all-in: Net taxable `₹80,508.47` · Profit `₹6,508` (`8.8%`, **RED**) |
| **4. 40% Advance → Variation → Balance Due** (Kaveri) | Kaveri Factory (`IGST 18%`) | Locked `₹1,00,000.00` − 40% Advance `₹40,000.00` + Variation `20m Cable` (`₹2,006.00`) = **Balance Due `₹62,006.00`** |

---

## Real vs. Simulated & Honest Limitations

| Capability | Real in This MVP | Simulated / Demo Only |
|---|---|---|
| **Audio & Parsing** | `MediaRecorder` + Web Audio meter + Gemini multimodal / `fallbackParser.ts` | No audio stored on disk; free-tier Gemini prompts may be used by Google to improve products (use demo data only) |
| **GST, HSN & Pricing** | Deterministic TypeScript (`marginEngine.ts`) | **Demo MVP catalog (database sync in Round 3) · Verify GST with CA**; ITC not modeled |
| **WhatsApp & UPI** | Real `Open in WhatsApp` (`navigator.share` or PDF + `wa.me`) | In-app **"Customer's phone (simulated)"** (`src/lib/channel.ts`); demo VPA `solartech@okicici` (**payment not auto-confirmed**) |
| **PDF & Customer Dues** | Client-side `jsPDF` (`QUOTATION` & `TAX INVOICE`) + `localStorage` | Demo GSTIN (`33DEMOS1234A1Z5`), fake phone (`+91 90000 12345`), fake email (`demo@solartech-avadi.example`) |
