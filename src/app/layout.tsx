import type { Metadata } from 'next';
import './globals.css';
import CursorAura from '@/components/ui/CursorAura';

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
      <head>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="anonymous" />
        <link
          href="https://fonts.googleapis.com/css2?family=Noto+Sans+Devanagari:wght@400;500;600;700&family=Noto+Sans+Tamil:wght@400;500;600;700&family=Plus+Jakarta+Sans:wght@400;500;600;700;800&display=swap"
          rel="stylesheet"
        />
      </head>
      <body
        suppressHydrationWarning
        className="min-h-screen text-slate-900 antialiased selection:bg-blue-200/70 selection:text-slate-900"
      >
        <CursorAura />
        <div className="relative z-[1] min-h-screen">{children}</div>
      </body>
    </html>
  );
}
