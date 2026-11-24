/**
 * All measurements are stored in metric (the "canonical" unit) and converted
 * for display based on the user's unit preference.
 */
export type UnitSystem = 'imperial' | 'metric';

export type Quantity =
  | 'temp'
  | 'depth'
  | 'wave'
  | 'tide'
  | 'speed'
  | 'pressure'
  | 'precip'
  | 'distance';

type Conversion = {
  metric: { unit: string; decimals: number };
  imperial: { unit: string; decimals: number };
  toImperial: (metric: number) => number;
  toMetric: (imperial: number) => number;
};

const FEET_PER_METER = 3.28084;
const MILES_PER_KM = 0.621371;
const INHG_PER_HPA = 0.02953;

const CONVERSIONS: Record<Quantity, Conversion> = {
  temp: {
    metric: { unit: '°C', decimals: 1 },
    imperial: { unit: '°F', decimals: 0 },
    toImperial: (c) => (c * 9) / 5 + 32,
    toMetric: (f) => ((f - 32) * 5) / 9,
  },
  depth: {
    metric: { unit: 'm', decimals: 1 },
    imperial: { unit: 'ft', decimals: 0 },
    toImperial: (m) => m * FEET_PER_METER,
    toMetric: (ft) => ft / FEET_PER_METER,
  },
  wave: {
    metric: { unit: 'm', decimals: 1 },
    imperial: { unit: 'ft', decimals: 1 },
    toImperial: (m) => m * FEET_PER_METER,
    toMetric: (ft) => ft / FEET_PER_METER,
  },
  tide: {
    metric: { unit: 'm', decimals: 2 },
    imperial: { unit: 'ft', decimals: 1 },
    toImperial: (m) => m * FEET_PER_METER,
    toMetric: (ft) => ft / FEET_PER_METER,
  },
  speed: {
    metric: { unit: 'km/h', decimals: 0 },
    imperial: { unit: 'mph', decimals: 0 },
    toImperial: (kmh) => kmh * MILES_PER_KM,
    toMetric: (mph) => mph / MILES_PER_KM,
  },
  pressure: {
    metric: { unit: 'hPa', decimals: 0 },
    imperial: { unit: 'inHg', decimals: 2 },
    toImperial: (hpa) => hpa * INHG_PER_HPA,
    toMetric: (inhg) => inhg / INHG_PER_HPA,
  },
  precip: {
    metric: { unit: 'mm', decimals: 1 },
    imperial: { unit: 'in', decimals: 2 },
    toImperial: (mm) => mm / 25.4,
    toMetric: (inch) => inch * 25.4,
  },
  distance: {
    metric: { unit: 'km', decimals: 1 },
    imperial: { unit: 'mi', decimals: 1 },
    toImperial: (km) => km * MILES_PER_KM,
    toMetric: (mi) => mi / MILES_PER_KM,
  },
};

export function unitLabel(q: Quantity, system: UnitSystem): string {
  return CONVERSIONS[q][system].unit;
}

export function decimalsFor(q: Quantity, system: UnitSystem): number {
  return CONVERSIONS[q][system].decimals;
}

export function toDisplay(q: Quantity, metricValue: number, system: UnitSystem): number {
  return system === 'metric' ? metricValue : CONVERSIONS[q].toImperial(metricValue);
}

export function fromDisplay(q: Quantity, displayValue: number, system: UnitSystem): number {
  return system === 'metric' ? displayValue : CONVERSIONS[q].toMetric(displayValue);
}

export function roundTo(value: number, decimals: number): number {
  const f = 10 ** decimals;
  return Math.round(value * f) / f;
}

export const EMPTY = '—';

export function formatQuantity(
  q: Quantity,
  metricValue: number | null | undefined,
  system: UnitSystem,
): string {
  if (metricValue == null) return EMPTY;
  const v = roundTo(toDisplay(q, metricValue, system), decimalsFor(q, system));
  const unit = unitLabel(q, system);
  return unit.startsWith('°') ? `${v}${unit}` : `${v} ${unit}`;
}
