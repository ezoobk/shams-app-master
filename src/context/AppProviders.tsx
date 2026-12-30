import React from 'react';
import { SettingsProvider } from './SettingsContext';
import { CustomersProvider } from './CustomersContext';
import { SuppliersProvider } from './SuppliersContext';
import { PurchasesProvider } from './PurchasesContext';
import { DriversProvider } from './DriversContext';
import { PrintProvider } from './PrintContext';
import { LettersProvider } from './LettersContext';
import { ShippingOrdersProvider } from './ShippingOrdersContext';
import { MaterialsProvider } from './MaterialsContext';
import { InventoryProvider } from './InventoryContext';
import { EstimatesProvider } from './EstimatesContext';
import { WorkOrdersProvider } from './WorkOrdersContext';
import { InvoicesProvider } from './InvoicesContext';
import { AuthProvider, useAuth } from './AuthContext';
import { I18nProvider } from './I18nContext';
import { ToastProvider } from './ToastContext';
import { ConfirmProvider } from './ConfirmContext';
import { AuditLogProvider } from './AuditLogContext';
import { HRProvider } from './HRContext';
import { SubscriptionProvider } from './SubscriptionContext';
import { NavigationProvider } from './NavigationContext';
import { PublicEntry } from '../views/Landing/PublicEntry';
import { StandalonePageGate } from '../views/Public/StandalonePageGate';

const AuthenticatedProviders: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  return (
    <SubscriptionProvider>
      <NavigationProvider>
        <AuditLogProvider>
          <PrintProvider>
            <SettingsProvider>
              <CustomersProvider>
                <SuppliersProvider>
                  <PurchasesProvider>
                    <DriversProvider>
                      <LettersProvider>
                        <ShippingOrdersProvider>
                          <MaterialsProvider>
                           <InventoryProvider>
                            <EstimatesProvider>
                              <WorkOrdersProvider>
                                <InvoicesProvider>
                                  <HRProvider>{children}</HRProvider>
                                </InvoicesProvider>
                              </WorkOrdersProvider>
                            </EstimatesProvider>
                           </InventoryProvider>
                          </MaterialsProvider>
                        </ShippingOrdersProvider>
                      </LettersProvider>
                    </DriversProvider>
                  </PurchasesProvider>
                </SuppliersProvider>
              </CustomersProvider>
            </SettingsProvider>
          </PrintProvider>
        </AuditLogProvider>
      </NavigationProvider>
    </SubscriptionProvider>
  );
};

const AuthGate: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { isAuthenticated, isInitializing } = useAuth();

  if (isInitializing) {
    return (
      <div className="min-h-screen bg-surface-app flex items-center justify-center p-4" dir="rtl">
        <div role="status" className="text-center">
          <div
            className="animate-spin inline-block w-8 h-8 border-4 border-brand-soft border-t-brand-primary rounded-full mb-4"
            aria-hidden="true"
          />
          <p className="text-ink-muted text-sm font-bold">جارٍ التحقق من الجلسة...</p>
        </div>
      </div>
    );
  }

  if (!isAuthenticated) {
    return <PublicEntry />;
  }

  return <AuthenticatedProviders>{children}</AuthenticatedProviders>;
};

export const AppProviders: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  return (
    <I18nProvider>
      <ToastProvider>
        <ConfirmProvider>
          <AuthProvider>
            <StandalonePageGate>
              <AuthGate>{children}</AuthGate>
            </StandalonePageGate>
          </AuthProvider>
        </ConfirmProvider>
      </ToastProvider>
    </I18nProvider>
  );
};
