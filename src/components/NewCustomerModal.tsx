'use client';

import React, { useEffect, useRef, useState } from 'react';
import { UserPlus, X } from 'lucide-react';
import { CustomerProfile } from '@/data/customers';

interface NewCustomerModalProps {
  open: boolean;
  onClose: () => void;
  onSave: (customer: CustomerProfile) => void;
}

const STATE_CODE_NAMES: Record<string, string> = {
  '33': 'Tamil Nadu',
  '29': 'Karnataka',
  '32': 'Kerala',
  '37': 'Andhra Pradesh',
  '36': 'Telangana',
  '27': 'Maharashtra',
};

export function inferStateFromGstin(gstin: string): { code: string; stateName: string } {
  const trimmed = gstin.trim().toUpperCase();
  const code = /^\d{2}/.test(trimmed) ? trimmed.slice(0, 2) : '33';
  return {
    code,
    stateName: STATE_CODE_NAMES[code] ?? `State ${code}`,
  };
}

export default function NewCustomerModal({
  open,
  onClose,
  onSave,
}: NewCustomerModalProps) {
  const [name, setName] = useState('');
  const [area, setArea] = useState('');
  const [phone, setPhone] = useState('');
  const [gstin, setGstin] = useState('');
  const [project, setProject] = useState('');
  const [error, setError] = useState<string | null>(null);
  const nameRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!open) return;
    setError(null);
    const t = window.setTimeout(() => nameRef.current?.focus(), 0);
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    document.addEventListener('keydown', onKey);
    return () => {
      window.clearTimeout(t);
      document.removeEventListener('keydown', onKey);
    };
  }, [open, onClose]);

  if (!open) return null;

  const { code, stateName } = inferStateFromGstin(gstin);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) {
      setError('Customer name is required.');
      return;
    }
    const cleanName = name.trim();
    const cleanArea = area.trim() || 'Chennai';
    const cleanProject = project.trim() || 'General Quote';
    const newCustomer: CustomerProfile = {
      id: `cust-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
      name: cleanName,
      area: cleanArea,
      project: cleanProject,
      aliases: [cleanName.toLowerCase(), `${cleanName.toLowerCase()} ${cleanArea.toLowerCase()}`],
      phone: phone.trim() || undefined,
      gstin: gstin.trim() ? gstin.trim().toUpperCase() : undefined,
      state: stateName,
      udhaar: 0,
    };
    onSave(newCustomer);
    setName('');
    setArea('');
    setPhone('');
    setGstin('');
    setProject('');
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4 backdrop-blur-sm"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="new-customer-title"
        className="w-full max-w-md rounded-2xl border border-white/85 bg-white/95 p-5 text-slate-900 shadow-2xl"
      >
        <div className="flex items-center justify-between border-b border-slate-200 pb-3">
          <div className="flex items-center gap-2">
            <UserPlus className="h-4 w-4 text-blue-600" />
            <h2 id="new-customer-title" className="text-sm font-bold">
              New Customer
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close new customer modal"
            className="rounded-lg p-1 text-slate-500 hover:bg-slate-100"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="mt-4 space-y-3 text-xs">
          <div>
            <label htmlFor="nc-name" className="block font-semibold text-slate-800 mb-1">
              Name *
            </label>
            <input
              ref={nameRef}
              id="nc-name"
              type="text"
              required
              value={name}
              onChange={(e) => {
                setName(e.target.value);
                if (error) setError(null);
              }}
              placeholder="e.g. Meena Electricals"
              className="w-full rounded-lg border border-slate-300 px-3 py-2 focus:border-blue-500 focus:outline-none"
            />
          </div>

          <div className="grid grid-cols-2 gap-2.5">
            <div>
              <label htmlFor="nc-area" className="block font-semibold text-slate-800 mb-1">
                Area / City
              </label>
              <input
                id="nc-area"
                type="text"
                value={area}
                onChange={(e) => setArea(e.target.value)}
                placeholder="e.g. Avadi, Chennai"
                className="w-full rounded-lg border border-slate-300 px-3 py-2 focus:border-blue-500 focus:outline-none"
              />
            </div>
            <div>
              <label htmlFor="nc-phone" className="block font-semibold text-slate-800 mb-1">
                Phone
              </label>
              <input
                id="nc-phone"
                type="tel"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="9840011223"
                className="w-full rounded-lg border border-slate-300 px-3 py-2 focus:border-blue-500 focus:outline-none"
              />
            </div>
          </div>

          <div>
            <div className="flex items-center justify-between mb-1">
              <label htmlFor="nc-gstin" className="font-semibold text-slate-800">
                GSTIN (optional)
              </label>
              <span className="text-[11px] text-slate-500">
                State: {stateName} ({code})
              </span>
            </div>
            <input
              id="nc-gstin"
              type="text"
              value={gstin}
              onChange={(e) => setGstin(e.target.value)}
              placeholder="33ABCDE1234F1Z5 (default state 33)"
              className="w-full rounded-lg border border-slate-300 px-3 py-2 uppercase focus:border-blue-500 focus:outline-none"
            />
          </div>

          <div>
            <label htmlFor="nc-project" className="block font-semibold text-slate-800 mb-1">
              Project / Note
            </label>
            <input
              id="nc-project"
              type="text"
              value={project}
              onChange={(e) => setProject(e.target.value)}
              placeholder="e.g. 3kW Solar / CCTV"
              className="w-full rounded-lg border border-slate-300 px-3 py-2 focus:border-blue-500 focus:outline-none"
            />
          </div>

          {error && <p className="text-rose-700 font-semibold">{error}</p>}

          <div className="flex justify-end gap-2 border-t border-slate-200 pt-3">
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg border border-slate-300 px-3 py-1.5 font-semibold text-slate-700 hover:bg-slate-50"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="rounded-lg bg-blue-600 px-4 py-1.5 font-semibold text-white hover:bg-blue-700"
            >
              Save Customer
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
