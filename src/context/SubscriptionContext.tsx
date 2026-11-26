import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { isAuthenticated } from '../api/client';
import {
  fetchPlansCatalog,
  fetchSubscriptionStatus,
  type PlanCatalogItem,
  type TenantSubscriptionStatus,
} from '../api/subscriptionApi';

interface SubscriptionContextValue {
  subscription: TenantSubscriptionStatus | null;
  plans: PlanCatalogItem[];
  isLoading: boolean;
  hasFeature: (featureKey: string) => boolean;
  isReadOnly: boolean;
  refreshSubscription: () => Promise<void>;
}

const SubscriptionContext = createContext<SubscriptionContextValue | undefined>(undefined);

export const SubscriptionProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [subscription, setSubscription] = useState<TenantSubscriptionStatus | null>(null);
  const [plans, setPlans] = useState<PlanCatalogItem[]>([]);
  const [isLoading, setIsLoading] = useState<boolean>(true);

  const refreshSubscription = useCallback(async () => {
    if (!isAuthenticated()) {
      setSubscription(null);
      setIsLoading(false);
      return;
    }

    const [statusRes, plansRes] = await Promise.all([
      fetchSubscriptionStatus(),
      fetchPlansCatalog(),
    ]);

    if (statusRes.success) {
      setSubscription(statusRes.data ?? null);
    }
    if (plansRes.success && Array.isArray(plansRes.data)) {
      setPlans(plansRes.data);
    }
    setIsLoading(false);
  }, []);

  useEffect(() => {
    void refreshSubscription();

    const handleAuth = () => {
      void refreshSubscription();
    };
    const handleDbCommitted = (e: Event) => {
      const table = (e as CustomEvent<string>).detail;
      if (table === 'users') {
        void refreshSubscription();
      }
    };

    window.addEventListener('shams-auth-changed', handleAuth);
    window.addEventListener('shams-db-committed', handleDbCommitted);
    return () => {
      window.removeEventListener('shams-auth-changed', handleAuth);
      window.removeEventListener('shams-db-committed', handleDbCommitted);
    };
  }, [refreshSubscription]);

  const hasFeature = useCallback(
    (featureKey: string): boolean => {
      if (!subscription) return false;
      return subscription.features.includes(featureKey);
    },
    [subscription]
  );

  const isReadOnly = Boolean(subscription?.isReadOnly);

  return (
    <SubscriptionContext.Provider
      value={{
        subscription,
        plans,
        isLoading,
        hasFeature,
        isReadOnly,
        refreshSubscription,
      }}
    >
      {children}
    </SubscriptionContext.Provider>
  );
};

export const useSubscription = (): SubscriptionContextValue => {
  const ctx = useContext(SubscriptionContext);
  if (!ctx) {
    return {
      subscription: null,
      plans: [],
      isLoading: false,
      hasFeature: () => true,
      isReadOnly: false,
      refreshSubscription: async () => undefined,
    };
  }
  return ctx;
};
