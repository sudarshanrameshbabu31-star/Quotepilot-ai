export type TradeTag = 'solar' | 'electrical' | 'cctv' | 'plumbing' | 'b2b_battery';

export interface RateHistoryEntry {
  date: string;
  sellPrice: number;
  materialCost: number;
  direction: 'up' | 'down' | 'same';
  note?: string;
}

export interface CatalogItem {
  sku: string;
  name: string;
  trade: TradeTag;
  aliases: string[];
  unit: string;
  displayDashQty?: boolean; // true for Installation, Commissioning & Calibration (qty=1 internally, '-' in UI/PDF)
  materialCost: number;
  labourCost: number;
  sellPrice: number;
  minMarginPct: number;
  hsn: string;
  gstPct: number;
  solarTurnkey?: boolean;
  ratesUpdatedAt: string; // ISO date YYYY-MM-DD
}

export const DEMO_COMPANY = {
  name: 'Solar Tech, Avadi, Chennai',
  shortName: 'Solar Tech, Avadi',
  proprietor: 'Ramesh',
  address: 'Avadi, Chennai, Tamil Nadu - 600054',
  city: 'Chennai',
  state: 'Tamil Nadu',
  stateCode: '33',
  gstin: '33DEMOS1234A1Z5', // Demo GSTIN
  phone: '+91 90000 12345', // Demo phone
  email: 'demo@solartech-avadi.example', // Demo email
  upiVpa: 'solartech@okicici', // Demo VPA
  upiName: 'Solar Tech (Ramesh)',
  workSchedule: '3 to 5 days after delivery of goods',
  paymentTerms:
    '40% advance on confirmation; 60% balance after installation & commissioning',
} as const;

export const CATALOG_NOTICE =
  'Demo MVP catalog (database sync in Round 3) · Verify HSN/GST with your CA';

export const TRADE_LABELS: Record<TradeTag, string> = {
  solar: 'Solar EPC',
  electrical: 'Electrical & Cabling',
  cctv: 'CCTV & Switchboard',
  plumbing: 'Plumbing',
  b2b_battery: 'B2B Inverter & Battery',
};

/**
 * Strictly 6 MVP products for BolQuote AI.
 * Demo MVP catalog (database sync in Round 3) · Verify GST with CA.
 */
export const CATALOG: CatalogItem[] = [
  {
    sku: 'SOL-3KW-TK',
    name: '3kW Solar Rooftop System (Turnkey)',
    trade: 'solar',
    aliases: [
      '3kw solar rooftop system',
      '3kw solar rooftop',
      '3kw turnkey solar',
      '3kw solar',
      '3 kw solar',
      'solar installation 3 kw',
      'solar installation 3kw',
      '3kw rooftop',
      'சோலார் சிஸ்டம்',
      '3kw சோலார்',
      'सोलर सिस्टम',
    ],
    unit: 'Set',
    materialCost: 178000,
    labourCost: 0,
    sellPrice: 210000,
    minMarginPct: 0.12,
    hsn: '8541',
    gstPct: 8.9, // 70% @ 5% + 30% @ 18%
    solarTurnkey: true,
    ratesUpdatedAt: '2026-11-12', // >7 days old for compact rate-check pill
  },
  {
    sku: 'INST-COMM',
    name: 'Installation, Commissioning & Calibration',
    trade: 'electrical',
    aliases: [
      'installation commissioning and calibration',
      'installation and commissioning',
      'installation commissioning',
      'commissioning calibration',
      'commissioning',
      'calibration',
      'installation',
    ],
    unit: '-',
    displayDashQty: true,
    materialCost: 11500,
    labourCost: 0,
    sellPrice: 16500,
    minMarginPct: 0.15,
    hsn: '9987',
    gstPct: 18,
    ratesUpdatedAt: '2026-11-28',
  },
  {
    sku: 'CAB-4SQ',
    name: 'DC / AC Solar & Electrical Cable (4 sqmm)',
    trade: 'electrical',
    aliases: [
      'dc ac solar electrical cable',
      'solar electrical cable',
      '4 sqmm cable',
      '4sqmm cable',
      'electrical cable',
      'solar cable',
      'cable',
      'கேபிள்',
      'केबल',
    ],
    unit: 'Mtrs',
    materialCost: 62,
    labourCost: 0,
    sellPrice: 85,
    minMarginPct: 0.15,
    hsn: '8544',
    gstPct: 18,
    ratesUpdatedAt: '2026-11-10', // >7 days old
  },
  {
    sku: 'CCTV-SWB',
    name: 'CCTV Camera & Switchboard Setup',
    trade: 'cctv',
    aliases: [
      'cctv camera and switchboard setup',
      'cctv camera switchboard setup',
      'camera and switch board',
      'camera and switchboard',
      'cctv camera',
      'switchboard setup',
      'switchboard',
      'switch board',
      'cctv',
      'camera',
      'சிசிடிவி கேமரா சுவிட்ச்போர்டு செட்டப்',
      'சிசிடிவி கேமரா',
      'சுவிட்ச்போர்டு',
      'कैमरा',
    ],
    unit: 'Nos',
    materialCost: 10800,
    labourCost: 0,
    sellPrice: 14500,
    minMarginPct: 0.15,
    hsn: '8525',
    gstPct: 18,
    ratesUpdatedAt: '2026-11-28',
  },
  {
    sku: 'PLUMB-PKG',
    name: 'Plumbing Pipeline & Fittings Package',
    trade: 'plumbing',
    aliases: [
      'plumbing pipeline and fittings package',
      'plumbing pipeline fittings',
      'plumbing pipeline',
      'plumbing package',
      'plumber',
      'plumbing',
      'pipeline fittings',
      'பிளம்பிங்',
      'प्लंबिंग',
    ],
    unit: 'Set',
    materialCost: 8800,
    labourCost: 0,
    sellPrice: 12000,
    minMarginPct: 0.15,
    hsn: '9954',
    gstPct: 18,
    ratesUpdatedAt: '2026-11-27',
  },
  {
    sku: 'B2B-INV-BAT',
    name: 'B2B Inverter & Battery Pack',
    trade: 'b2b_battery',
    aliases: [
      'b2b inverter and battery pack',
      'b2b inverter battery pack',
      '90k inverter battery',
      'inverter battery 90k',
      'inverter and battery',
      'inverter battery',
      'battery pack',
      'बी2बी इन्वर्टर और बैटरी पैक',
      'इन्वर्टर और बैटरी पैक',
      'इन्वर्टर और बैटरी',
      'बैटरी पैक',
    ],
    unit: 'Set',
    materialCost: 74000,
    labourCost: 0,
    sellPrice: 90000,
    minMarginPct: 0.12,
    hsn: '8507',
    gstPct: 18,
    ratesUpdatedAt: '2026-11-28',
  },
];

export function findCatalogItem(sku: string): CatalogItem | undefined {
  return CATALOG.find((item) => item.sku.toUpperCase() === sku.toUpperCase());
}
