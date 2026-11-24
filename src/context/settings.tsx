import { useSQLiteContext } from 'expo-sqlite';
import { createContext, use, useEffect, useState, type ReactNode } from 'react';

import { getSetting, setSetting } from '@/db/settings';
import type { UnitSystem } from '@/lib/units';

type SettingsContextValue = {
  units: UnitSystem;
  setUnits: (units: UnitSystem) => void;
};

const SettingsContext = createContext<SettingsContextValue | null>(null);

const UNITS_KEY = 'units';

export function SettingsProvider({ children }: { children: ReactNode }) {
  const db = useSQLiteContext();
  const [units, setUnitsState] = useState<UnitSystem>('imperial');

  useEffect(() => {
    getSetting(db, UNITS_KEY).then((v) => {
      if (v === 'metric' || v === 'imperial') setUnitsState(v);
    });
  }, [db]);

  const setUnits = (next: UnitSystem) => {
    setUnitsState(next);
    void setSetting(db, UNITS_KEY, next);
  };

  return <SettingsContext value={{ units, setUnits }}>{children}</SettingsContext>;
}

export function useSettings(): SettingsContextValue {
  const ctx = use(SettingsContext);
  if (!ctx) throw new Error('useSettings must be used inside <SettingsProvider>');
  return ctx;
}
