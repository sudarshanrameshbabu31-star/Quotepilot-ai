import type { Metadata } from 'next';
import './globals.css';

export const metadata: Metadata = {
  title: 'BolQuote AI — Speak the Quote',
  description:
    'Voice-first pre-sale quoting, job-costing, and margin-guard copilot for Indian contractors and B2B suppliers',
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en">
      <body className="min-h-screen bg-slate-50 text-slate-900 antialiased">
        {children}
      </body>
    </html>
  );
}
