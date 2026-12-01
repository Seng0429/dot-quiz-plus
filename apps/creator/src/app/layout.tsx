import type { Metadata } from 'next';
import type { ReactNode } from 'react';
import '@/styles/global.scss';

export const metadata: Metadata = {
  title: 'dotQuiz Creator',
  description: 'Build a quiz and export it as a JSON file.',
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
