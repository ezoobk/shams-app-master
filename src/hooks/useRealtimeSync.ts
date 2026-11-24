import { useState, useEffect } from 'react';
import { getMigrationStatus, checkServerHealth, setupRealtimeSync } from '../api/client';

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
    // Migration notification (first run after JSON -> SQLite migration)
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

    window.addEventListener('shams-connection-status', handleConnStatus);
    window.addEventListener('shams-sync-failed', handleSyncFailed);

    let intervalId: ReturnType<typeof setInterval> | undefined;
    let cleanupSync: (() => void) | undefined;

    // Check server connectivity once on mount and periodically every 15 seconds
    checkServerHealth().then((online) => setServerOnline(online));
    intervalId = setInterval(async () => {
      const online = await checkServerHealth();
      setServerOnline(online);
    }, 15000);

    cleanupSync = setupRealtimeSync();

    return () => {
      window.removeEventListener('shams-connection-status', handleConnStatus);
      window.removeEventListener('shams-sync-failed', handleSyncFailed);
      if (intervalId) clearInterval(intervalId);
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
