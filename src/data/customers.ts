import { QuoteMode } from './catalog';

export interface CustomerProfile {
  id: string;
  name: string;
  area: string;
  project: string;
  aliases?: string[];
  phone?: string;
  gstin?: string; // Demo GSTIN
  state: string; // e.g. 'Tamil Nadu' or 'Karnataka'
  udhaar: number;
}

export interface PastQuoteTemplate {
  quoteId: string;
  quoteMode: QuoteMode;
  customerId: string;
  taxInclusive: boolean;
  quotedAt: string;
  lines: {
    sku: string;
    qty: number;
    materialCost: number;
    labourCost: number;
    otherCost: number;
    sellPrice: number;
  }[];
}

export function formatCustomerLabel(c: CustomerProfile): string {
  return `${c.name} · ${c.area} · ${c.project}`;
}

export const SEED_CUSTOMERS: CustomerProfile[] = [
  {
    id: 'cust-surya-avadi',
    name: 'Surya',
    area: 'Avadi',
    project: '3kW Solar Home',
    aliases: ['surya avadi', 'surya', 'avadi', 'சூர்யா', 'सूर्या'],
    phone: '919840111222',
    state: 'Tamil Nadu',
    udhaar: 0,
  },
  {
    id: 'cust-karthik-ambattur',
    name: 'Karthik',
    area: 'Ambattur',
    project: 'CCTV & Electrical',
    aliases: ['karthik ambattur', 'karthik', 'ambattur', 'கார்த்திக் அம்பத்தூர்', 'கார்த்திக்', 'कार्तिक'],
    phone: '919840222333',
    state: 'Tamil Nadu',
    udhaar: 0,
  },
  {
    id: 'cust-lakshmi-annanagar',
    name: 'Lakshmi Homes',
    area: 'Anna Nagar',
    project: 'Plumbing',
    aliases: ['lakshmi homes', 'lakshmi', 'anna nagar', 'லட்சுமி', 'लक्ष्मी'],
    phone: '919841444555',
    gstin: '33DEMOL9012B1Z3',
    state: 'Tamil Nadu',
    udhaar: 0,
  },
  {
    id: 'cust-kaveri-peenya',
    name: 'Kaveri Factory',
    area: 'Peenya, Bengaluru',
    project: 'B2B Inverter & Battery',
    aliases: ['kaveri factory', 'kaveri', 'peenya', 'bengaluru', 'காவேரி', 'कावेरी फैक्ट्री', 'कावेरी'],
    phone: '919845555666',
    gstin: '29DEMOK3456C1Z1', // State code 29 -> Karnataka -> IGST 18%
    state: 'Karnataka',
    udhaar: 0,
  },
];

export const B2B_CUSTOMERS: CustomerProfile[] = [
  {
    id: 'cust-abc-textiles',
    name: 'ABC Textiles',
    area: 'Tiruppur / Chennai',
    project: '250 kVA DG Backup Power',
    aliases: ['abc textiles', 'abc', 'textiles'],
    phone: '919840999888',
    gstin: '33DEMOABC1234Z1',
    state: 'Tamil Nadu',
    udhaar: 0,
  },
  {
    id: 'cust-sri-murugan-mills',
    name: 'Sri Murugan Spinning Mills',
    area: 'Coimbatore',
    project: '125 kVA DG & AMF Panel',
    aliases: ['murugan mills', 'murugan', 'coimbatore'],
    phone: '919842111333',
    gstin: '33DEMOM5678B1Z2',
    state: 'Tamil Nadu',
    udhaar: 0,
  },
];

export const B2B_PAST_QUOTES: PastQuoteTemplate[] = [
  {
    quoteId: 'Q-ABC-101',
    quoteMode: 'B2B_PROJECT',
    customerId: 'cust-abc-textiles',
    taxInclusive: false,
    quotedAt: '2026-11-28',
    lines: [
      {
        sku: 'DG-250',
        qty: 1,
        materialCost: 1000000,
        labourCost: 0,
        otherCost: 0,
        sellPrice: 1300000, // 1300000 / 1000000 = 1.30 (30.0% markup)
      },
    ],
  },
];

export const ALL_CUSTOMERS: CustomerProfile[] = [...SEED_CUSTOMERS, ...B2B_CUSTOMERS];

export function getCustomersForMode(mode: QuoteMode): CustomerProfile[] {
  return mode === 'B2B_PROJECT' ? B2B_CUSTOMERS : SEED_CUSTOMERS;
}

export function matchCustomers(query?: string, mode?: QuoteMode): CustomerProfile[] {
  if (!query) return [];
  const q = query.trim().toLowerCase();
  if (!q) return [];
  const pool = mode ? getCustomersForMode(mode) : ALL_CUSTOMERS;

  const byAlias = pool.filter((c) =>
    (c.aliases ?? []).some((a) => q.includes(a.toLowerCase()) || a.toLowerCase().includes(q))
  );
  if (byAlias.length > 0) return byAlias;

  return pool.filter(
    (c) =>
      c.name.toLowerCase().includes(q) ||
      c.area.toLowerCase().includes(q) ||
      c.project.toLowerCase().includes(q)
  );
}
