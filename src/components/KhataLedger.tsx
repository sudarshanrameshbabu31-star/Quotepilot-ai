'use client';

import React, { useState } from 'react';
import { BookOpen, PlusCircle } from 'lucide-react';
import {
  ALL_CUSTOMERS,
  CustomerProfile,
  formatCustomerLabel,
} from '@/data/customers';
import { Deal } from '@/lib/deal';
import {
  computeAllDerivedDues,
  LedgerEntry,
  SavedQuote,
} from '@/lib/ledger';
import { formatINR } from '@/lib/marginEngine';

interface KhataLedgerProps {
  entries: LedgerEntry[];
  deals: Deal[];
  customers?: CustomerProfile[];
  savedQuotes: SavedQuote[];
  onAddEntry: (params: {
    customerId: string;
    type: 'debit' | 'payment';
    amount: number;
    note: string;
  }) => void;
}

export default function KhataLedger({
  entries,
  deals,
  customers = ALL_CUSTOMERS,
  savedQuotes,
  onAddEntry,
}: KhataLedgerProps) {
  const [customerId, setCustomerId] = useState(customers[0].id);
  const [entryType, setEntryType] = useState<'payment' | 'debit'>('payment');
  const [amount, setAmount] = useState('2000');
  const [note, setNote] = useState('Payment received');

  const balances = computeAllDerivedDues(deals, customers);
  const totalReceivable = balances.reduce(
    (sum, b) => sum + Math.max(0, b.balance),
    0
  );

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const numeric = parseFloat(amount);
    if (!Number.isFinite(numeric) || numeric <= 0) return;
    onAddEntry({
      customerId,
      type: entryType,
      amount: numeric,
      note:
        note.trim() ||
        (entryType === 'payment' ? 'Payment received' : 'Credit added'),
    });
    setAmount('');
  };

  return (
    <div className="space-y-4">
      <section className="glass-panel rounded-2xl overflow-hidden">
        <div className="glass-header-bar flex flex-wrap items-center justify-between gap-2 px-4 py-3.5">
          <div className="flex items-center gap-2">
            <BookOpen className="h-4 w-4 text-blue-600" />
            <h3 className="text-[14px] font-bold text-slate-900">
              Customer Dues (localStorage)
            </h3>
          </div>
          <span className="rounded-full border border-rose-200 bg-rose-50/90 px-3 py-1 text-xs font-bold text-rose-800 tabular-nums">
            Total Customer Dues: {formatINR(totalReceivable, 0)}
          </span>
        </div>

        <div className="p-4">
          <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
            {balances.map(({ customer, balance }) => (
              <div
                key={customer.id}
                className="glass-sub flex items-center justify-between rounded-xl px-3.5 py-2.5"
              >
                <div className="min-w-0 pr-2">
                  <div className="flex items-center gap-2 text-xs font-semibold text-slate-900">
                    <span
                      className={`h-2 w-2 shrink-0 rounded-full ${
                        balance > 0 ? 'bg-rose-600' : 'bg-blue-600'
                      }`}
                    />
                    <span className="truncate">{formatCustomerLabel(customer)}</span>
                  </div>
                  <div className="mt-0.5 pl-4 text-[11px] text-slate-500">
                    {customer.state}
                    {customer.gstin ? ` · ${customer.gstin}` : ''}
                  </div>
                </div>
                <div
                  className={`shrink-0 text-sm font-bold tabular-nums ${
                    balance > 0 ? 'text-rose-700' : 'text-slate-900'
                  }`}
                >
                  {formatINR(balance, 0)}
                </div>
              </div>
            ))}
          </div>

          <form
            onSubmit={handleSubmit}
            className="mt-4 grid grid-cols-1 gap-2 border-t border-white/70 pt-4 sm:grid-cols-12"
          >
            <select
              aria-label="Ledger customer"
              value={customerId}
              onChange={(e) => setCustomerId(e.target.value)}
              className="rounded-lg border border-slate-200/90 bg-white/80 px-2.5 py-1.5 text-xs text-slate-900 focus:border-blue-500 focus:outline-none sm:col-span-4"
            >
              {customers.map((c) => (
                <option key={c.id} value={c.id}>
                  {formatCustomerLabel(c)}
                </option>
              ))}
            </select>
            <select
              aria-label="Entry type"
              value={entryType}
              onChange={(e) =>
                setEntryType(e.target.value as 'payment' | 'debit')
              }
              className="rounded-lg border border-slate-200/90 bg-white/80 px-2.5 py-1.5 text-xs text-slate-900 focus:border-blue-500 focus:outline-none sm:col-span-2"
            >
              <option value="payment">Payment (-)</option>
              <option value="debit">Due (+)</option>
            </select>
            <input
              type="number"
              min={1}
              placeholder="Amount ₹"
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
              className="rounded-lg border border-slate-200/90 bg-white/80 px-2.5 py-1.5 text-xs tabular-nums focus:border-blue-500 focus:outline-none sm:col-span-2"
            />
            <input
              type="text"
              placeholder="Note"
              value={note}
              onChange={(e) => setNote(e.target.value)}
              className="rounded-lg border border-slate-200/90 bg-white/80 px-2.5 py-1.5 text-xs focus:border-blue-500 focus:outline-none sm:col-span-2"
            />
            <button
              type="submit"
              className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-blue-600 px-3 py-1.5 text-xs font-semibold text-white transition hover:bg-blue-700 sm:col-span-2"
            >
              <PlusCircle className="h-3.5 w-3.5" />
              Record
            </button>
          </form>
        </div>
      </section>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <section className="glass-panel rounded-2xl p-4">
          <h4 className="text-xs font-bold text-slate-900">
            Recent Customer Dues Transactions
          </h4>
          <div className="thin-scroll mt-3 max-h-60 space-y-2 overflow-y-auto">
            {entries
              .slice()
              .reverse()
              .map((entry) => (
                <div
                  key={entry.id}
                  className="glass-sub flex items-center justify-between gap-2 rounded-xl px-3 py-2 text-xs"
                >
                  <div className="min-w-0">
                    <div className="truncate font-semibold text-slate-900">
                      {entry.customerLabel}
                    </div>
                    <div className="truncate text-[11px] text-slate-500">
                      {entry.note}
                    </div>
                  </div>
                  <div
                    className={`shrink-0 font-bold tabular-nums ${
                      entry.type === 'payment'
                        ? 'text-emerald-700'
                        : 'text-rose-700'
                    }`}
                  >
                    {entry.type === 'payment' ? '-' : '+'}
                    {formatINR(entry.amount, 0)}
                  </div>
                </div>
              ))}
          </div>
        </section>

        <section className="glass-panel rounded-2xl p-4">
          <h4 className="text-xs font-bold text-slate-900">
            Saved Quote Snapshots (Historical Rates)
          </h4>
          <div className="thin-scroll mt-3 max-h-60 space-y-2 overflow-y-auto">
            {savedQuotes.length === 0 ? (
              <p className="py-8 text-center text-xs text-slate-500">
                No quotes exported yet. Download a PDF or share via wa.me.
              </p>
            ) : (
              savedQuotes
                .slice()
                .reverse()
                .map((q) => (
                  <div
                    key={q.id}
                    className="glass-sub flex items-center justify-between gap-2 rounded-xl px-3 py-2 text-xs"
                  >
                    <div className="min-w-0">
                      <div className="truncate font-semibold text-slate-900">
                        {q.quoteNumber} · {q.customerLabel}
                      </div>
                      <div className="text-[11px] text-slate-500 tabular-nums">
                        {q.linesSnapshot.length} line(s) · 40% adv{' '}
                        {formatINR(q.advance40, 0)}
                      </div>
                    </div>
                    <div className="shrink-0 font-bold text-slate-900 tabular-nums">
                      {formatINR(q.grandTotal, 0)}
                    </div>
                  </div>
                ))
            )}
          </div>
        </section>
      </div>
    </div>
  );
}
