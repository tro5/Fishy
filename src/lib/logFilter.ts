import type { LogRecord, TideStage, WaterType } from '@/db/types';

import { moonPhaseName, timeOfDay, type TimeOfDay } from './astro';
import { formatDate } from './format';

export type MoonBucket = 'new' | 'waxing' | 'full' | 'waning';
export type Period = 'all' | '7d' | '30d' | '90d' | '1y';

/** Within a group, any selected value matches (OR). Across groups, all must match (AND). */
export type LogFilters = {
  query: string;
  period: Period;
  caughtOnly: boolean;
  species: string[];
  spots: string[];
  waterTypes: WaterType[];
  tideStages: TideStage[];
  moon: MoonBucket[];
  timesOfDay: TimeOfDay[];
  styles: string[];
  /** Matches either the bait or the lure. */
  tackle: string[];
};

export const EMPTY_FILTERS: LogFilters = {
  query: '',
  period: 'all',
  caughtOnly: false,
  species: [],
  spots: [],
  waterTypes: [],
  tideStages: [],
  moon: [],
  timesOfDay: [],
  styles: [],
  tackle: [],
};

export const PERIODS: { value: Period; label: string; days: number | null }[] = [
  { value: 'all', label: 'All', days: null },
  { value: '7d', label: '7 days', days: 7 },
  { value: '30d', label: '30 days', days: 30 },
  { value: '90d', label: '90 days', days: 90 },
  { value: '1y', label: '1 year', days: 365 },
];

export const WATER_TYPE_LABELS: Record<WaterType, string> = {
  salt: 'Salt',
  brackish: 'Brackish',
  fresh: 'Fresh',
};

export const TIDE_LABELS: Record<TideStage, string> = { rising: 'Rising tide', falling: 'Falling tide' };

export const MOON_LABELS: Record<MoonBucket, string> = {
  new: '🌑 New moon',
  waxing: '🌓 Waxing',
  full: '🌕 Full moon',
  waning: '🌗 Waning',
};

export const TIMES_OF_DAY: TimeOfDay[] = ['Dawn', 'Morning', 'Midday', 'Afternoon', 'Dusk', 'Night'];

/**
 * Quarters of the lunar cycle centered on each main phase, so "new" and "full"
 * include about 3½ days either side — closer to how anglers talk about them.
 */
export function moonBucket(phase: number): MoonBucket {
  const p = ((phase % 1) + 1) % 1;
  if (p < 0.125 || p >= 0.875) return 'new';
  if (p < 0.375) return 'waxing';
  if (p < 0.625) return 'full';
  return 'waning';
}

export function logTimeOfDay(log: LogRecord): TimeOfDay {
  return timeOfDay(
    new Date(log.fished_at),
    log.sunrise_at ? new Date(log.sunrise_at) : null,
    log.sunset_at ? new Date(log.sunset_at) : null,
  );
}

const norm = (s: string) => s.trim().toLowerCase();

function inList(value: string | null, selected: string[]): boolean {
  if (selected.length === 0) return true;
  if (!value) return false;
  const v = norm(value);
  return selected.some((s) => norm(s) === v);
}

/** Everything the free-text search looks at, lowercased. */
function searchText(log: LogRecord, customText: string | undefined): string {
  return [
    log.species,
    log.location_name,
    log.location_description,
    log.notes,
    log.fishing_style,
    log.bait,
    log.lure,
    log.rig,
    log.tide_station_name,
    logTimeOfDay(log),
    log.moon_phase != null ? moonPhaseName(log.moon_phase) : null,
    formatDate(log.fished_at),
    customText,
  ]
    .filter(Boolean)
    .join('\n')
    .toLowerCase();
}

