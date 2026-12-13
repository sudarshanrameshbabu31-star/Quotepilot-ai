export type QuoteMode = 'B2C_FAST' | 'B2B_PROJECT';

export type TradeTag =
  | 'solar'
  | 'electrical'
  | 'cctv'
  | 'plumbing'
  | 'b2b_battery'
  | 'dg_power'
  | 'control_panel'
  | 'dg_rental';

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
  includedItemsText?: string;
  extraChargesNote?: string;
}

export interface SellerProfile {
  name: string;
  shortName: string;
  proprietor: string;
  address: string;
  city: string;
  state: string;
  stateCode: string;
  gstin: string;
  phone: string;
  email: string;
  upiVpa: string;
  upiName: string;
  workSchedule: string;
  paymentTerms: string;
  minMarginFloorPct: number;
}

export const DEMO_COMPANY: SellerProfile = {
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
  minMarginFloorPct: 12,
};

export const B2B_COMPANY: SellerProfile = {
  name: 'Shakti Power Systems, Chennai',
  shortName: 'Shakti Power Systems',
  proprietor: 'Shakti Power Systems',
  address: 'Guindy Industrial Estate, Chennai, Tamil Nadu - 600032',
  city: 'Chennai',
  state: 'Tamil Nadu',
  stateCode: '33',
  gstin: '33AABCS1429B1Z5', // Illustrative GSTIN
  phone: '+91 90000 54321',
  email: 'projects@shaktipower.example',
  upiVpa: '',
  upiName: 'Shakti Power Systems',
  workSchedule: '4 to 6 weeks from PO & technical clearance',
  paymentTerms: 'Commercial BOQ Estimate — payment milestones as per formal PO',
  minMarginFloorPct: 15,
};

export function getSellerForMode(mode: QuoteMode): SellerProfile {
  return mode === 'B2B_PROJECT' ? B2B_COMPANY : DEMO_COMPANY;
}

export const CATALOG_NOTICE =
  'Demo MVP catalog (database sync in Round 3) · Verify HSN/GST with your CA';

export const TRADE_LABELS: Record<TradeTag, string> = {
  solar: 'Solar EPC',
  electrical: 'Electrical & Cabling',
  cctv: 'CCTV & Switchboard',
  plumbing: 'Plumbing',
  b2b_battery: 'B2B Inverter & Battery',
  dg_power: 'DG Sets',
  control_panel: 'Control Panels',
  dg_rental: 'DG Rental',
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
      'solar panel',
      'rooftop solar',
      'சோலார் சிஸ்டம்',
      '3kw சோலார்',
      'सोलर सिस्टम',
      'सोलर पैनल',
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
    sku: 'SOL-5KW-KIT',
    name: 'Solar EPC Kit (5kW Turnkey)',
    trade: 'solar',
    aliases: [
      '5kw solar epc kit',
      'solar epc kit',
      '5kw solar turnkey',
      '5kw solar',
      '5 kw solar',
    ],
    unit: 'Set',
    materialCost: 265000,
    labourCost: 0,
    sellPrice: 325000,
    minMarginPct: 0.12,
    hsn: '8541',
    gstPct: 8.9, // 70% @ 5% + 30% @ 18%
    solarTurnkey: true,
    ratesUpdatedAt: '2026-11-28',
    includedItemsText: '30m standard 4sqmm wire, net meter and extension',
    extraChargesNote: 'extra wire charged per metre',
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
      'wiring',
      'wire',
      'வயர்',
      'கேபிள்',
      'केबल',
      'तार',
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
      'camara',
      'kemera',
      'சிசிடிவி கேமரா சுவிட்ச்போர்டு செட்டப்',
      'சிசிடிவி கேமரா',
      'கேமரா',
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

export const B2B_CATALOG: CatalogItem[] = [
  {
    sku: 'DG-125',
    name: '125 kVA Diesel Generator Set',
    trade: 'dg_power',
    aliases: ['125 kva dg', '125kva', 'dg 125', 'dg-125', '125 kva generator'],
    unit: 'Nos',
    materialCost: 620000,
    labourCost: 0,
    sellPrice: 725000,
    minMarginPct: 0.12,
    hsn: '850212',
    gstPct: 18,
    ratesUpdatedAt: '2026-11-28',
  },
  {
    sku: 'DG-250',
    name: '250 kVA Diesel Generator Set',
    trade: 'dg_power',
    aliases: ['250 kva dg', '250kva', '250 kva', 'dg 250', 'dg-250', '250 kva generator'],
    unit: 'Nos',
    materialCost: 1000000,
    labourCost: 0,
    sellPrice: 1300000, // 1300000 / 1000000 = 1.30 (30.0% markup)
    minMarginPct: 0.15,
    hsn: '850212',
    gstPct: 18,
    ratesUpdatedAt: '2026-11-28',
  },
  {
    sku: 'AMF-01',
    name: 'AMF Control Panel',
    trade: 'control_panel',
    aliases: ['amf panel', 'amf control panel', 'amf-01', 'amf', 'auto mains failure'],
    unit: 'Nos',
    materialCost: 22000,
    labourCost: 0,
    sellPrice: 28000,
    minMarginPct: 0.12,
    hsn: '853710',
    gstPct: 18,
    ratesUpdatedAt: '2026-11-28',
  },
  {
    sku: 'DG-RENT-125',
    name: '125 kVA DG Set Rental (Monthly)',
    trade: 'dg_rental',
    aliases: ['125 kva rental', 'dg rental', 'dg-rent-125', 'generator rental'],
    unit: 'Month',
    materialCost: 32000,
    labourCost: 0,
    sellPrice: 42000,
    minMarginPct: 0.12,
    hsn: '997319',
    gstPct: 18,
    ratesUpdatedAt: '2026-11-28',
  },
];

export const ALL_CATALOG_ITEMS: CatalogItem[] = [...CATALOG, ...B2B_CATALOG];

export function getCatalogForMode(mode: QuoteMode): CatalogItem[] {
  return mode === 'B2B_PROJECT' ? B2B_CATALOG : CATALOG;
}

/**
 * Dropdown-only catalog list:
 * - B2C: top 5 items (SOL-3KW-TK, SOL-5KW-KIT, INST-COMM, CAB-4SQ, CCTV-SWB)
 * - B2B: exact 4 items (DG-125, DG-250, AMF-01, DG-RENT-125)
 */
export function getDropdownCatalogForMode(mode: QuoteMode): CatalogItem[] {
  if (mode === 'B2B_PROJECT') {
    const b2bOrder = new Set(['DG-125', 'DG-250', 'AMF-01', 'DG-RENT-125']);
    return B2B_CATALOG.filter((item) => b2bOrder.has(item.sku));
  }
  const b2cTop5 = new Set(['SOL-3KW-TK', 'SOL-5KW-KIT', 'INST-COMM', 'CAB-4SQ', 'CCTV-SWB']);
  return CATALOG.filter((item) => b2cTop5.has(item.sku));
}

export function findCatalogItem(sku: string): CatalogItem | undefined {
  return ALL_CATALOG_ITEMS.find((item) => item.sku.toUpperCase() === sku.toUpperCase());
}
