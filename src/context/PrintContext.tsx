import React, { createContext, useCallback, useContext, useState } from 'react';

import type { PrintData, PrintLayoutMode } from '../types';

interface PrintContextType {
  printData: PrintData | null;
  setPrintData: React.Dispatch<React.SetStateAction<PrintData | null>>;
  printMode: PrintLayoutMode;
  setPrintMode: React.Dispatch<React.SetStateAction<PrintLayoutMode>>;
  thermalNotice: string | null;
  setThermalNotice: React.Dispatch<React.SetStateAction<string | null>>;
}

const PrintContext = createContext<PrintContextType | undefined>(undefined);

export const PrintProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [printData, setRawPrintData] = useState<PrintData | null>(null);
  const [printMode, setPrintMode] = useState<PrintLayoutMode>('a4');
  const [thermalNotice, setThermalNotice] = useState<string | null>(null);

  const setPrintData: React.Dispatch<React.SetStateAction<PrintData | null>> = useCallback((action) => {
    setRawPrintData((prev) => {
      const next = typeof action === 'function' ? action(prev) : action;
      setThermalNotice(null);
      if (!next) {
        setPrintMode('a4');
        return null;
      }
      if (next.type.includes('INVOICE') && next.printMode === 'thermal_80mm') {
        setPrintMode('thermal_80mm');
      } else {
        setPrintMode('a4');
      }
      return next;
    });
  }, []);

  return (
    <PrintContext.Provider
      value={{
        printData,
        setPrintData,
        printMode,
        setPrintMode,
        thermalNotice,
        setThermalNotice,
      }}
    >
      {children}
    </PrintContext.Provider>
  );
};

export const usePrint = () => {
  const context = useContext(PrintContext);
  if (context === undefined) {
    throw new Error('usePrint must be used within a PrintProvider');
  }
  return context;
};
