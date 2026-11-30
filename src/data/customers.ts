export interface CustomerProfile {
  id: string;
  name: string;
  area: string;
  project: string;
  phone?: string;
  gstin?: string; // Demo GSTIN
  state: string; // e.g. 'Tamil Nadu' or 'Karnataka'
  udhaar: number;
}

export function formatCustomerLabel(c: CustomerProfile): string {
  return `${c.name} · ${c.area} · ${c.project}`;
}

export const SEED_CUSTOMERS: CustomerProfile[] = [
  {
    id: 'cust-surya-avadi',
    name: 'Surya',
    area: 'Avadi',
    project: '3BHK Wiring',
    phone: '919840111222',
    state: 'Tamil Nadu',
    udhaar: 4500,
  },
  {
    id: 'cust-surya-ambattur',
    name: 'Surya',
    area: 'Ambattur',
    project: 'Plumbing AMC',
    phone: '919840222333',
    state: 'Tamil Nadu',
    udhaar: 1800,
  },
  {
    id: 'cust-surya-tambaram',
    name: 'Surya',
    area: 'Tambaram',
    project: '5kW Solar',
    phone: '919840333444',
    gstin: '33DEMOS5678A1Z5',
    state: 'Tamil Nadu',
    udhaar: 0,
  },
  {
    id: 'cust-lakshmi',
    name: 'Lakshmi Residences',
    area: 'Anna Nagar',
    project: 'Plumbing Rework',
    phone: '919841444555',
    gstin: '33DEMOL9012B1Z3',
    state: 'Tamil Nadu',
    udhaar: 6200,
  },
  {
    id: 'cust-kaveri',
    name: 'Kaveri Auto Parts Pvt Ltd',
    area: 'Hosur/Bengaluru',
    project: 'Factory Battery Supply',
    phone: '919845555666',
    gstin: '29DEMOK3456C1Z1', // State code 29 -> Karnataka -> IGST
    state: 'Karnataka',
    udhaar: 18500,
  },
];

export function matchCustomers(query?: string): CustomerProfile[] {
  if (!query) return [];
  const q = query.trim().toLowerCase();
  if (!q) return [];

  // Exact area/project disambiguation first
  const exactArea = SEED_CUSTOMERS.filter(
    (c) =>
      c.area.toLowerCase().includes(q) ||
      `${c.name} ${c.area}`.toLowerCase() === q ||
      `${c.name} ${c.area}`.toLowerCase().includes(q)
  );
  if (exactArea.length > 0) return exactArea;

  return SEED_CUSTOMERS.filter(
    (c) =>
      c.name.toLowerCase().includes(q) ||
      c.project.toLowerCase().includes(q)
  );
}
