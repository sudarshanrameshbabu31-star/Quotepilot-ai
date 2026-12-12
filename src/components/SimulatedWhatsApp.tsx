'use client';

/**
 * SimulatedWhatsApp.tsx
 *
 * Side-by-side Owner / "Customer's phone (simulated)" view.
 * Label: "Simulated — no real WhatsApp messages sent."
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
      className={`inline-flex items-center rounded-full border px-2 py-0.5 text-[11px] font-semibold ${DEAL_STATUS_COLOR[status]}`}
    >
      {DEAL_STATUS_LABEL[status]}
    </span>
  );
}

function TimeLabel({ ts }: { ts: string }) {
  const d = new Date(ts);
  return (
    <span className="text-[10px] text-[#708096] ml-1 tabular-nums">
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
    <div className="rounded-xl border border-[#B4DFC9] bg-[#F2FBF6] p-3 max-w-[260px]">
      <div className="flex items-center gap-1.5 mb-1.5">
        <MessageCircle className="h-3.5 w-3.5 text-[#0D7A49]" />
        <span className="text-xs font-bold text-[#085A35]">Quote Ready</span>
      </div>
      <p className="text-xs text-[#0E1A2B] font-semibold mb-0.5">{payload.customerName}</p>
      <p className="text-[11px] text-[#4B5B70] mb-2 leading-snug">{payload.scope}</p>
      <div className="flex items-center justify-between mb-1 tabular-nums">
        <span className="text-xs text-[#4B5B70]">Total</span>
        <span className="text-sm font-bold text-[#0E1A2B]">{formatINR(payload.grandTotal, 0)}</span>
      </div>
      {payload.showQr ? (
        <>
          <div className="flex items-center justify-between mb-2.5 tabular-nums">
            <span className="text-xs text-[#4B5B70]">{payload.paymentLabel}</span>
            <span className="text-xs font-bold text-[#085A35]">{formatINR(payload.qrAmount, 0)}</span>
          </div>

          {/* UPI QR summary */}
          <div className="flex items-center gap-2 rounded-lg bg-white border border-[#DDE3EC] px-2 py-1.5 mb-2.5">
            <div className="h-10 w-10 shrink-0 flex items-center justify-center rounded bg-[#F3F5F8] text-[8px] font-medium text-[#4B5B70] text-center leading-tight">
              UPI QR
              <br />
              (demo)
            </div>
            <div className="text-[10px] text-[#4B5B70] leading-tight">
              <div className="font-semibold text-[#0E1A2B]">{DEMO_COMPANY.upiName}</div>
              <div>{DEMO_COMPANY.upiVpa}</div>
              <div className="text-[#8A4D00]">Payment not auto-confirmed in this MVP</div>
            </div>
          </div>
        </>
      ) : (
        <div className="mb-2.5 rounded-lg bg-white border border-[#DDE3EC] px-2 py-1.5 text-[10px] font-medium text-[#4B5B70]">
          {payload.paymentLabel}
        </div>
      )}

      {accepted ? (
        <div className="flex items-center gap-1.5 rounded-lg bg-[#E8F7F0] px-3 py-1.5 text-xs font-semibold text-[#085A35]">
          <CheckCheck className="h-3.5 w-3.5" /> Accepted
        </div>
      ) : rejected ? (
        <div className="flex items-center gap-1.5 rounded-lg bg-[#FDECEC] px-3 py-1.5 text-xs font-semibold text-[#9E1C1C]">
          <X className="h-3.5 w-3.5" /> Rejected
        </div>
      ) : (
        <div className="flex gap-2">
          <button
            type="button"
            onClick={onAccept}
            className="flex-1 rounded-lg bg-[#0D7A49] py-1.5 text-xs font-bold text-white transition hover:bg-[#085A35]"
          >
            Accept ✓
          </button>
          <button
            type="button"
            onClick={onReject}
            className="flex-1 rounded-lg border border-[#F5B7B7] bg-[#FDECEC] py-1.5 text-xs font-bold text-[#9E1C1C] transition hover:bg-[#FAD6D6]"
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
      <section className="glass-panel rounded-2xl p-6 text-center text-[#4B5B70] text-xs">
        <Smartphone className="mx-auto h-8 w-8 mb-2 text-[#94A3B8]" />
        <p className="font-semibold text-[#0E1A2B] mb-1">Customer&apos;s phone (simulated)</p>
        <p>No active deal yet. Build a quote, then click <strong>Generate Quote</strong>.</p>
      </section>
    );
  }

  return (
    <section className="rounded-2xl border-2 border-[#0E1A2B]/85 bg-white/85 backdrop-blur-xl shadow-[0_14px_36px_rgba(14,26,43,0.14)] overflow-hidden">
      {/* Simulated WhatsApp Phone Header */}
      <div className="bg-[#075E54] px-3.5 py-2.5 text-white">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <div className="flex h-7 w-7 items-center justify-center rounded-full bg-white/15">
              <Phone className="h-3.5 w-3.5 text-white" />
            </div>
            <div>
              <div className="text-xs font-bold leading-tight">
                Customer&apos;s phone (simulated)
              </div>
              <div className="text-[10px] text-emerald-100 leading-tight">
                {deal.customer.name} · {deal.customer.area}
              </div>
            </div>
          </div>
          <StatusPill status={deal.status} />
        </div>
        <div className="mt-2 rounded-md bg-black/20 px-2.5 py-1 text-[10px] font-medium text-amber-100">
          Simulated — no real WhatsApp messages sent
        </div>
      </div>

      {/* Chat Thread */}
      <div className="thin-scroll flex flex-col h-72 overflow-y-auto px-3.5 py-3 gap-2.5 bg-[#EFEAE2]">
        {messages.length === 0 && (
          <div className="mx-auto my-auto rounded-xl bg-white/80 px-3.5 py-2.5 text-center text-xs text-[#4B5B70]">
            {deal.status === 'QUOTED' || deal.status === 'ACCEPTED'
              ? 'Quote sent. Waiting for customer reply…'
              : 'Tap Confirm & Send to deliver the quote card here.'}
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
                className={`max-w-[85%] rounded-xl px-3 py-2 shadow-sm ${
                  isOwner
                    ? 'bg-[#D9FDD3] text-[#0E1A2B] rounded-br-none'
                    : 'bg-white text-[#0E1A2B] rounded-bl-none'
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
                  <CheckCheck className="inline h-3 w-3 text-[#2563EB] ml-1" />
                )}
              </div>
            </div>
          );
        })}
        <div ref={bottomRef} />
      </div>

      {/* Customer Reply Input */}
      {sentPayload && !cardAccepted && !cardRejected && (
        <div className="border-t border-[#E2E8F0] bg-[#F7F9FB] px-3 py-2.5">
          <p className="text-[11px] font-medium text-[#4B5B70] mb-1.5">
            Simulate customer reply:
          </p>
          <div className="flex gap-2">
            <input
              type="text"
              value={inputText}
              onChange={(e) => setInputText(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && handleSendCustomer()}
              placeholder='Type "yes" or any reply…'
              className="flex-1 rounded-lg border border-slate-200/90 bg-white/85 px-3 py-1.5 text-xs focus:border-blue-500 focus:outline-none"
            />
            <button
              type="button"
              aria-label="Send simulated customer reply"
              onClick={handleSendCustomer}
              disabled={!inputText.trim()}
              className="rounded-lg bg-[#0D7A49] px-3 py-1.5 text-white transition hover:bg-[#085A35] disabled:opacity-40"
            >
              <Send className="h-3.5 w-3.5" />
            </button>
          </div>
          <div className="flex flex-wrap gap-1.5 mt-2">
            {['Yes, confirmed', 'ok sari', 'haan', 'Need a discount'].map((q) => (
              <button
                key={q}
                type="button"
                onClick={() => setInputText(q)}
                className="rounded-full border border-[#D4DCE6] bg-white px-2.5 py-0.5 text-[11px] text-[#4B5B70] hover:bg-[#EDF1F7] hover:text-[#0E1A2B]"
              >
                {q}
              </button>
            ))}
          </div>
        </div>
      )}
    </section>
  );
}
