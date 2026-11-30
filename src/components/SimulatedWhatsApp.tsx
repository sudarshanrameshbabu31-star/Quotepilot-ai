'use client';

/**
 * SimulatedWhatsApp.tsx
 *
 * Side-by-side Owner / "Customer's phone (simulated)" view.
 * Label: "Simulated. No real WhatsApp messages are sent."
 * After Confirm, shows the quote summary, PDF card, UPI QR,
 * Accept / Reject buttons, and a customer text-reply input.
 */

import React, { useEffect, useRef, useState } from 'react';
import { CheckCheck, MessageCircle, Phone, Send, X, Smartphone } from 'lucide-react';
import { Deal, DealStatus, DEAL_STATUS_COLOR, DEAL_STATUS_LABEL } from '@/lib/deal';
import { formatINR } from '@/lib/marginEngine';
import { DEMO_COMPANY } from '@/data/catalog';
import { OutboundQuotePayload, isPositiveReply, getChannel } from '@/lib/channel';

interface ChatMessage {
  id: string;
  from: 'owner' | 'customer';
  text: string;
  ts: string;
  isCard?: boolean;
  cardPayload?: OutboundQuotePayload;
}

interface SimulatedWhatsAppProps {
  deal: Deal | null;
  sentPayload: OutboundQuotePayload | null;
  onCustomerAccepted: () => void;
  onCustomerRejected: () => void;
}

