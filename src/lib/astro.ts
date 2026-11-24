/**
 * Offline sun and moon calculations. Accurate to within a few minutes for
 * sunrise/sunset and well under a day for moon phase — plenty for a fishing log.
 */

const DAY_MS = 86_400_000;
const UNIX_EPOCH_JD = 2440587.5;
const J2000 = 2451545.0;
const RAD = Math.PI / 180;

export function toJulian(d: Date): number {
  return d.getTime() / DAY_MS + UNIX_EPOCH_JD;
}

function fromJulian(jd: number): Date {
  return new Date((jd - UNIX_EPOCH_JD) * DAY_MS);
}

// ---------- Moon ----------

const SYNODIC_MONTH = 29.530588853;
/** A known new moon: 2000-01-06 18:14 UTC. */
const REFERENCE_NEW_MOON_JD = 2451550.1;

export type MoonInfo = {
  /** 0 = new, 0.25 = first quarter, 0.5 = full, 0.75 = last quarter. */
  phase: number;
  /** Fraction of the disc lit, 0–1. */
  illumination: number;
};

export function moonInfo(d: Date): MoonInfo {
  const cycles = (toJulian(d) - REFERENCE_NEW_MOON_JD) / SYNODIC_MONTH;
  const phase = cycles - Math.floor(cycles);
  const illumination = (1 - Math.cos(2 * Math.PI * phase)) / 2;
  return { phase, illumination };
}

export function moonPhaseName(phase: number): string {
  if (phase < 0.0339 || phase > 0.9661) return 'New Moon';
  if (phase < 0.2161) return 'Waxing Crescent';
  if (phase < 0.2839) return 'First Quarter';
  if (phase < 0.4661) return 'Waxing Gibbous';
  if (phase < 0.5339) return 'Full Moon';
  if (phase < 0.7161) return 'Waning Gibbous';
  if (phase < 0.7839) return 'Last Quarter';
  return 'Waning Crescent';
}

const MOON_EMOJI = ['🌑', '🌒', '🌓', '🌔', '🌕', '🌖', '🌗', '🌘'];

export function moonEmoji(phase: number): string {
  return MOON_EMOJI[Math.round(phase * 8) % 8];
}

// ---------- Sun ----------

export type SunTimes = { sunrise: Date | null; sunset: Date | null };

/**
 * Sunrise and sunset for the local solar day containing `d`.
 * Uses the standard "sunrise equation". Returns nulls during polar day/night.
 */
export function sunTimes(d: Date, lat: number, lng: number): SunTimes {
  const daysSinceJ2000 = toJulian(d) - J2000;
  // Index of the local solar noon nearest to `d`.
  const n = Math.round(daysSinceJ2000 + lng / 360);
  const meanSolarNoon = n - lng / 360;

  const M = (357.5291 + 0.98560028 * meanSolarNoon) % 360;
  const C =
    1.9148 * Math.sin(M * RAD) + 0.02 * Math.sin(2 * M * RAD) + 0.0003 * Math.sin(3 * M * RAD);
  const lambda = (M + C + 180 + 102.9372) % 360;
  const transit =
    J2000 + meanSolarNoon + 0.0053 * Math.sin(M * RAD) - 0.0069 * Math.sin(2 * lambda * RAD);

  const sinDec = Math.sin(lambda * RAD) * Math.sin(23.4397 * RAD);
  const cosDec = Math.cos(Math.asin(sinDec));
  const cosHourAngle =
    (Math.sin(-0.833 * RAD) - Math.sin(lat * RAD) * sinDec) / (Math.cos(lat * RAD) * cosDec);

  if (cosHourAngle > 1 || cosHourAngle < -1) return { sunrise: null, sunset: null };

  const hourAngleDeg = Math.acos(cosHourAngle) / RAD;
  return {
    sunrise: fromJulian(transit - hourAngleDeg / 360),
    sunset: fromJulian(transit + hourAngleDeg / 360),
  };
}

// ---------- Time of day ----------

export type TimeOfDay = 'Dawn' | 'Morning' | 'Midday' | 'Afternoon' | 'Dusk' | 'Night';

const TWILIGHT_WINDOW_MS = 45 * 60 * 1000;

/** Labels a time using sunrise/sunset when known, otherwise the clock. */
export function timeOfDay(at: Date, sunrise: Date | null, sunset: Date | null): TimeOfDay {
  const t = at.getTime();
  if (sunrise && sunset) {
    if (Math.abs(t - sunrise.getTime()) <= TWILIGHT_WINDOW_MS) return 'Dawn';
    if (Math.abs(t - sunset.getTime()) <= TWILIGHT_WINDOW_MS) return 'Dusk';
    if (t < sunrise.getTime() || t > sunset.getTime()) return 'Night';
  }
  const h = at.getHours();
  if (h < 5 || h >= 21) return 'Night';
  if (h < 11) return 'Morning';
  if (h < 14) return 'Midday';
  return 'Afternoon';
}
