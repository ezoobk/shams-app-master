import React from 'react';
import { Download, Search } from 'lucide-react';
import type { ResponsiveViewMode } from '../../../../hooks/useResponsiveViewMode';
import { MonthlyReportViewModeToggle } from './MonthlyReportViewModeToggle';
import { Card } from '../../../../components/ui/Card';
import { Input } from '../../../../components/ui/Field';
import { Button } from '../../../../components/ui/Button';

interface MonthlyMatrixToolbarProps {
  searchQuery: string;
  setSearchQuery: (query: string) => void;
  onExportExcel: () => void;
  viewMode: ResponsiveViewMode;
  onViewModeChange: (mode: ResponsiveViewMode) => void;
}

/** Search, Excel export, and Table/Cards view switcher bar for MonthlyMatrix subview. */
export const MonthlyMatrixToolbar: React.FC<MonthlyMatrixToolbarProps> = ({
  searchQuery,
  setSearchQuery,
  onExportExcel,
  viewMode,
  onViewModeChange,
}) => (
  <Card className="flex flex-wrap items-center gap-2 !p-3">
    <div className="relative min-w-0 basis-full sm:basis-0 sm:flex-1">
      <Search
        className="pointer-events-none absolute start-3 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-muted"
        aria-hidden
      />
      <Input
        type="search"
        aria-label="بحث في الكشف الشهري"
        placeholder="بحث باسم الموظف أو القسم..."
        value={searchQuery}
        onChange={e => setSearchQuery(e.target.value)}
        className="ps-9"
      />
    </div>
    <Button variant="secondary" icon={Download} onClick={onExportExcel} title="تصدير الكشف الشهري إلى Excel">
      <span className="hidden sm:inline">تصدير </span>Excel
    </Button>
    <div className="ms-auto sm:ms-0">
      <MonthlyReportViewModeToggle viewMode={viewMode} onChange={onViewModeChange} />
    </div>
  </Card>
);
