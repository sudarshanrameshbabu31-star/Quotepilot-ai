import {
  ALL_CATALOG_ITEMS,
  CatalogItem,
  findCatalogItem,
  RateHistoryEntry,
} from '@/data/catalog';
import {
  ALL_CUSTOMERS,
  CustomerProfile,
  SEED_CUSTOMERS,
} from '@/data/customers';
import { QuoteLineInput, round2 } from './marginEngine';
import { computeBalanceDue, Deal } from './deal';

export interface RateOverride {
  sku: string;
  sellPrice: number;
  materialCost: number;
  ratesUpdatedAt: string;
  rateHistory: RateHistoryEntry[];
}

export interface LedgerEntry {
  id: string;
  customerId: string;
  customerLabel: string;
  type: 'debit' | 'payment';
  amount: number;
  note: string;
  createdAt: string;
}

export interface SavedQuote {
  id: string;
  quoteNumber: string;
  customerId: string;
  customerLabel: string;
  grandTotal: number;
  advance40: number;
  linesSnapshot: {
    sku: string;
    name: string;
    qty: number;
    sellPrice: number;
    lineTotal: number;
  }[];
  createdAt: string;
}

const STORAGE_KEYS = {
  ledger: 'bolquote_ledger_v1',
  quotes: 'bolquote_quotes_v1',
  rates: 'bolquote_rates_v1',
  deals: 'bolquote_deals_v1',
} as const;

// ─── Ledger Entries ─────────────────────────────────────────────────────────

export function getInitialLedgerEntries(): LedgerEntry[] {
  // Every seeded customer starts at Rs 0 due; dues are derived from INVOICED deals.
  return [];
}

export function loadLedgerEntries(): LedgerEntry[] {
  if (typeof window === 'undefined') return getInitialLedgerEntries();
  try {
    const raw = window.localStorage.getItem(STORAGE_KEYS.ledger);
    if (!raw) {
      const seed = getInitialLedgerEntries();
      window.localStorage.setItem(STORAGE_KEYS.ledger, JSON.stringify(seed));
      return seed;
    }
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : getInitialLedgerEntries();
  } catch {
    return getInitialLedgerEntries();
  }
}

export function saveLedgerEntries(entries: LedgerEntry[]): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(STORAGE_KEYS.ledger, JSON.stringify(entries));
  } catch {
    // Ignore storage errors
  }
}

// ─── Saved Quotes ────────────────────────────────────────────────────────────

export function loadSavedQuotes(): SavedQuote[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(STORAGE_KEYS.quotes);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function saveQuotesList(quotes: SavedQuote[]): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(STORAGE_KEYS.quotes, JSON.stringify(quotes));
  } catch {
    // Ignore storage errors
  }
}

// ─── Deals ───────────────────────────────────────────────────────────────────

export function loadDeals(): Deal[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(STORAGE_KEYS.deals);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function saveDeals(deals: Deal[]): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(STORAGE_KEYS.deals, JSON.stringify(deals));
  } catch {
    // Ignore storage errors
  }
}

// ─── Rate Overrides ──────────────────────────────────────────────────────────

export function loadRateOverrides(): Record<string, RateOverride> {
  if (typeof window === 'undefined') return {};
  try {
    const raw = window.localStorage.getItem(STORAGE_KEYS.rates);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
}

export function saveRateOverrides(overrides: Record<string, RateOverride>): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(STORAGE_KEYS.rates, JSON.stringify(overrides));
  } catch {
    // Ignore storage errors
  }
}

// ─── Clear ───────────────────────────────────────────────────────────────────

export function clearAllLocalData(): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.removeItem(STORAGE_KEYS.ledger);
    window.localStorage.removeItem(STORAGE_KEYS.quotes);
    window.localStorage.removeItem(STORAGE_KEYS.rates);
    window.localStorage.removeItem(STORAGE_KEYS.deals);
  } catch {
    // Ignore storage errors
  }
}

// ─── Helpers ─────────────────────────────────────────────────────────────────

export function getEffectiveCatalogItem(
  sku: string,
  overrides: Record<string, RateOverride>
): (CatalogItem & { rateHistory: RateHistoryEntry[] }) | undefined {
  const base = findCatalogItem(sku) ?? ALL_CATALOG_ITEMS.find((c) => c.sku.toUpperCase() === sku.toUpperCase());
  if (!base) return undefined;
  const ov = overrides[base.sku];
  if (!ov) {
    return { ...base, rateHistory: [] };
  }
  return {
    ...base,
    sellPrice: ov.sellPrice,
    materialCost: ov.materialCost,
    ratesUpdatedAt: ov.ratesUpdatedAt,
    rateHistory: ov.rateHistory ?? [],
  };
}

export function isRateStale(
  ratesUpdatedAt: string,
  days = 7,
  asOfDate?: string | Date
): boolean {
  const updatedMs = Date.parse(ratesUpdatedAt);
  if (Number.isNaN(updatedMs)) return false;
  const refMs =
    asOfDate instanceof Date
      ? asOfDate.getTime()
      : typeof asOfDate === 'string'
      ? Date.parse(asOfDate)
      : Date.now();
  const diffDays = (refMs - updatedMs) / (1000 * 60 * 60 * 24);
  return diffDays > days;
}

export function getStaleItemsInQuote(
  lines: QuoteLineInput[],
  overrides: Record<string, RateOverride>,
  asOfDate?: string | Date
): (CatalogItem & { rateHistory: RateHistoryEntry[] })[] {
  const seen = new Set<string>();
  const stale: (CatalogItem & { rateHistory: RateHistoryEntry[] })[] = [];
  for (const line of lines) {
    if (seen.has(line.sku)) continue;
    seen.add(line.sku);
    const item = getEffectiveCatalogItem(line.sku, overrides);
    if (item && isRateStale(item.ratesUpdatedAt, 7, asOfDate)) {
      stale.push(item);
    }
  }
  return stale;
}

export function computeCustomerBalance(
  customer: CustomerProfile,
  entries: LedgerEntry[]
): number {
  return entries
    .filter((e) => e.customerId === customer.id)
    .reduce((bal, e) => (e.type === 'debit' ? bal + e.amount : bal - e.amount), 0);
}

export function computeAllBalances(
  entries: LedgerEntry[]
): { customer: CustomerProfile; balance: number }[] {
  return SEED_CUSTOMERS.map((customer) => ({
    customer,
    balance: computeCustomerBalance(customer, entries),
  }));
}

/**
 * Derived customer dues: sum of balanceDue of that customer's deals in status INVOICED.
 * Never typed manually; starts at Rs 0 until an invoice has an unpaid balance.
 */
export function computeDerivedCustomerDue(customerId: string, deals: Deal[]): number {
  const sum = deals
    .filter((d) => d.customer.id === customerId && d.status === 'INVOICED')
    .reduce((acc, d) => acc + computeBalanceDue(d), 0);
  return round2(Math.max(0, sum));
}

export function computeAllDerivedDues(
  deals: Deal[],
  customers: CustomerProfile[] = ALL_CUSTOMERS
): { customer: CustomerProfile; balance: number }[] {
  return customers.map((customer) => ({
    customer,
    balance: computeDerivedCustomerDue(customer.id, deals),
  }));
}
