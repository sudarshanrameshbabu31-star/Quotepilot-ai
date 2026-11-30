# QuotePilot AI

**Voice-first khata and live negotiation copilot for Indian MSMEs**  
*Track: Livelihoods and small business · Demo shop: Sri Balaji Print & Packaging, Chennai*

---

## What & Why

India has **Udyam-registered enterprises (8.7 crore as of June 2026, PIB)**, where millions of print shops, packaging suppliers, and traders negotiate custom orders over phone calls and WhatsApp while tracking *udhaar* (customer credit) informally. During live calls, owners must simultaneously recall past customer rates, check raw-material floor margins, compute CGST/SGST vs. IGST, and send quotes fast.

**QuotePilot AI** turns a live call or typed conversation into:
1. **Structured item & offer extraction** (`POST /api/analyze`) in English, Tamil/Tanglish, or Hindi/Hinglish — using Google Gemini (`gemini-3.5-flash-lite`) when configured, or an instant zero-key fallback parser (`src/lib/fallbackParser.ts`).
2. **Deterministic margin protection** (`src/lib/marginEngine.ts`) showing a `GREEN` / `YELLOW` / `RED` traffic light, pre-GST net profit, and a ₹10-rounded counter-offer script.
3. **Customer memory & Khata ledger** (`localStorage`) displaying past quoted rates, pending *udhaar*, and voice payment updates (`"Karthik paid 2000"`).
4. **One-click quotation close** — an English-only commercial PDF (`"QUOTATION (not a tax invoice)"`), a 30% advance demo UPI QR code, and a pre-filled `wa.me` link.

---

## 3-Command Quickstart

No database, no `.env` file, and no API key required:

```bash
git clone <repo-url> && cd Quotepilot-ai
docker compose up --build
# Open http://localhost:3000 (or test POST http://localhost:3000/api/analyze)
```

*(Optional)* To test with Gemini, export `GEMINI_API_KEY=your_key` before running `docker compose up --build`. Without a key (or if Gemini errors or takes >8s), `/api/analyze` returns HTTP `200` via the built-in fallback engine and shows **"Built-in smart engine (no API key)"**.

---

## Architecture

```mermaid
flowchart LR
    Voice["Browser Mic / Preset / Text"] --> API["POST /api/analyze"]
    API -->|"Key present & <= 8s"| Gemini["Gemini 3.5 Flash-Lite"]
    API -->|"No key, error, or > 8s"| Fallback["fallbackParser.ts"]
    Gemini --> JSON["ParsedIntent JSON"]
    Fallback --> JSON
    JSON --> Math["marginEngine.ts (Pre-GST Math & GST)"]
    JSON --> Khata["ledger.ts (localStorage Khata)"]
    Math --> UI["Margin Coach & Quote Table"]
    UI --> PDF["jsPDF Quotation"]
    UI --> QR["30% Advance UPI QR (Demo)"]
    UI --> WA["wa.me Share Link"]
```

---

## Demo Script (Verified Engine Outputs)

All figures below were produced by running `src/lib/fallbackParser.ts` and `src/lib/marginEngine.ts` directly against `src/data/catalog.ts` and `src/data/customers.ts`:

### 1. Karthik — Tanglish Sweet Box Negotiation (Preset 1)
- **Line 1 (Client):** `"Anna, Karthik Sweets here. 10 packs sweet box venum, 4000 all-in kku pannungo."`
  - Extracted: `customerName="Karthik"`, `BOX-SWE x 10`, `clientOfferTotal=4000`, `offerIncludesGst=true`, `language="mixed"`
  - Engine (`Tamil Nadu` intra-state, 12% GST): `netPreGst = ₹3,571.43`, `cost = ₹4,200`, `profit = -₹628.57`, `margin = -17.6%` $\rightarrow$ **RED**
  - Counter-offer: **₹4,960 + GST (`₹5,555.20` all-in)**
