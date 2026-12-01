export interface TransactionsFilterState {
  selectedMonth: string;
  filterType: string;
  filterEmployeeId: string;
  searchQuery: string;
}

export interface TransactionsStats {
  advances: number;
  deductions: number;
  bonuses: number;
  allowances: number;
}
