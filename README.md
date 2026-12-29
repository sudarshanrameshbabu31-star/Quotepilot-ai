# BolQuote AI — Multilingual Voice-First Quotation & Margin Copilot

**Built for the Sarvam AI Year-End Hackathon**  
**Live Demo:** https://bolquoteai.vercel.app/ · **Repository:** https://github.com/sudarshanrameshbabu31-star/Quotepilot-ai  
**Demo Video:** _[Add final demonstration video link here]_

---

## 1. Project Overview & Real-World Problem

Indian service-based MSMEs — solar EPC installers, electrical contractors, CCTV integrators, and B2B DG/power suppliers — lose deals and erode margins during live phone/WhatsApp negotiations because:
- Quoting happens in **English, Tamil, Hindi, Tanglish, or Hinglish** on-site or in transit.
- Calculating **cost floors, discounts, CGST/SGST vs. IGST, and 70:30 solar turnkey splits** mentally leads to under-pricing or double-GST errors.
- Existing accounting tools (like Vyapar or myBillBook) are built for post-sale invoicing, not live pre-sale negotiation.

**BolQuote AI** solves this with a **Sarvam-powered voice-first quoting workflow** paired with a **100% deterministic TypeScript financial engine** (`marginEngine.ts`) and **WhatsApp + PDF sharing**.

---

## 2. Sarvam-Only AI Architecture

All AI capabilities run exclusively on **Sarvam AI** (no Gemini or other external LLMs):

1. **Speech-to-Text (`saaras:v4`)** via `POST /api/stt` → `https://api.sarvam.ai/speech-to-text` (`mode: "codemix"`, catalog/customer `keyterms`, 25 s recording cap, 12 s timeout).
2. **Intent & Entity Extraction (`sarvam-105b`)** via `POST /api/analyze` → `https://api.sarvam.ai/v2/chat/completions` with structured JSON `response_format` and strict server-side SKU whitelist validation (`sanitizeLlmResponse`). **Sarvam 105B never computes prices, GST, discounts, or margins.**
3. **Multilingual Female Voice Assistant (`bulbul:v4-flash`)** via `POST /api/tts` → `https://api.sarvam.ai/text-to-speech` using verified female speaker personas per language.
4. **Explicit Deterministic Fallback:** If `SARVAM_API_KEY` is missing or Sarvam APIs are unreachable, `fallbackParser.ts` + browser `speechSynthesis` keep the core quoting flow operational and clearly label the response as **Built-in Fallback**.

```mermaid
flowchart LR
  U[MSME Owner Voice / Text] -->|"audio/webm or audio/mp4 (<=25s)"| STT["/api/stt (Sarvam saaras:v4)"]
  STT -->|Editable Transcript| UI[Voice Console]
  UI -->|Edited Transcript + Compact Catalog| LLM["/api/analyze (Sarvam sarvam-105b /v2/chat/completions)"]
  LLM -->|Validated JSON Commands| ENG["marginEngine.ts (Deterministic TypeScript)"]
  LLM -.->|Offline / No Key| FB["fallbackParser.ts (Rule-Based)"]
  FB --> ENG
  ENG --> PDF[jsPDF Quotation / BOQ Estimate]
  ENG --> WA[Manual WhatsApp Share]
  LLM -->|Confirmation Text| TTS["/api/tts (Sarvam bulbul:v4-flash)"]
  TTS -->|Female Voice Audio| U
```

---

## 3. Supported Languages & Verified Voices

Default language is **Auto**, with explicit selection for **11 Indian languages** supported by Saaras v4 & Bulbul v4 Flash:
- English (`en-IN` · `simran_en_customer`)
- Tamil (`ta-IN` · `thenmozhi_ta_customer`)
- Hindi (`hi-IN` · `simran_hi_assistant`)
- Telugu (`te-IN` · `kavitha_te_conversation`)
- Kannada (`kn-IN` · `sahana_kn_customer`)
- Malayalam (`ml-IN` · `nimisha_ml_companion`)
- Bengali (`bn-IN` · `roopa_bn_conversational`)
- Marathi (`mr-IN` · `ishita_mr_conversational`)
- Gujarati (`gu-IN` · `pooja_gu_customer`)
- Punjabi (`pa-IN` · `harpreet_pa_narration`)
- Odia (`od-IN` · `ipsita_or_customer`)

---

## 4. Key Implemented Features