- **Line 3 (Client):** `"Okay anna, 6200 total works for me. Send quote to Karthik."`
  - Extracted: `intent="send_quote"`, `clientOfferTotal=6200`, `offerIncludesGst=true`
  - Engine: `netPreGst = ₹5,535.71`, `CGST = ₹332.15`, `SGST = ₹332.14`, `grandTotal = ₹6,200.00`, `profit = ₹1,335.71`, `margin = 24.1%` $\rightarrow$ **GREEN**, `30% advance = ₹1,860`

### 2. Ananya — Inter-State Bengaluru Buyer + `+GST` Offer (Preset 2)
- **Lines (Client):** `"Bhaiya, Ananya from Bangalore. 15 packs stand up pouch and 6 rolls waterproof sticker chahiye."` + `"Can you close this for 12000 plus GST?"`
  - Extracted: `customerName="Ananya"`, `POU-STD x 15`, `STK-DIE x 6`, `clientOfferTotal=12000`, `offerIncludesGst=false`
  - Engine (`Karnataka` inter-state, 18% GST): `netPreGst = ₹12,000.00`, `cost = ₹9,480`, `profit = ₹2,520.00`, `margin = 21.0%` (min `18.5%`) $\rightarrow$ **YELLOW**
  - GST & Total: `IGST = ₹2,160.00`, `CGST = ₹0`, `SGST = ₹0`, `grandTotal = ₹14,160.00`, `30% advance = ₹4,248`

### 3. Voice Khata Payment & Murugan Cartons (Preset 3)
- **Line 1 (Owner):** `"Karthik paid 2000"` $\rightarrow$ `intent="record_payment"`, `paymentAmount=2000` (updates Karthik's opening udhaar from `₹4,500` to `₹2,500` in `localStorage`)
- **Line 2 (Client):** `"Murugan here, need 200 corrugated boxes for 7500 total."`
  - Engine (`BOX-COR3 x 200`, `Tamil Nadu`, 18% GST): `netPreGst = ₹6,355.93`, `cost = ₹5,600`, `profit = ₹755.93`, `margin = 11.9%` (min `15.0%`) $\rightarrow$ **RED**
  - Counter-offer: **₹6,440 + GST (`₹7,599.20` all-in)**, `30% advance = ₹2,250`

---

## Simulated vs. Real

| Capability | Current Demo Implementation | Real Production Behaviour |
|---|---|---|
| **Phone / WhatsApp Audio** | Simulated 3-preset playback + Web Speech API (`Chrome/Edge` + internet) | Live PSTN / VoIP / WhatsApp Business Calling audio stream |
| **Speaker Detection** | Manual `Client` / `Owner` toggle | Dual-channel call stream or speaker diarization |
| **WhatsApp Dispatch** | Opens `https://wa.me/...` pre-filled draft in browser | Automated delivery via WhatsApp Cloud API templates |
| **Shop, GSTIN, HSN & GST%** | Demo shop (`33AABCS1429B1Z9`) & demo catalog rates (not tax/legal advice) | Verified merchant GSTIN & accountant-approved HSN/SAC tax rules |
| **UPI QR Code** | Demo VPA (`sribalajiprint.demo@okicici`), no settlement webhook | Verified merchant UPI handle with payment reconciliation |
| **Persistence** | Browser `localStorage` + TypeScript seed files | Multi-device database with auth, backup, and audit log |

---

## Roadmap

1. **WhatsApp Business Calling API Integration:** Route inbound customer voice calls directly into the copilot. Per Meta's WhatsApp Business Calling API model, user-initiated calls are free, but calls must go to a business number registered on the API.
2. **Automated Quote & Payment Status Messaging:** Send PDFs and payment reminders via WhatsApp Business templates, accounting for WhatsApp message pricing and Meta template/business approval as key operational cost and onboarding risks.
3. **Merchant Database & Multi-Staff Sync:** Replace `localStorage` with an encrypted backend ledger and GST-verified HSN master.
4. **Regional Speech-to-Text Optimization:** Add low-latency streaming ASR tuned for Tamil-English and Hindi-English shop-floor vocabulary.
