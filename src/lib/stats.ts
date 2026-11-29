import type { LogRecord } from '@/db/types';

import { moonBucket, MOON_LABELS, TIDE_LABELS, TIMES_OF_DAY, logTimeOfDay, type MoonBucket } from './logFilter';
import { toDisplay, unitLabel, type UnitSystem } from './units';

export type Metric = 'rate' | 'fish' | 'trips';

export const METRICS: { value: Metric; label: string }[] = [
  { value: 'rate', label: 'Fish / trip' },
  { value: 'fish', label: 'Total fish' },
  { value: 'trips', label: 'Trips' },
];

/** Fewer trips than this and a row's average is too noisy to trust. */
export const MIN_RELIABLE_TRIPS = 3;

export type StatRow = {
  key: string;
  label: string;
  trips: number;
  fish: number;
  /** Null when there are no trips. */
  rate: number | null;
};

export type Breakdown = {
  id: string;
  title: string;
  /** Natural order (moon, months…) keeps its order; otherwise rows sort by the metric. */
  ordered: boolean;
  rows: StatRow[];
  note?: string;
};

export type Summary = {
  trips: number;
  fish: number;
  rate: number | null;
  /** Share of trips with at least one fish, 0–1. */
  catchRate: number | null;
};

const fishOf = (l: LogRecord) => l.catch_count ?? 0;

export function summarize(logs: LogRecord[]): Summary {
  const trips = logs.length;
  const fish = logs.reduce((n, l) => n + fishOf(l), 0);
  return {
    trips,
    fish,
    rate: trips ? fish / trips : null,
    catchRate: trips ? logs.filter((l) => fishOf(l) > 0).length / trips : null,
  };
}

/**
 * Groups logs by `keyOf` (null = no data, left out). With `order`, every listed
 * key gets a row even if empty, in that order; otherwise keys come from the data.
 */
export function group(
  logs: LogRecord[],
  keyOf: (l: LogRecord) => string | null,
  order?: { key: string; label: string }[],
): StatRow[] {
  const rows = new Map<string, StatRow>();
  for (const o of order ?? []) rows.set(o.key, { key: o.key, label: o.label, trips: 0, fish: 0, rate: null });
  for (const l of logs) {
    const raw = keyOf(l)?.trim();
    if (!raw) continue;
    const key = order ? raw : raw.toLowerCase();
    let row = rows.get(key);
    if (!row) {
      if (order) continue; // Unknown key for a fixed set.
      row = { key, label: raw, trips: 0, fish: 0, rate: null };
      rows.set(key, row);
    }
    row.trips += 1;
    row.fish += fishOf(l);
  }
  for (const row of rows.values()) row.rate = row.trips ? row.fish / row.trips : null;
  return [...rows.values()];
}

export function metricValue(row: StatRow, metric: Metric): number | null {
  if (metric === 'rate') return row.rate;
  return metric === 'fish' ? row.fish : row.trips;
}

/** Data-driven rows, best first. Unreliable averages sort after reliable ones. */
export function sortRows(rows: StatRow[], metric: Metric): StatRow[] {
  return [...rows].sort((a, b) => {
    if (metric === 'rate') {
      const ra = a.trips >= MIN_RELIABLE_TRIPS ? 1 : 0;
      const rb = b.trips >= MIN_RELIABLE_TRIPS ? 1 : 0;
      if (ra !== rb) return rb - ra;
    }
    return (
      (metricValue(b, metric) ?? -1) - (metricValue(a, metric) ?? -1) ||
      b.trips - a.trips ||
      a.label.localeCompare(b.label)
    );
  });
}

// ---------- Buckets ----------

/** Equal-width bins in the user's display unit, labeled like "60–65°F". */
function binned(
  logs: LogRecord[],
  valueOf: (l: LogRecord) => number | null,
  width: number,
  suffix: string,
): StatRow[] {
  const values = logs.map(valueOf).filter((v): v is number => v != null);
  if (values.length === 0) return [];
  const lo = Math.floor(Math.min(...values) / width) * width;
  const hi = Math.floor(Math.max(...values) / width) * width;
  const order: { key: string; label: string }[] = [];
  for (let start = lo; start <= hi; start += width) {
    order.push({ key: String(start), label: `${start}–${start + width}${suffix}` });
  }
  return group(
    logs,
    (l) => {
      const v = valueOf(l);
      return v == null ? null : String(Math.floor(v / width) * width);
    },
    order,
  );
}

const PRESSURE_ORDER = [
  { key: 'low', label: 'Low' },
  { key: 'normal', label: 'Normal' },
  { key: 'high', label: 'High' },
];

