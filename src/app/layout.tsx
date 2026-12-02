import type { Metadata } from 'next';
import { Inter, JetBrains_Mono } from 'next/font/google';
import './globals.css';

const inter = Inter({
  variable: '--font-inter',
  subsets: ['latin', 'cyrillic'],
});

const jetbrainsMono = JetBrains_Mono({
  variable: '--font-mono',
  subsets: ['latin', 'cyrillic'],
});

export const metadata: Metadata = {
  title: 'AstroLens — Определитель объектов ночного неба',
  description:
    'Загрузите фотографию ночного неба, чтобы определить звёзды, созвездия, планеты, туманности и галактики в кадре.',
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="ru"
      className={`${inter.variable} ${jetbrainsMono.variable} h-full antialiased`}
      suppressHydrationWarning
    >
      <body className="min-h-full flex flex-col bg-[var(--astro-bg)] text-[var(--astro-text)] selection:bg-[var(--astro-accent)]/30">
        {children}
      </body>
    </html>
  );
}
