# QuotePilot AI — Technical Specification (`SPEC.md`)

**Track:** Livelihoods and small business  
**Demo Shop:** Sri Balaji Print & Packaging, Chennai (Tamil Nadu, India)  
**Default Model:** `gemini-3.5-flash-lite` (verified against Google's Gemini API model catalog at `ai.google.dev/gemini-api/docs/models`, optional; runs out of the box without any API key)

---

## 1. Overview & Goals

QuotePilot AI is a voice-first **khata** (credit ledger) and **live negotiation copilot** built for Indian MSME owners who quote custom orders over phone calls and WhatsApp. During a conversation, the owner speaks or types lines in English, Tamil/Tanglish, or Hindi/Hinglish. QuotePilot AI:

1. Extracts catalog SKUs, quantities, customer names, and client price offers.
2. Evaluates pre-GST net revenue against per-SKU cost floors in deterministic TypeScript (`src/lib/marginEngine.ts`), never delegating arithmetic to an LLM.
3. Surfaces the customer's past rates and live pending **udhaar** (credit) balance.
4. Generates an English-only commercial quotation PDF (`"QUOTATION (not a tax invoice)"`), a 30% advance demo UPI QR code, and a pre-filled `wa.me` message link.
5. Records payments and credit entries into browser `localStorage` via voice commands such as `"Karthik paid 2000"`.

---

## 2. Hard Constraints & Runtime Architecture

- **Zero-config startup:** `docker compose up --build` serves the application at `http://localhost:3000` with no login wall, no `.env` file required, and no API keys required.
- **No database:** Product catalog (`src/data/catalog.ts`, 15 print & packaging items) and customer profiles (`src/data/customers.ts`, 6 demo profiles) are static TypeScript seeds. Transcripts, generated quote summaries, and Khata ledger transactions persist solely in browser `localStorage`.
- **Optional Gemini API with 8s Fallback:**
  - `GEMINI_API_KEY` and `GEMINI_MODEL` are optional environment variables.
  - When `GEMINI_API_KEY` is set, `/api/analyze` calls `gemini-3.5-flash-lite` (or `GEMINI_MODEL` if provided) using `generationConfig: { responseMimeType: "application/json" }` without custom `temperature`, `topK`, `topP`, `frequencyPenalty`, or `presencePenalty` (which `gemini-3.5-flash-lite` ignores or rejects).
  - If `GEMINI_API_KEY` is missing, the Gemini request returns non-2xx, returns invalid JSON/schema, or exceeds **8,000 ms**, `/api/analyze` catches the condition and returns **HTTP 200** using `src/lib/fallbackParser.ts`, setting `engine: "fallback"`.
  - The UI displays the badge **"Built-in smart engine (no API key)"** whenever the fallback engine is active.
- **Next.js standalone container:** `next.config.js` sets `output: 'standalone'`. `Dockerfile` uses a 3-stage `node:20-alpine` build (`deps` -> `builder` -> `runner`) exposing port `3000`.

---

## 3. AI vs. Math Separation Contract

All natural-language extraction returns **only** the structured `ParsedIntent` JSON object. All prices, GST splits, margins, floor checks, counter-offers, and 30% advance figures are computed deterministically by `src/lib/marginEngine.ts`.

### 3.1 `ParsedIntent` Schema

```ts
export type Intent = 'quote_update' | 'send_quote' | 'record_payment' | 'smalltalk';

export interface ParsedIntent {
  intent: Intent;
  customerName?: string;
  items: { sku: string; qty: number; unit?: string }[];
  clientOfferTotal?: number;
  offerIncludesGst: boolean | null;
  paymentAmount?: number;
  confidence: number;
  language: 'en' | 'ta' | 'hi' | 'mixed';
}
```

### 3.2 API Endpoint: `POST /api/analyze`

- Route file: `src/app/api/analyze/route.ts` with `export const dynamic = 'force-dynamic'`.
- **Request body:**
  ```json
  {
    "transcript": "string",
    "speaker": "client | owner",
    "context": {
      "customerName": "string (optional)",
      "currentItems": [{ "sku": "BOX-SWE", "qty": 10 }]
    }
  }
  ```
- **Response body (`HTTP 200`):**
  ```json
  {
    "parsed": { "...": "ParsedIntent" },
    "engine": "gemini | fallback",
    "reason": "optional string when engine === 'fallback'"
  }
  ```

---

## 4. Math Rules & Worked Example

All calculations in `src/lib/marginEngine.ts` operate on the **pre-GST taxable value**.

### 4.1 Formulas

1. **Line & Total Cost:**
   - $\text{totalCost} = \sum (\text{cost}_i \times \text{qty}_i)$
2. **Floor Price (cost-plus floor):**
   - $\text{floor} = \sum \big(\text{cost}_i \times (1 + \text{minMarginPct}_i) \times \text{qty}_i\big)$
   - Effective minimum margin parameter: $\text{minMarginPct} = (\text{floor} - \text{totalCost}) / \text{totalCost}$
3. **Client Offer GST Interpretation:**
   - `"plus GST"` / `"excluding GST"` $\rightarrow$ `offerIncludesGst = false`: $\text{net} = \text{clientOfferTotal}$.
   - `"total"` / `"all-in"` / `"inclusive"` $\rightarrow$ `offerIncludesGst = true`: $\text{net} = \text{clientOfferTotal} / \text{effectiveTaxFactor}$.
   - Unclear (`offerIncludesGst = null`) $\rightarrow$ assumed GST-inclusive (`offerAssumedInclusive = true`), showing an interactive **"assumed"** chip in the UI that the owner can flip to `+GST`.
   - For multi-item quotes, $\text{effectiveTaxFactor} = \sum w_i (1 + \text{gstPct}_i / 100)$, where $w_i$ is each line's share of list-price pre-GST total.
4. **Gross Margin %:**
   - $\text{profit} = \text{net} - \text{totalCost}$
   - $\text{margin}\% = (\text{net} - \text{totalCost}) / \text{net}$
   *(Note: Because `floor` uses cost-plus markup `cost * (1 + minMarginPct)` while `margin%` uses gross margin on revenue `(net - cost) / net`, a quote priced exactly at `floor` yields a gross margin of `minMarginPct / (1 + minMarginPct)`, slightly below `minMarginPct`.)*
5. **Traffic Light Thresholds:**
   - **GREEN:** $\text{margin}\% \ge \text{minMarginPct} + 0.05$
   - **YELLOW:** $\text{minMarginPct} \le \text{margin}\% < \text{minMarginPct} + 0.05$
   - **RED:** $\text{margin}\% < \text{minMarginPct}$
6. **Counter-Offer (₹10 Ceiling):**
   - $\text{counterOfferPreGst} = \lceil \text{floor} / 10 \rceil \times 10$
   - $\text{counterOfferWithGst} = \text{round2}(\text{counterOfferPreGst} \times \text{effectiveTaxFactor})$
7. **GST Split (Place of Supply vs. Chennai, Tamil Nadu):**
   - Tamil Nadu customer (`isIntraState = true`): $\text{CGST} = \text{totalGst} / 2$, $\text{SGST} = \text{totalGst} - \text{CGST}$, $\text{IGST} = 0$.
   - Out-of-state customer (`isIntraState = false`): $\text{CGST} = 0$, $\text{SGST} = 0$, $\text{IGST} = \text{totalGst}$.
   - Catalog HSN codes and GST rates are demo values only and must not be treated as legal or tax advice.
8. **30% Advance:**
   - $\text{advance30} = \text{round}(\text{grandTotal} \times 0.30)$

### 4.2 Worked Example (Verified Against `marginEngine.ts`)

Suppose **Karthik** (`Karthik Sweets & Bakery`, `Tamil Nadu`) requests **10 packs** of `BOX-SWE` (*Sweet Box 1kg Food-Grade (50/pack)*, `cost = ₹420`, `minMarginPct = 0.18`, `sellPrice = ₹580`, `gstPct = 12%`, `hsn = 4819`):

- **Cost & Floor:**
  - `totalCost` = $420 \times 10 = ₹4,200$
  - `floor` = $420 \times (1 + 0.18) \times 10 = ₹4,956$
  - `counterOfferPreGst` = $\lceil 4956 / 10 \rceil \times 10 = ₹4,960$ (+ GST)
  - `counterOfferWithGst` = $4960 \times 1.12 = ₹5,555.20$

- **Case A — Client offers `"4000 all-in"` (`offerIncludesGst = true`):**
  - `netPreGst` = $4000 / 1.12 = ₹3,571.43$
  - `CGST` = `₹214.29`, `SGST` = `₹214.28`, `grandTotal` = `₹4,000.00`
  - `profit` = $3571.43 - 4200 = -₹628.57$
  - `margin%` = $-628.57 / 3571.43 = -17.6\%$ (< `18.0%`) $\rightarrow$ **RED**
  - Coach recommends countering at **₹4,960 + GST (₹5,555.20 all-in)**.
  - `advance30` = $\text{round}(4000 \times 0.30) = ₹1,200$.

- **Case B — Client revises to `"6200 total"` (`offerIncludesGst = true`):**
  - `netPreGst` = $6200 / 1.12 = ₹5,535.71$
  - `CGST` = `₹332.15`, `SGST` = `₹332.14`, `grandTotal` = `₹6,200.00`
  - `profit` = $5535.71 - 4200 = ₹1,335.71$
  - `margin%` = $1335.71 / 5535.71 = 24.13\%$ ($\ge 18.0\% + 5\% = 23.0\%$) $\rightarrow$ **GREEN**
  - `advance30` = $\text{round}(6200 \times 0.30) = ₹1,860$.

- **Case C — Unclear offer `"10 packs sweet box for 5500"` (`offerIncludesGst = null`):**
  - Initial assumed inclusive: `netPreGst` = `₹4,910.71`, `profit` = `₹710.71`, `margin%` = `14.5%` (**RED**), `grandTotal` = `₹5,500`, `advance30` = `₹1,650`, **"assumed"** chip visible.
  - Owner clicks the **"assumed"** chip to flip to `+GST`: `netPreGst` = `₹5,500`, `profit` = `₹1,300`, `margin%` = `23.6%` (**GREEN**), `CGST` = `₹330`, `SGST` = `₹330`, `grandTotal` = `₹6,160`, `advance30` = `₹1,848`.

---

## 5. Seed Catalog & Customers

- **Catalog (`src/data/catalog.ts`):** 15 print & packaging SKUs (`VC-350M`, `VC-GOLD`, `FLY-A5`, `BRO-A4`, `BOX-COR3`, `BOX-SW5`, `BOX-SWE`, `STK-DIE`, `LBL-BAR`, `BAG-KRF`, `POU-STD`, `BILL-A5`, `LTR-A4`, `FLX-BAN`, `TAP-BOPP`) with English/Tanglish/Hinglish aliases, units, unit costs, minimum margin %, list sell prices, demo HSN codes, and demo GST %.
- **Customers (`src/data/customers.ts`):** 6 profiles (`Karthik`, `Ananya`, `Murugan`, `Priya`, `Ramesh`, `Walk-in Customer`), spanning Tamil Nadu (intra-state) and Karnataka (inter-state), with opening udhaar balances, credit limits, and historical quoted rates.

---

## 6. UI, Privacy & Demo Disclosures

- **Left Panel (`CallTranscriptPanel.tsx`):**
  - Clearly labelled: **"Simulated call. Not connected to WhatsApp."**
  - Language selector (`en-IN`, `ta-IN`, `hi-IN`), Web Speech API microphone button (with note: *"Voice needs Chrome or Edge and an internet connection."*), manual **Client / Owner** speaker toggle (no automatic speaker diarization), editable transcript input, and 3 line-by-line simulated call presets.
- **Right Panel (`MarginCoachBanner.tsx`, `QuoteWorkspace.tsx`, `KhataLedger.tsx`):**
  - Margin traffic light banner with net profit, counter-offer script (pre-GST & incl. GST), `assumed` GST chip toggle, and optional `speechSynthesis` playback with text fallback.
  - Customer memory card (past rates, live pending udhaar), editable quote table, CGST+SGST / IGST breakdown, locally generated 30% advance UPI QR (demo VPA `sribalajiprint.demo@okicici`), English-only PDF download (`"QUOTATION (not a tax invoice)"`), `wa.me` share link, and a **Khata Ledger** tab.
- **Privacy & Consent:**
  - No audio is recorded or stored anywhere.
  - Transcripts, ledger entries, and quote records reside only in browser `localStorage`.
  - Header displays a **"Clear data"** button and a reminder to tell the customer an assistant is in use.
