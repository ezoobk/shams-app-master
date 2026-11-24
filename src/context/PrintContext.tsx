import React, { createContext, useContext, useState } from 'react';

import type { PrintData } from '../types';

interface PrintContextType {
  printData: PrintData | null;
  setPrintData: React.Dispatch<React.SetStateAction<PrintData | null>>;
}

const PrintContext = createContext<PrintContextType | undefined>(undefined);

export const PrintProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [printData, setPrintData] = useState<PrintData | null>(null);

  return (
    <PrintContext.Provider value={{ printData, setPrintData }}>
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
