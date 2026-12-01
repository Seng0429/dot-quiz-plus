import type { Metadata } from 'next';
import type { ReactNode } from 'react';
import '@/styles/global.scss';

export const metadata: Metadata = {
  title: 'dotQuiz Host',
  description: 'Import a quiz and host a live game.',
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
