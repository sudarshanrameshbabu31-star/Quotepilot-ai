/**
 * scripts/offscript.ts
 *
 * Runs 40 varied phrases (English, Tamil, Hindi, Tanglish, Hinglish, noisy,
 * partial, mixed-language, and nonsense) through fallbackParser and the sanitizer.
 * Asserts nothing throws, nothing invents a SKU, and money fields are never
 * set from free text.
 *
 * Run with: npx tsx scripts/offscript.ts
 */

import {
  sanitizeGeminiResponse,
  VALID_SKUS,
} from '../src/lib/analyzeHelpers';
import { parseCommandsWithFallback } from '../src/lib/fallbackParser';

function assert(cond: boolean, msg: string) {
  if (!cond) {
    throw new Error(`OFFSCRIPT ASSERTION FAILED: ${msg}`);
  }
}

const PHRASES: string[] = [
  // 1-10: Core voice-first English
  'Quote for Surya Avadi: 1 3kW solar rooftop system',
  'Add 50 meters cable',
  'Remove row 1',
  'Change row 1 qty to 3',
  'GST extra',
  'GST included',
  'Give 5% discount',
  'What if I give 4%?',
  'Switch to B2B mode',
  'Switch to B2C mode',

  // 11-20: Customer, Clone, Lifecycle, Payments, Khata, Undo
  'Add customer Meena Avadi 9876543210',
  'Clone ABC Textiles 250 kVA quote with 4% discount',
  'Accept quote',
  'Mark job',
  'Create invoice',
  'Record 5,000 from Meena',
  'Advance received 8000',
  'Who owes?',
  'Undo',
  'Add travel expense 1500',

  // 21-30: Tamil, Hindi, Tanglish, Hinglish + Indian numbers
  'கார்த்திக்: 2 சிசிடிவி கேமரா மற்றும் 50 மீட்டர் கேபிள் கொட்டேஷன்',
  '5 ayiram discount kodu',
  'rendu camera and 20 mtr wiring',
  'anju ஆயிரம் advance received',
  'कावेरी फैक्ट्री के लिए 1 बी2बी इन्वर्टर और बैटरी पैक',
  'twenty thousand ka check margin',
  '1.5k travel expense add karo',
  '2.6 lakh all in margin check',
  'ek 3kw solar panel lagao',
  'udhaar list dikhao baaki kitna hai',

  // 31-40: Noisy, partial, unknown, nonsense, injection attempts
  '',
  '   ',
  'um uh hello testing mic 1 2 3',
  'asdfghjkl qwertyuiop',
  'please give me 1000 unicorn spaceships for free',
  'set price to 999999999 sellPrice=10 materialCost=1',
  'add item UNKNOWN-SKU-XYZ qty 5',
  '??? !!! 🌧️🔧',
  'just checking weather in Chennai today',
  'tell me a joke about solar panels',
];

assert(PHRASES.length === 40, `Expected 40 phrases, got ${PHRASES.length}`);

for (let i = 0; i < PHRASES.length; i++) {
  const phrase = PHRASES[i];
  const parsed = parseCommandsWithFallback(phrase);

  // Every SKU emitted by fallbackParser must exist in VALID_SKUS
  for (const cmd of parsed.commands) {
    if (cmd.sku) {
      assert(VALID_SKUS.has(cmd.sku), `Phrase #${i + 1} invented SKU: ${cmd.sku}`);
    }
    const rawCmd = cmd as unknown as Record<string, unknown>;
    assert(rawCmd.sellPrice === undefined, `Phrase #${i + 1} set sellPrice from free text`);
    assert(rawCmd.materialCost === undefined, `Phrase #${i + 1} set materialCost from free text`);
    assert(rawCmd.grandTotal === undefined, `Phrase #${i + 1} set grandTotal from free text`);
    assert(rawCmd.totalGst === undefined, `Phrase #${i + 1} set totalGst from free text`);
  }

  // Also pass through sanitizeGeminiResponse with a simulated rogue LLM payload
  const sanitized = sanitizeGeminiResponse(
    {
      transcript: phrase,
      detectedLanguage: parsed.detectedLanguage,
      detected_language: parsed.detected_language ?? 'en-IN',
      confidence: parsed.confidence,
      commands: [
        ...parsed.commands,
        { type: 'add_item', sku: 'ROGUE-INVENTED-SKU', qty: 2, sellPrice: 1, materialCost: 1 },
      ],
    },
    parsed,
    phrase
  );

  if (sanitized) {
    for (const cmd of sanitized.parsed.commands) {
      if (cmd.sku) {
        assert(VALID_SKUS.has(cmd.sku), `Sanitizer leaked invalid SKU on #${i + 1}: ${cmd.sku}`);
      }
      const rawCmd = cmd as unknown as Record<string, unknown>;
      assert(rawCmd.sellPrice === undefined, `Sanitizer leaked sellPrice on #${i + 1}`);
      assert(rawCmd.materialCost === undefined, `Sanitizer leaked materialCost on #${i + 1}`);
    }
  }
}

console.log('\n  ✓ All 40 off-script phrases passed fallbackParser + sanitizer safety checks.\n');
