'use client';

import React, { useState } from 'react';
import { BookOpen, PlusCircle } from 'lucide-react';
import { formatCustomerLabel, SEED_CUSTOMERS } from '@/data/customers';
import {
  computeAllBalances,
  LedgerEntry,
  SavedQuote,
} from '@/lib/ledger';
import { formatINR } from '@/lib/marginEngine';

interface KhataLedgerProps {
  entries: LedgerEntry[];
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
  savedQuotes,
  onAddEntry,
}: KhataLedgerProps) {
  const [customerId, setCustomerId] = useState(SEED_CUSTOMERS[0].id);
  const [entryType, setEntryType] = useState<'payment' | 'debit'>('payment');
  const [amount, setAmount] = useState('2000');
  const [note, setNote] = useState('Payment received');

  const balances = computeAllBalances(entries);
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
      <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
        <div className="flex items-center justify-between border-b border-slate-100 pb-3">
          <div className="flex items-center gap-2">
            <BookOpen className="h-4 w-4 text-indigo-600" />
            <h3 className="text-sm font-semibold text-slate-900">
              Customer Khata &amp; Udhaar (localStorage)
            </h3>
          </div>
          <span className="rounded-full bg-rose-50 px-2.5 py-1 text-xs font-bold text-rose-800">
            Total Receivables: {formatINR(totalReceivable, 0)}
          </span>
        </div>

        <div className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-2">
          {balances.map(({ customer, balance }) => (
            <div
              key={customer.id}
              className="flex items-center justify-between rounded-lg border border-slate-200 bg-slate-50 px-3 py-2"
            >
              <div>
                <div className="text-xs font-semibold text-slate-900">
                  {formatCustomerLabel(customer)}
                </div>
                <div className="text-[11px] text-slate-500">
                  {customer.state}
                  {customer.gstin ? ` · ${customer.gstin}` : ''}
                </div>
              </div>
              <div
                className={`text-sm font-bold ${
                  balance > 0 ? 'text-rose-700' : 'text-emerald-700'
                }`}
              >
                {formatINR(balance, 0)}
              </div>
            </div>
          ))}
        </div>

        <form
          onSubmit={handleSubmit}
          className="mt-4 grid grid-cols-1 gap-2 border-t border-slate-100 pt-3 sm:grid-cols-12"
        >
          <select
            aria-label="Ledger customer"
            value={customerId}
            onChange={(e) => setCustomerId(e.target.value)}
            className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs sm:col-span-4"
          >
            {SEED_CUSTOMERS.map((c) => (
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
            className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs sm:col-span-2"
          >
            <option value="payment">Payment (-)</option>
            <option value="debit">Udhaar (+)</option>
          </select>
          <input
            type="number"
            min={1}
            placeholder="Amount ₹"
            value={amount}
            onChange={(e) => setAmount(e.target.value)}
            className="rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs sm:col-span-2"
          />
          <input
            type="text"
            placeholder="Note"
            value={note}
            onChange={(e) => setNote(e.target.value)}
            className="rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs sm:col-span-2"
          />
          <button
            type="submit"
            className="inline-flex items-center justify-center gap-1 rounded-lg bg-slate-900 px-3 py-1.5 text-xs font-semibold text-white hover:bg-slate-800 sm:col-span-2"
          >
            <PlusCircle className="h-3.5 w-3.5" />
            Record
          </button>
        </form>
      </div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
          <h4 className="text-xs font-semibold uppercase tracking-wide text-slate-500">
            Recent Khata Transactions
          </h4>
          <div className="mt-2 max-h-60 space-y-2 overflow-y-auto">
            {entries
              .slice()
              .reverse()
              .map((entry) => (
                <div
                  key={entry.id}
                  className="flex items-center justify-between rounded-lg border border-slate-100 bg-slate-50 px-2.5 py-2 text-xs"
                >
                  <div>
                    <div className="font-semibold text-slate-900">
                      {entry.customerLabel}
                    </div>
                    <div className="text-[11px] text-slate-500">
                      {entry.note}
                    </div>
                  </div>
                  <div
                    className={`font-bold ${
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
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
          <h4 className="text-xs font-semibold uppercase tracking-wide text-slate-500">
            Saved Quote Snapshots (Historical Prices Preserved)
          </h4>
          <div className="mt-2 max-h-60 space-y-2 overflow-y-auto">
            {savedQuotes.length === 0 ? (
              <p className="py-6 text-center text-xs text-slate-400">
                No quotes exported yet. Download a PDF or share via wa.me.
              </p>
            ) : (
              savedQuotes
                .slice()
                .reverse()
                .map((q) => (
                  <div
                    key={q.id}
                    className="flex items-center justify-between rounded-lg border border-slate-100 bg-slate-50 px-2.5 py-2 text-xs"
                  >
                    <div>
                      <div className="font-semibold text-slate-900">
                        {q.quoteNumber} · {q.customerLabel}
                      </div>
                      <div className="text-[11px] text-slate-500">
                        {q.linesSnapshot.length} line(s) · 30% adv{' '}
                        {formatINR(q.advance30, 0)}
                      </div>
                    </div>
                    <div className="font-bold text-slate-900">
                      {formatINR(q.grandTotal, 0)}
                    </div>
                  </div>
                ))
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
