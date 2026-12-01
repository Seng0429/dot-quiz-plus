import type { Metadata } from 'next';
import { PlayerStoreProvider } from '@/playerStore/PlayerStoreProvider';
import { PlayPage } from '@/views/PlayPage';

export const metadata: Metadata = { title: 'Join a game · dotQuiz' };

export default async function Page({ searchParams }: { searchParams: Promise<{ pin?: string | string[] }> }) {
  const { pin } = await searchParams;
  const initialPin = typeof pin === 'string' ? pin.replace(/\D/g, '').slice(0, 6) : '';
  return (
    <PlayerStoreProvider>
      <PlayPage initialPin={initialPin} />
    </PlayerStoreProvider>
  );
}