function StatusPill({ status }: { status: DealStatus }) {
  return (
    <span
      className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-semibold ${DEAL_STATUS_COLOR[status]}`}
    >
      {DEAL_STATUS_LABEL[status]}
    </span>
  );
}

function TimeLabel({ ts }: { ts: string }) {
  const d = new Date(ts);
  return (
    <span className="text-[10px] text-slate-400 ml-1">
      {d.getHours().toString().padStart(2, '0')}:{d.getMinutes().toString().padStart(2, '0')}
    </span>
  );
}

function QuoteCard({
  payload,
  onAccept,
  onReject,
  accepted,
  rejected,
}: {
  payload: OutboundQuotePayload;
  onAccept: () => void;
  onReject: () => void;
  accepted: boolean;
  rejected: boolean;
}) {
  return (
    <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-3 max-w-[260px] shadow-sm">
      <div className="flex items-center gap-1.5 mb-2">
        <MessageCircle className="h-3.5 w-3.5 text-emerald-700" />
        <span className="text-xs font-bold text-emerald-900">Quote Ready</span>
      </div>
      <p className="text-xs text-slate-700 font-semibold mb-0.5">{payload.customerName}</p>
      <p className="text-[11px] text-slate-500 mb-2 leading-snug">{payload.scope}</p>
      <div className="flex items-center justify-between mb-2">
        <span className="text-xs text-slate-700">Total</span>
        <span className="text-sm font-bold text-slate-900">{formatINR(payload.grandTotal, 0)}</span>
      </div>
      <div className="flex items-center justify-between mb-3">
        <span className="text-xs text-slate-500">30% Advance</span>
        <span className="text-xs font-semibold text-emerald-700">{formatINR(payload.advance30, 0)}</span>
      </div>

      {/* UPI QR placeholder */}
      <div className="flex items-center gap-2 rounded-lg bg-white border border-slate-200 px-2 py-1.5 mb-3">
        <div className="h-10 w-10 flex items-center justify-center rounded bg-slate-100 text-[8px] text-slate-500 text-center leading-tight">
          UPI QR<br />(demo)
        </div>
        <div className="text-[10px] text-slate-500 leading-tight">
          <div className="font-semibold text-slate-700">{DEMO_COMPANY.upiName}</div>
          <div>{DEMO_COMPANY.upiVpa}</div>
          <div className="text-amber-600">Payment not auto-confirmed in this MVP</div>
        </div>
      </div>

      {accepted ? (
        <div className="flex items-center gap-1.5 rounded-lg bg-emerald-100 px-3 py-1.5 text-xs font-semibold text-emerald-800">
          <CheckCheck className="h-3.5 w-3.5" /> Accepted
        </div>
      ) : rejected ? (
        <div className="flex items-center gap-1.5 rounded-lg bg-rose-100 px-3 py-1.5 text-xs font-semibold text-rose-800">
          <X className="h-3.5 w-3.5" /> Rejected
        </div>
      ) : (
        <div className="flex gap-2">
          <button
            onClick={onAccept}
            className="flex-1 rounded-lg bg-emerald-600 py-1.5 text-xs font-bold text-white hover:bg-emerald-700"
          >
            Accept ✓
          </button>
          <button
            onClick={onReject}
            className="flex-1 rounded-lg bg-rose-100 py-1.5 text-xs font-bold text-rose-700 hover:bg-rose-200"
          >
            Reject ✗
          </button>
        </div>
      )}
    </div>
  );
}

export default function SimulatedWhatsApp({
  deal,
  sentPayload,
  onCustomerAccepted,
  onCustomerRejected,
}: SimulatedWhatsAppProps) {
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [inputText, setInputText] = useState('');
  const [cardAccepted, setCardAccepted] = useState(false);
  const [cardRejected, setCardRejected] = useState(false);
  const bottomRef = useRef<HTMLDivElement>(null);

  // When a quote is confirmed & sent, add the quote card message
  useEffect(() => {
    if (!sentPayload) return;
    setCardAccepted(false);
    setCardRejected(false);
    setMessages([
      {
        id: `msg-${Date.now()}`,
        from: 'owner',
        text: sentPayload.summaryText,
        ts: new Date().toISOString(),
        isCard: true,
        cardPayload: sentPayload,
      },
    ]);
  }, [sentPayload]);

  // Listen for simulated channel replies
  useEffect(() => {
    const channel = getChannel();
    const unsub = channel.onCustomerReply((reply) => {
      if (!deal || reply.dealId !== deal.id) return;
      const isPositive = isPositiveReply(reply.text);
      setMessages((prev) => [
        ...prev,
        {
          id: `msg-${Date.now()}`,
          from: 'customer',
          text: reply.text,
          ts: reply.timestamp,
        },
      ]);
      if (isPositive) {
        onCustomerAccepted();
      }
    });
    return unsub;
  }, [deal, onCustomerAccepted]);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages]);

  const handleAcceptClick = () => {
    if (!deal) return;
    setCardAccepted(true);
    setMessages((prev) => [
      ...prev,
      {
        id: `msg-${Date.now()}`,
        from: 'customer',
        text: 'Yes, accepted!',
        ts: new Date().toISOString(),
      },
    ]);
    onCustomerAccepted();
  };

  const handleRejectClick = () => {
    if (!deal) return;
    setCardRejected(true);
    setMessages((prev) => [
      ...prev,
      {
        id: `msg-${Date.now()}`,
        from: 'customer',
        text: 'No, not interested.',
        ts: new Date().toISOString(),
      },
    ]);
    onCustomerRejected();
  };

  const handleSendCustomer = () => {
    if (!inputText.trim() || !deal) return;
    getChannel().simulateReply?.(deal.id, inputText.trim());
    setInputText('');
  };

  if (!deal) {
    return (
      <div className="rounded-xl border border-slate-200 bg-white p-6 text-center text-slate-500 text-sm">
        <Smartphone className="mx-auto h-8 w-8 mb-2 text-slate-300" />
        No active deal. Build a quote then click <strong>Generate Quote</strong>.
      </div>
    );
  }

  return (
    <div className="rounded-xl border border-slate-200 bg-white overflow-hidden">
      {/* Header */}
      <div className="flex items-center justify-between gap-2 border-b border-slate-200 bg-slate-50 px-4 py-2.5">
        <div className="flex items-center gap-2">
          <Phone className="h-4 w-4 text-slate-500" />
          <span className="text-sm font-semibold text-slate-800">
            Customer&apos;s phone (simulated)
          </span>
          <span className="text-[10px] rounded-full bg-amber-100 border border-amber-300 text-amber-800 px-2 py-0.5 font-semibold">
            Simulated — no real WhatsApp messages sent
          </span>
        </div>
        <StatusPill status={deal.status} />
      </div>

      {/* Chat area */}
      <div className="flex flex-col h-72 overflow-y-auto px-4 py-3 gap-3 bg-[#efeae2]">
        {messages.length === 0 && (
          <div className="text-center text-xs text-slate-500 mt-8">
            {deal.status === 'QUOTED' || deal.status === 'ACCEPTED'
              ? 'Quote sent. Waiting for customer reply...'
              : 'Confirm the quote to send it to the customer.'}
          </div>
        )}

        {messages.map((msg) => {
          const isOwner = msg.from === 'owner';
          return (
            <div
              key={msg.id}
              className={`flex ${isOwner ? 'justify-end' : 'justify-start'}`}
            >
              <div
                className={`max-w-[80%] rounded-xl px-3 py-2 shadow-sm ${
                  isOwner
                    ? 'bg-[#d9fdd3] text-slate-800 rounded-br-none'
                    : 'bg-white text-slate-800 rounded-bl-none'
                }`}
              >
                {msg.isCard && msg.cardPayload ? (
                  <QuoteCard
                    payload={msg.cardPayload}
                    onAccept={handleAcceptClick}
                    onReject={handleRejectClick}
                    accepted={cardAccepted}
                    rejected={cardRejected}
                  />
                ) : (
                  <p className="text-xs whitespace-pre-wrap leading-relaxed">{msg.text}</p>
                )}
                <TimeLabel ts={msg.ts} />
                {isOwner && (
                  <CheckCheck className="inline h-3 w-3 text-blue-500 ml-1" />
                )}
              </div>
            </div>
          );
        })}
        <div ref={bottomRef} />
      </div>

      {/* Customer reply input */}
      {sentPayload && !cardAccepted && !cardRejected && (
        <div className="border-t border-slate-200 bg-white px-3 py-2">
          <p className="text-[10px] text-slate-500 mb-1.5">
            Simulate customer reply:
          </p>
          <div className="flex gap-2">
            <input
              type="text"
              value={inputText}
              onChange={(e) => setInputText(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && handleSendCustomer()}
              placeholder='Type "yes" or any reply…'
              className="flex-1 rounded-lg border border-slate-300 bg-slate-50 px-3 py-1.5 text-xs focus:outline-none focus:ring-2 focus:ring-indigo-400"
            />
            <button
              onClick={handleSendCustomer}
              disabled={!inputText.trim()}
              className="rounded-lg bg-emerald-600 px-3 py-1.5 text-white hover:bg-emerald-700 disabled:opacity-40"
            >
              <Send className="h-3.5 w-3.5" />
            </button>
          </div>
          <div className="flex flex-wrap gap-1.5 mt-2">
            {['Yes, confirmed', 'ok sari', 'haan', 'Need a discount'].map((q) => (
              <button
                key={q}
                onClick={() => setInputText(q)}
                className="rounded-full bg-slate-100 border border-slate-300 px-2.5 py-0.5 text-[10px] text-slate-700 hover:bg-slate-200"
              >
                {q}
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