- **Two-Mode Quoting (`B2C_FAST` | `B2B_PROJECT`):**
  - **B2C (Solar Tech, Avadi):** GST-inclusive default, 1-page commercial quotation PDF, dynamic 40% advance / balance UPI QR (`paymentState.ts`).
  - **B2B (Shakti Power Systems, Chennai):** 3-page watermarked BOQ Estimate (`ESTIMATE - NOT A TAX INVOICE`), variable margin floor (`15% / 20% / 25%`), flat 20% margin override toggle, `Q-ABC-101` cloning with inline rate-check diff banner, zero UPI links/QRs.
- **Margin Shield & Safe Counter:** Live `GREEN / AMBER / RED` margin whisper bar with `Apply Safe Counter (Max Z%)` ceiling snap.
- **PDF & Transparent Solar GST:** Client-side `jsPDF` export. Eligible renewable turnkey kits display the **70% goods @ 5% + 30% service @ 18% (8.9% effective)** breakdown transparently with CA verification notices.
- **Mobile-First iPhone-Inspired UI:** Compact mobile header, 5-tab floating glass bottom navigation (`Speak`, `Quote`, `Deal`, `PDF`, `Dues`), sliding Settings bottom sheet, light/dark themes, and `72px` primary mic button.
- **Offline Mic:** Feature-detects on-device browser speech recognition; when unsupported offline, clearly informs the user and preserves drafts locally with optional temporary audio retry upon reconnection.

---

## 5. Example Voice Commands

- **English:** `"Quote for Surya Avadi: 1 3kW solar rooftop system and installation commissioning, check margin at 205000 all in"`
- **Tamil:** `"கார்த்திக் அம்பத்தூர்: 2 சிசிடிவி கேமரா சுவிட்ச்போர்டு செட்டப் மற்றும் 50 மீட்டர் கேபிள் கொட்டேஷன் போடுங்க"`
- **Hindi:** `"कावेरी फैक्ट्री के लिए 1 बी2बी इन्वर्टर और बैटरी पैक का कोटेशन बनाओ, कस्टमर 95000 ऑल इन मांग रहा है"`
- **B2B Clone & Discount:** `"Clone ABC Textiles 250 kVA quote with 4% discount"`

---

## 6. Local Installation & Environment Variables

```bash
git clone https://github.com/sudarshanrameshbabu31-star/Quotepilot-ai.git
cd Quotepilot-ai
npm.cmd install
cp .env.example .env.local
# Add SARVAM_API_KEY in .env.local
npm.cmd run dev
```

### Environment Variables (Local `.env.local` & Vercel)

| Variable | Required | Default | Description |
|---|---|---|---|
| `SARVAM_API_KEY` | Yes (for live AI) | — | Server-side Sarvam API subscription key (never `NEXT_PUBLIC_`) |
| `SARVAM_STT_MODEL` | No | `saaras:v4` | Sarvam Speech-to-Text model |
| `SARVAM_LLM_MODEL` | No | `sarvam-105b` | Sarvam Chat Completions v2 model |
| `SARVAM_TTS_MODEL` | No | `bulbul:v4-flash` | Sarvam Text-to-Speech model |
| `NEXT_PUBLIC_BUSINESS_WHATSAPP` | No | `8667359809` | Displayed owner business WhatsApp number |
| `NEXT_PUBLIC_DEMO_MODE` | No | `false` | Enables demo advance/balance simulation buttons |

### Trying the Live Demo (For Judges)
Open https://bolquoteai.vercel.app/. When `SARVAM_API_KEY` is configured on the server, **no key entry is required** — tap the microphone in **Speak** (or type a command) to run live Saaras v4 → Sarvam 105B → Bulbul v4 Flash.

---

## 7. Honest Limitations & Future Roadmap

- **WhatsApp Sharing:** Uses manual browser sharing (`navigator.share` with PDF or `https://wa.me/...`) from the user's signed-in WhatsApp account; it does **not** auto-send from `8667359809` without WhatsApp Business Cloud API credentials.
- **Offline Mic:** Cloud Sarvam 105B and Bulbul v4 Flash require internet; offline speech-to-text works only on browsers supporting local on-device speech packs.
- **Storage & Accounting:** Quotes, custom customers, and dues live in browser `localStorage` in this hackathon build. Vyapar / myBillBook export and cloud database sync are **future roadmap** items, not yet implemented.
- **Privacy & Security:** API keys are kept server-side (`SARVAM_API_KEY`) or optionally in `sessionStorage` only. Raw audio is never stored permanently.
