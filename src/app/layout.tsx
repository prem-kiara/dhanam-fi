import './globals.css';
import type { Metadata, Viewport } from 'next';
import { Providers } from '@/components/providers';

export const metadata: Metadata = {
  title: 'Dhanam FI · Field Inspection & Credit Analysis',
  description:
    'Field Inspection and LAP Credit Analysis platform for Dhanam Investment and Finance Private Limited.',
  manifest: '/manifest.webmanifest',
  applicationName: 'Dhanam FI',
  icons: {
    icon: [
      { url: '/icons/logo-dhanam.png', type: 'image/png' },
      { url: '/icons/favicon.svg', type: 'image/svg+xml' },
    ],
    apple: '/icons/logo-dhanam.png',
  },
};

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  themeColor: '#000000',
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
