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
                            <EstimatesProvider>
                              <WorkOrdersProvider>
                                <InvoicesProvider>
                                  <HRProvider>
                                    {children}
                                  </HRProvider>
                                </InvoicesProvider>
                              </WorkOrdersProvider>
                            </EstimatesProvider>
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
      <div className="min-h-screen bg-slate-900 flex items-center justify-center p-4" dir="rtl">
        <div className="text-center text-white">
          <div className="animate-spin inline-block w-8 h-8 border-4 border-white border-t-transparent rounded-full mb-4" />
          <p className="text-slate-300 text-sm font-bold">جارٍ التحقق من الجلسة...</p>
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
            <AuthGate>
              {children}
            </AuthGate>
          </AuthProvider>
        </ConfirmProvider>
      </ToastProvider>
    </I18nProvider>
  );
};
