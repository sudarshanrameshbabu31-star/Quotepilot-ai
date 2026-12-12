import { QuoteLineInput } from './marginEngine';

export interface UpsellSuggestion {
  id: string;
  triggerSku: string;
  missingSku: string;
  label: string;
  defaultQty: number;
}

export const UPSELL_RULES: UpsellSuggestion[] = [
  {
    id: 'upsell-dg250-amf',
    triggerSku: 'DG-250',
    missingSku: 'AMF-01',
    label: '+ Add AMF Control Panel (Rs 28,000)',
    defaultQty: 1,
  },
  {
    id: 'upsell-solar3kw-cable',
    triggerSku: 'SOL-3KW-TK',
    missingSku: 'CAB-4SQ',
    label: '+ Add Recommended Item',
    defaultQty: 20,
  },
];

export function getUpsellSuggestions(lines: QuoteLineInput[]): UpsellSuggestion[] {
  const presentSkus = new Set(lines.map((l) => l.sku.toUpperCase()));
  return UPSELL_RULES.filter(
    (rule) =>
      presentSkus.has(rule.triggerSku.toUpperCase()) &&
      !presentSkus.has(rule.missingSku.toUpperCase())
  );
}
