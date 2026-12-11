export type ZkLinkFilter = 'all' | 'zk' | 'manual';

export interface EmployeesFilterState {
  searchQuery: string;
  selectedDept: string;
  selectedSalaryType: string;
  selectedZkLink: ZkLinkFilter;
}

export interface EmployeesStats {
  total: number;
  zkCount: number;
  manualCount: number;
  monthlyCount: number;
  dailyCount: number;
  totalSalaries: number;
}
