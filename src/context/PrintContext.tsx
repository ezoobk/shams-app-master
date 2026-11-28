import React, { createContext, useCallback, useContext, useState } from 'react';
import { computeNextPrintSessionState, type PrintSessionState } from '../components/print/printControlsHelpers';
import type { PrintData, PrintLayoutMode } from '../types';

interface PrintContextType {
  printData: PrintData | null;
  setPrintData: React.Dispatch<React.SetStateAction<PrintData | null>>;
  openPrintPreview: React.Dispatch<React.SetStateAction<PrintData | null>>;
  printMode: PrintLayoutMode;
  setPrintMode: React.Dispatch<React.SetStateAction<PrintLayoutMode>>;
  thermalNotice: string | null;
  setThermalNotice: React.Dispatch<React.SetStateAction<string | null>>;
  includeStampAndSignature: boolean;
  setIncludeStampAndSignature: React.Dispatch<React.SetStateAction<boolean>>;
}

const PrintContext = createContext<PrintContextType | undefined>(undefined);

export const PrintProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [session, setSession] = useState<PrintSessionState>({
    printData: null,
    printMode: 'a4',
    thermalNotice: null,
    includeStampAndSignature: true,
  });

  const setPrintData: React.Dispatch<React.SetStateAction<PrintData | null>> = useCallback((action) => {
    setSession((prev) => computeNextPrintSessionState(prev, action));
  }, []);

  const setPrintMode: React.Dispatch<React.SetStateAction<PrintLayoutMode>> = useCallback((action) => {
    setSession((prev) => ({
      ...prev,
      printMode: typeof action === 'function' ? action(prev.printMode) : action,
    }));
  }, []);

  const setThermalNotice: React.Dispatch<React.SetStateAction<string | null>> = useCallback((action) => {
    setSession((prev) => ({
      ...prev,
      thermalNotice: typeof action === 'function' ? action(prev.thermalNotice) : action,
    }));
  }, []);

  const setIncludeStampAndSignature: React.Dispatch<React.SetStateAction<boolean>> = useCallback((action) => {
    setSession((prev) => ({
      ...prev,
      includeStampAndSignature:
        typeof action === 'function' ? action(prev.includeStampAndSignature) : action,
    }));
  }, []);

  return (
    <PrintContext.Provider
      value={{
        printData: session.printData,
        setPrintData,
        openPrintPreview: setPrintData,
        printMode: session.printMode,
        setPrintMode,
        thermalNotice: session.thermalNotice,
        setThermalNotice,
        includeStampAndSignature: session.includeStampAndSignature,
        setIncludeStampAndSignature,
      }}
    >
      {children}
    </PrintContext.Provider>
  );
};

// oxlint-disable-next-line react/only-export-components
export const usePrint = () => {
  const context = useContext(PrintContext);
  if (context === undefined) {
    throw new Error('usePrint must be used within a PrintProvider');
  }
  return context;
};
