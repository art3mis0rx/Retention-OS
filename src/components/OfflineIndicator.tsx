import { WifiOff } from 'lucide-react';
import { useOnlineStatus } from '../hooks/useOnlineStatus';

export function OfflineIndicator() {
  const isOnline = useOnlineStatus();

  if (isOnline) return null;

  return (
    <div
      role="status"
      className="fixed bottom-4 left-4 z-50 liquid-glass-strong flex items-center gap-2 px-4 py-2.5 text-xs font-bold text-amber-800 dark:text-amber-200 ring-1 ring-amber-600/30 dark:ring-amber-400/35"
    >
      <WifiOff className="w-3.5 h-3.5 shrink-0 text-amber-700 dark:text-amber-300" />
      <span>Offline mode — Local Vault &amp; Drill available</span>
    </div>
  );
}