/** Standard sea-level pressure is ~1013 hPa; ±6 hPa is a common "normal" band. */
function pressureLevel(hpa: number | null): string | null {
  if (hpa == null) return null;
  if (hpa < 1007) return 'low';
  if (hpa > 1019) return 'high';
  return 'normal';
}

const PRESSURE_TREND_ORDER = [
  { key: 'rising', label: 'Rising' },
  { key: 'steady', label: 'Steady' },
  { key: 'falling', label: 'Falling' },
];

/** Beaufort-ish bands, in km/h. */
const WIND_BANDS: { key: string; max: number; label: string }[] = [
  { key: 'calm', max: 6, label: 'Calm' },
  { key: 'light', max: 20, label: 'Light' },
  { key: 'moderate', max: 39, label: 'Moderate' },
  { key: 'strong', max: Infinity, label: 'Strong' },
];

function windLabel(band: (typeof WIND_BANDS)[number], prevMax: number, units: UnitSystem): string {
  const u = unitLabel('speed', units);
  const lo = Math.round(toDisplay('speed', prevMax, units));
  if (band.max === Infinity) return `${band.label} (${lo}+ ${u})`;
  const hi = Math.round(toDisplay('speed', band.max, units));
  return `${band.label} (${lo}–${hi} ${u})`;
}

const MONTHS = Array.from({ length: 12 }, (_, i) => ({
  key: String(i),
  label: new Date(2000, i, 1).toLocaleDateString(undefined, { month: 'short' }),
}));

// ---------- All breakdowns ----------

export function breakdowns(logs: LogRecord[], units: UnitSystem): Breakdown[] {
  const tempUnit = unitLabel('temp', units);
  const tempWidth = units === 'imperial' ? 5 : 3;

  return [
    {
      id: 'species',
      title: 'Species',
      ordered: false,
      rows: group(logs, (l) => l.species),
    },
    {
      id: 'tide',
      title: 'Tide',
      ordered: true,
      rows: group(
        logs,
        (l) => l.tide_stage,
        [
          { key: 'rising', label: TIDE_LABELS.rising },
          { key: 'falling', label: TIDE_LABELS.falling },
        ],
      ),
    },
    {
      id: 'moon',
      title: 'Moon',
      ordered: true,
      rows: group(
        logs,
        (l) => (l.moon_phase == null ? null : moonBucket(l.moon_phase)),
        (Object.keys(MOON_LABELS) as MoonBucket[]).map((k) => ({ key: k, label: MOON_LABELS[k] })),
      ),
      note: 'New and full moon include about 3 days either side.',
    },
    {
      id: 'timeOfDay',
      title: 'Time of day',
      ordered: true,
      rows: group(logs, logTimeOfDay, TIMES_OF_DAY.map((t) => ({ key: t, label: t }))),
    },
    {
      id: 'pressureTrend',
      title: 'Pressure trend',
      ordered: true,
      rows: group(logs, (l) => l.pressure_trend, PRESSURE_TREND_ORDER),
      note: 'Change over the 3 hours before the trip.',
    },
    {
      id: 'pressure',
      title: 'Pressure',
      ordered: true,
      rows: group(logs, (l) => pressureLevel(l.pressure_hpa), PRESSURE_ORDER),
      note:
        units === 'imperial'
          ? 'Low is under 29.74 inHg, high is over 30.09 inHg.'
          : 'Low is under 1007 hPa, high is over 1019 hPa.',
    },
    {
      id: 'waterTemp',
      title: 'Water temp',
      ordered: true,
      rows: binned(
        logs,
        (l) => (l.water_temp_c == null ? null : toDisplay('temp', l.water_temp_c, units)),
        tempWidth,
        tempUnit,
      ),
    },
    {
      id: 'wind',
      title: 'Wind',
      ordered: true,
      rows: group(
        logs,
        (l) =>
          l.wind_speed_kmh == null
            ? null
            : (WIND_BANDS.find((b) => l.wind_speed_kmh! < b.max) ?? WIND_BANDS[WIND_BANDS.length - 1]).key,
        WIND_BANDS.map((b, i) => ({ key: b.key, label: windLabel(b, i ? WIND_BANDS[i - 1].max : 0, units) })),
      ),
    },
    {
      id: 'month',
      title: 'Month',
      ordered: true,
      rows: group(logs, (l) => String(new Date(l.fished_at).getMonth()), MONTHS),
    },
    { id: 'lure', title: 'Bait & lure', ordered: false, rows: group(logs, (l) => l.lure ?? l.bait) },
    { id: 'rig', title: 'Rig', ordered: false, rows: group(logs, (l) => l.rig) },
    { id: 'style', title: 'Fishing style', ordered: false, rows: group(logs, (l) => l.fishing_style) },
    { id: 'spot', title: 'Spots', ordered: false, rows: group(logs, (l) => l.location_name) },
  ];
}
