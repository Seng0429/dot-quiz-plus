import { HostPage } from '@/views/HostPage';
import { StoreProvider } from '@/store/StoreProvider';

export default function Page() {
  return (
    <StoreProvider>
      <HostPage />
    </StoreProvider>
  );
}
