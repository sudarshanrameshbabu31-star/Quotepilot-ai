export type TradeTag = 'electrical' | 'solar' | 'plumbing' | 'b2b_battery';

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
  name: 'Sri Balaji Technical Services & B2B Supplies',
  shortName: 'Sri Balaji Technical & B2B',
  address: 'No. 42, Ambattur Industrial Estate, Chennai - 600058',
  city: 'Chennai',
  state: 'Tamil Nadu',
  stateCode: '33',
  gstin: '33AABCS1429B1Z9', // Demo GSTIN
  phone: '+91 98400 00000', // Demo phone
  upiVpa: 'sribalajitech.demo@okicici', // Demo VPA
  upiName: 'Sri Balaji Technical (Demo)',
} as const;

export const TRADE_LABELS: Record<TradeTag, string> = {
  electrical: 'Electrical',
  solar: 'Solar EPC',
  plumbing: 'Plumbing',
  b2b_battery: 'B2B Factory Supply',
};

/**
 * Multi-trade demo catalog for BolQuote AI.
 * Demo values. Verify with your CA.
 */
export const CATALOG: CatalogItem[] = [
  // ELECTRICAL (18%)
  {
    sku: 'EL-WIRE-25',
    name: 'Wiring Point 2.5mm (Lights / Fans)',
    trade: 'electrical',
    aliases: [
      '2.5 mm',
      '2.5mm',
      '2.5 mm for lights',
      'wiring point 2.5mm',
      'light point',
      'fan point',
      'lighting point',
      'லெட் பாயிண்ட்',
      'लाइट पॉइंट',
    ],
    unit: 'point',
    materialCost: 190,
    labourCost: 180,
    sellPrice: 480,
    minMarginPct: 0.15,
    hsn: '9954',
    gstPct: 18,
    ratesUpdatedAt: '2026-11-10', // >7 days old for rate-check demo
  },
  {
    sku: 'EL-WIRE-40',
    name: 'Wiring Point 4mm (AC / Power)',
    trade: 'electrical',
    aliases: [
      '4 mm',
      '4mm',
      '4 mm for ac',
      'wiring point 4mm',
      'ac point',
      'power point',
      'geyser point',
      'ஏசி பாயிண்ட்',
      'एसी पॉइंट',
    ],
    unit: 'point',
    materialCost: 340,
    labourCost: 220,
    sellPrice: 720,
    minMarginPct: 0.15,
    hsn: '9954',
    gstPct: 18,
    ratesUpdatedAt: '2026-11-28',
  },
  {
    sku: 'EL-COIL-CU',
    name: 'Copper Wire Coil (90m FR)',
    trade: 'electrical',
    aliases: [
      'copper wire coil',
      'copper coil',
      'wire coil',
      'cable coil',
      'kaapi wire',
      'காப்பர் வயர்',
      'कॉपर वायर',
    ],
    unit: 'coil',
    materialCost: 1850,
    labourCost: 0,
    sellPrice: 2350,
    minMarginPct: 0.12,
    hsn: '8544',
    gstPct: 18,
    ratesUpdatedAt: '2026-11-05', // >7 days old
  },
  {
    sku: 'EL-MCB-1P',
    name: 'MCB Single Pole (16A / 32A)',
    trade: 'electrical',
    aliases: ['mcb', 'breaker', 'tripper', 'miniature circuit breaker', 'एमसीबी'],
    unit: 'piece',
    materialCost: 195,
    labourCost: 60,
    sellPrice: 340,
    minMarginPct: 0.15,
    hsn: '8536',
    gstPct: 18,
    ratesUpdatedAt: '2026-11-27',
  },
  {
    sku: 'EL-SW-MOD',
    name: 'Modular Switch / Socket Set',
    trade: 'electrical',
    aliases: ['switch', 'socket', 'switch socket', 'modular switch', 'plug point', 'स्विच'],
    unit: 'piece',
    materialCost: 145,
    labourCost: 55,
    sellPrice: 270,
    minMarginPct: 0.15,
    hsn: '8536',
    gstPct: 18,
    ratesUpdatedAt: '2026-11-28',
  },
  {
    sku: 'EL-DB-BOX',
    name: '8-Way Distribution Board (DB Box)',
    trade: 'electrical',
    aliases: ['db box', 'distribution board', 'main box', 'mcb box', 'டிபி பாக்ஸ்'],
    unit: 'piece',
    materialCost: 1450,
    labourCost: 450,
    sellPrice: 2400,
    minMarginPct: 0.15,
    hsn: '8537',
    gstPct: 18,
    ratesUpdatedAt: '2026-11-26',
  },
  {
    sku: 'EL-LAB-PT',
    name: 'Electrical Labour (Per Point)',
    trade: 'electrical',
    aliases: ['electrical labour', 'wiring labour', 'point labour', 'electrician labour'],
    unit: 'point',
    materialCost: 0,
    labourCost: 150,
    sellPrice: 220,
    minMarginPct: 0.18,
    hsn: '9954',
    gstPct: 18,
    ratesUpdatedAt: '2026-11-28',
  },

  // SOLAR
  {
    sku: 'SOL-3KW-GD',
    name: '3kW Rooftop Solar System (Goods)',
    trade: 'solar',
    aliases: ['3kw solar', '3 kw solar', '3kw rooftop solar', '3kw solar goods'],
    unit: 'set',
    materialCost: 108000,
    labourCost: 0,
    sellPrice: 128000,
    minMarginPct: 0.12,
    hsn: '8541',
    gstPct: 5,
    ratesUpdatedAt: '2026-11-25',
  },
  {
    sku: 'SOL-5KW-EPC',
    name: '5kW Turnkey Solar EPC System',
    trade: 'solar',
    aliases: [
      '5kw turnkey solar system',
      '5kw turnkey solar',
      '5kw solar epc',
      '5kw solar',
      '5 kw solar',
      'turnkey solar',
      'சோலார் சிஸ்டம்',
      'सोलर सिस्टम',
    ],
    unit: 'system',
    materialCost: 185000,
    labourCost: 28000,
    sellPrice: 252000,
    minMarginPct: 0.12,
    hsn: '8541',
    gstPct: 8.9, // 70% @ 5% + 30% @ 18%
    solarTurnkey: true,
    ratesUpdatedAt: '2026-11-27',
  },
  {
    sku: 'SOL-INV-5K',
    name: 'Solar Inverter 5kW On-Grid (Separate)',
    trade: 'solar',
    aliases: ['solar inverter', '5kw inverter', 'on grid inverter', 'inverter separate'],
    unit: 'unit',
    materialCost: 38000,
    labourCost: 1500,
    sellPrice: 47500,
    minMarginPct: 0.12,
    hsn: '8504',
    gstPct: 18,
    ratesUpdatedAt: '2026-11-12', // >7 days old
  },
  {
    sku: 'SOL-MNT-ST',
    name: 'Solar Mounting Structure & Installation',
    trade: 'solar',
    aliases: ['mounting structure', 'solar structure', 'panel mounting', 'solar installation'],
    unit: 'set',
    materialCost: 14500,
    labourCost: 7500,
    sellPrice: 27500,
    minMarginPct: 0.15,
    hsn: '7308',
    gstPct: 18,
    ratesUpdatedAt: '2026-11-28',
  },

  // PLUMBING (18%)
  {
    sku: 'PL-BATH-JB',
    name: 'Bathroom Concealed Pipeline Job',
    trade: 'plumbing',
    aliases: [
      'bathroom pipeline job',
      'bathroom pipeline jobs',
      'bathroom concealed pipeline',
      'concealed pipeline',
      'bathroom plumbing',
      'பாத்ரூம் பைப்லைன்',
      'बाथरूम पाइपलाइन',
    ],
    unit: 'job',
    materialCost: 6800,
    labourCost: 4200,
    sellPrice: 14200,
    minMarginPct: 0.18,
    hsn: '9954',
    gstPct: 18,
    ratesUpdatedAt: '2026-11-14', // >7 days old
  },
  {
    sku: 'PL-CPVC-BD',
    name: 'CPVC Pipe & Fittings Bundle',
    trade: 'plumbing',
    aliases: ['cpvc pipe', 'cpvc fittings', 'pipe bundle', 'cpvc bundle', 'fittings bundle'],
    unit: 'bundle',
    materialCost: 3200,
    labourCost: 0,
    sellPrice: 4100,
    minMarginPct: 0.14,
    hsn: '3917',
    gstPct: 18,
    ratesUpdatedAt: '2026-11-26',
  },
  {
    sku: 'PL-TANK-OH',
    name: 'Overhead Tank Installation (1000L)',
    trade: 'plumbing',
    aliases: [
      'overhead tank installation',
      'overhead tank',
      'water tank installation',
      'syntax tank',
      'tank fitting',
      'டேங்க்',
      'टंकी',
    ],
    unit: 'job',
    materialCost: 4500,
    labourCost: 2200,
    sellPrice: 8600,
    minMarginPct: 0.16,
    hsn: '9954',
    gstPct: 18,
    ratesUpdatedAt: '2026-11-28',
  },
  {
    sku: 'PL-AMC-VIS',
    name: 'Plumbing AMC Visit',
    trade: 'plumbing',
    aliases: ['plumbing amc', 'amc visit', 'plumbing visit', 'plumbing service'],
    unit: 'visit',
    materialCost: 250,
    labourCost: 450,
    sellPrice: 950,
    minMarginPct: 0.2,
    hsn: '9987',
    gstPct: 18,
    ratesUpdatedAt: '2026-11-28',
  },

  // B2B FACTORY SUPPLY (18%)
  {
    sku: 'B2B-BAT-48',
    name: 'Industrial 48V Lithium-Ion Battery Pack',
    trade: 'b2b_battery',
    aliases: [
      'industrial lithium battery pack',
      'industrial lithium battery packs',
      '48v lithium battery',
      'lithium battery pack',
      'battery pack',
      'battery packs',
      'लिथियम बैटरी',
    ],
    unit: 'unit',
    materialCost: 31500,
    labourCost: 500,
    sellPrice: 38500,
    minMarginPct: 0.12,
    hsn: '8507',
    gstPct: 18,
    ratesUpdatedAt: '2026-11-27',
  },
  {
    sku: 'B2B-RACK-CM',
    name: 'Industrial Battery Rack + Site Commissioning',
    trade: 'b2b_battery',
    aliases: [
      'battery rack installation',
      'battery rack',
      'rack installation',
      'site commissioning',
      'commissioning labour',
    ],
    unit: 'job',
    materialCost: 18000,
    labourCost: 8500,
    sellPrice: 34000,
    minMarginPct: 0.15,
    hsn: '9954',
    gstPct: 18,
    ratesUpdatedAt: '2026-11-28',
  },
];

export function findCatalogItem(sku: string): CatalogItem | undefined {
  return CATALOG.find((item) => item.sku.toUpperCase() === sku.toUpperCase());
}
