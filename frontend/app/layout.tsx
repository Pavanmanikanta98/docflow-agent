import type { Metadata } from 'next';
import localFont from 'next/font/local';
import './globals.css';
import { ThemeRegistry } from '@/components/ThemeRegistry';
import { Navbar } from '@/components/Navbar';

import { AppTour } from '@/components/AppTour';

// Fonts are files in this repo, not downloads. `next/font/google` fetched them
// from Google on every build, and one failed fetch failed the build (CI and
// Vercel). Archivo carries the page and Sometype Mono is only for text read out
// of a document. Both are variable fonts under the SIL Open Font License.
const archivo = localFont({
  variable: '--font-archivo',
  src: './font-archivo.woff2',
  weight: '100 900',
  declarations: [{ prop: 'font-stretch', value: '62% 125%' }],
  display: 'swap',
});

const sometypeMono = localFont({
  variable: '--font-sometype',
  src: './font-sometype-mono.woff2',
  weight: '400 700',
  display: 'swap',
  preload: false,
  adjustFontFallback: false,
});

export const metadata: Metadata = {
  title: 'DocFlow: data from documents, with receipts',
  description:
    'Turns invoices and contracts into data, and makes every value point to the line it came from. What cannot be traced waits for a person.',
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" suppressHydrationWarning>
      <body className={`${archivo.variable} ${sometypeMono.variable} flex min-h-screen flex-col antialiased`}>
        <ThemeRegistry>
          <AppTour>

            <Navbar />
            <main className="mx-auto w-full max-w-[84rem] flex-1 px-4 pb-20 sm:px-8">
              {children}
            </main>
          </AppTour>
        </ThemeRegistry>
      </body>
    </html>
  );
}
