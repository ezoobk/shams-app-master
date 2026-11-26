import { useState, useEffect } from 'react';
import {
  getMigrationStatus,
  checkServerHealth,
  setupRealtimeSync,
  isAuthenticated,
} from '../api/client';

export interface UseRealtimeSyncReturn {
  serverOnline: boolean | null;
  setServerOnline: React.Dispatch<React.SetStateAction<boolean | null>>;
  migrationToast: boolean;
  setMigrationToast: React.Dispatch<React.SetStateAction<boolean>>;
  syncErrorMessage: string | null;
  setSyncErrorMessage: React.Dispatch<React.SetStateAction<string | null>>;
  retryConnection: () => Promise<void>;
}

export function useRealtimeSync(): UseRealtimeSyncReturn {
  const [migrationToast, setMigrationToast] = useState(false);
  const [serverOnline, setServerOnline] = useState<boolean | null>(null);
  const [syncErrorMessage, setSyncErrorMessage] = useState<string | null>(null);

  const retryConnection = async () => {
    const ok = await checkServerHealth();
    setServerOnline(ok);
  };

  useEffect(() => {
    getMigrationStatus().then((status) => {
      if (status) {
        setMigrationToast(true);
        setTimeout(() => setMigrationToast(false), 10000);
      }
    });

    const handleConnStatus = (e: Event) => {
      const customEvent = e as CustomEvent<{ online?: boolean }>;
      if (typeof customEvent.detail?.online === 'boolean') {
        setServerOnline(customEvent.detail.online);
      }
    };

    const handleSyncFailed = (e: Event) => {
      const customEvent = e as CustomEvent<{ error?: string }>;
      setSyncErrorMessage(
        customEvent.detail?.error || 'فشل مزامنة البيانات مع الخادم الرئيسي وتم التراجع عن العملية محلياً.'
      );
      setTimeout(() => setSyncErrorMessage(null), 7000);
    };

    let cleanupSync: (() => void) | undefined;
    const syncChannelWithAuth = () => {
      if (cleanupSync) {
        cleanupSync();
        cleanupSync = undefined;
      }
      if (isAuthenticated()) {
        cleanupSync = setupRealtimeSync();
      }
    };

    window.addEventListener('shams-connection-status', handleConnStatus);
    window.addEventListener('shams-sync-failed', handleSyncFailed);
    window.addEventListener('shams-auth-changed', syncChannelWithAuth);

    checkServerHealth().then((online) => setServerOnline(online));
    const intervalId = setInterval(async () => {
      const online = await checkServerHealth();
      setServerOnline(online);
    }, 15000);

    // Open SSE channel ONLY after authentication (zero unauthenticated GET /api/events calls)
    syncChannelWithAuth();

    return () => {
      window.removeEventListener('shams-connection-status', handleConnStatus);
      window.removeEventListener('shams-sync-failed', handleSyncFailed);
      window.removeEventListener('shams-auth-changed', syncChannelWithAuth);
      clearInterval(intervalId);
      if (cleanupSync) cleanupSync();
    };
  }, []);

  return {
    serverOnline,
    setServerOnline,
    migrationToast,
    setMigrationToast,
    syncErrorMessage,
    setSyncErrorMessage,
    retryConnection,
  };
}
