import { createContext, use, useState, type ReactNode } from 'react';

import { EMPTY_FILTERS, type LogFilters } from '@/lib/logFilter';

type FiltersContextValue = {
  filters: LogFilters;
  setFilters: (update: LogFilters | ((current: LogFilters) => LogFilters)) => void;
};

const FiltersContext = createContext<FiltersContextValue | null>(null);

/** Log list search and filters, shared by the list and the filter screen. Not persisted. */
export function FiltersProvider({ children }: { children: ReactNode }) {
  const [filters, setFilters] = useState<LogFilters>(EMPTY_FILTERS);
  return <FiltersContext value={{ filters, setFilters }}>{children}</FiltersContext>;
}

export function useFilters(): FiltersContextValue {
  const ctx = use(FiltersContext);
  if (!ctx) throw new Error('useFilters must be used inside <FiltersProvider>');
  return ctx;
}