export function matchesFilters(
  log: LogRecord,
  f: LogFilters,
  customText?: string,
  now: Date = new Date(),
): boolean {
  const days = PERIODS.find((p) => p.value === f.period)?.days;
  if (days != null && new Date(log.fished_at).getTime() < now.getTime() - days * 86_400_000) {
    return false;
  }
  if (f.caughtOnly && !(log.catch_count != null && log.catch_count > 0)) return false;
  if (!inList(log.species, f.species)) return false;
  if (!inList(log.location_name, f.spots)) return false;
  if (!inList(log.fishing_style, f.styles)) return false;
  if (f.tackle.length > 0 && !inList(log.bait, f.tackle) && !inList(log.lure, f.tackle)) {
    return false;
  }
  if (f.waterTypes.length > 0 && (!log.water_type || !f.waterTypes.includes(log.water_type))) {
    return false;
  }
  if (f.tideStages.length > 0 && (!log.tide_stage || !f.tideStages.includes(log.tide_stage))) {
    return false;
  }
  if (f.moon.length > 0 && (log.moon_phase == null || !f.moon.includes(moonBucket(log.moon_phase)))) {
    return false;
  }
  if (f.timesOfDay.length > 0 && !f.timesOfDay.includes(logTimeOfDay(log))) return false;

  const words = norm(f.query).split(/\s+/).filter(Boolean);
  if (words.length > 0) {
    const text = searchText(log, customText);
    if (!words.every((w) => text.includes(w))) return false;
  }
  return true;
}

export function applyFilters(
  logs: LogRecord[],
  f: LogFilters,
  customText: Record<number, string> = {},
  now: Date = new Date(),
): LogRecord[] {
  return logs.filter((log) => matchesFilters(log, f, customText[log.id], now));
}

export type FilterOption = { value: string; count: number };

/** Distinct values with counts, most common first; case-insensitive, keeps the newest spelling. */
function distinct(values: (string | null)[]): FilterOption[] {
  const map = new Map<string, FilterOption>();
  for (const raw of values) {
    const v = raw?.trim();
    if (!v) continue;
    const key = v.toLowerCase();
    const cur = map.get(key);
    if (cur) cur.count += 1;
    else map.set(key, { value: v, count: 1 });
  }
  return [...map.values()].sort((a, b) => b.count - a.count || a.value.localeCompare(b.value));
}

/** Choices for the data-driven filter groups, from the user's own logs. */
export function filterOptions(logs: LogRecord[]) {
  return {
    species: distinct(logs.map((l) => l.species)),
    spots: distinct(logs.map((l) => l.location_name)),
    styles: distinct(logs.map((l) => l.fishing_style)),
    tackle: distinct(logs.flatMap((l) => [l.bait, l.lure])),
  };
}

type ListKey = Exclude<keyof LogFilters, 'query' | 'period' | 'caughtOnly'>;

export type ActiveFilter = { id: string; label: string; clear: (f: LogFilters) => LogFilters };

/** Each active filter value (excluding the search text), for removable chips. */
export function activeFilters(f: LogFilters): ActiveFilter[] {
  const out: ActiveFilter[] = [];
  if (f.period !== 'all') {
    const label = PERIODS.find((p) => p.value === f.period)?.label ?? f.period;
    out.push({ id: 'period', label: `Last ${label}`, clear: (x) => ({ ...x, period: 'all' }) });
  }
  if (f.caughtOnly) {
    out.push({ id: 'caught', label: 'With catch', clear: (x) => ({ ...x, caughtOnly: false }) });
  }
  const labelFor: Record<ListKey, (v: string) => string> = {
    species: (v) => v,
    spots: (v) => v,
    waterTypes: (v) => WATER_TYPE_LABELS[v as WaterType] ?? v,
    tideStages: (v) => TIDE_LABELS[v as TideStage] ?? v,
    moon: (v) => MOON_LABELS[v as MoonBucket] ?? v,
    timesOfDay: (v) => v,
    styles: (v) => v,
    tackle: (v) => v,
  };
  for (const key of Object.keys(labelFor) as ListKey[]) {
    for (const value of f[key] as string[]) {
      out.push({
        id: `${key}:${value}`,
        label: labelFor[key](value),
        clear: (x) => ({ ...x, [key]: (x[key] as string[]).filter((v) => v !== value) }),
      });
    }
  }
  return out;
}

export function isFiltering(f: LogFilters): boolean {
  return f.query.trim() !== '' || activeFilters(f).length > 0;
}

/** Adds or removes a value from one of the multi-select groups. */
export function toggleValue<K extends ListKey>(f: LogFilters, key: K, value: LogFilters[K][number]): LogFilters {
  const list = f[key] as string[];
  const next = list.includes(value) ? list.filter((v) => v !== value) : [...list, value];
  return { ...f, [key]: next };
}
