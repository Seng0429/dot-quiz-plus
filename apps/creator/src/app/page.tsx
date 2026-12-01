import { StoreProvider } from '@/store/StoreProvider';
import { CreatorPage } from '@/views/CreatorPage';

/** Where the game host runs. Set NEXT_PUBLIC_HOST_URL when it is not on this computer's port 3001. */
const HOST_URL = process.env.NEXT_PUBLIC_HOST_URL || 'http://localhost:3001';

export default function Page() {
  return (
    <StoreProvider>
      <CreatorPage hostUrl={HOST_URL} />
    </StoreProvider>
  );
}
