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
      <head>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="anonymous" />
        <link
          href="https://fonts.googleapis.com/css2?family=Noto+Sans+Devanagari:wght@400;500;600;700&family=Noto+Sans+Tamil:wght@400;500;600;700&family=Plus+Jakarta+Sans:wght@400;500;600;700;800&display=swap"
          rel="stylesheet"
        />
      </head>
      <body className="min-h-screen text-[#0E1A2B] antialiased selection:bg-[#C5E4E7] selection:text-[#04282D]">
        {children}
      </body>
    </html>
  );
}
