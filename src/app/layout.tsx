import './globals.css';
import type { Metadata, Viewport } from 'next';
import { Providers } from '@/components/providers';

export const metadata: Metadata = {
  title: 'Dhanam FI · Field Inspection & Credit Analysis',
  description:
    'Field Inspection and LAP Credit Analysis platform for Dhanam Investment and Finance Private Limited.',
  manifest: '/manifest.webmanifest',
  applicationName: 'Dhanam FI',
  icons: { icon: '/icons/favicon.svg' },
};

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  themeColor: '#0B2545',
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>
        <Providers>{children}</Providers>
      </body>
    </html>
  );
}
