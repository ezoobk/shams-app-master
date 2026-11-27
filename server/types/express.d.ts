import type { PoolClient } from 'pg';
import type { TenantSubscriptionStatus } from '../services/subscriptionService';

export interface AuthenticatedUserPayload {
  id: string;
  uid?: string;
  username: string;
  displayName?: string;
  role: string;
  tenantId?: string | null;
  permissions?: Record<string, string[]>;
  purpose?: 'session' | '2fa_challenge';
  iat?: number;
  exp?: number;
}

export interface TenantContext {
  tenantId: string | null;
  isSuperAdmin: boolean;
  userId: string;
  role: string;
  client?: PoolClient;
}

declare global {
  namespace Express {
    interface Request {
      user?: AuthenticatedUserPayload;
      tenantContext?: TenantContext;
      tenantSubscription?: TenantSubscriptionStatus;
      dbTx?: PoolClient;
      agentKey?: string;
      agentDeviceId?: string;
      agentDeviceName?: string;
    }
  }
}

export {};
