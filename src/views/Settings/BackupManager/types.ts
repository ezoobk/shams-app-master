import type {
  BackupConfig,
  BackupDestination,
  BackupItem,
  GoogleDriveCloudConfig,
} from '../../../api/client';
import type { ResponsiveViewMode } from '../../../hooks/useResponsiveViewMode';

export type {
  BackupConfig,
  BackupDestination,
  BackupItem,
  GoogleDriveCloudConfig,
  ResponsiveViewMode,
};

export interface BackupStatusMessage {
  type: 'success' | 'error';
  text: string;
}

export interface BackupTestResult {
  success: boolean;
  text: string;
}

export const DEFAULT_GDRIVE_CONFIG: GoogleDriveCloudConfig = {
  enabled: false,
  folderId: '',
  serviceAccountEmail: '',
  serviceAccountKey: '',
};

export const DEFAULT_BACKUP_CONFIG: BackupConfig = {
  autoBackupEnabled: true,
  time1: '12:00',
  time2: '18:00',
  maxBackupsToKeep: 60,
  destinations: [],
  googleDriveCloud: { ...DEFAULT_GDRIVE_CONFIG },
};
