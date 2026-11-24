import type { SQLiteDatabase } from 'expo-sqlite';

import type { LogDraft, WaterType } from '@/db/types';
import { moonInfo, sunTimes } from '@/lib/astro';

import { EMPTY_MARINE, fetchMarine } from './marine';
import { EMPTY_TIDE, fetchTide } from './tides';
import { fetchWeather } from './weather';

export type ConditionsResult = {
  values: Partial<LogDraft>;
  /** Human-readable problems, e.g. "Weather: Request timed out". */
  errors: string[];
};

/**
 * Looks up everything we can automatically know about a time and place.
 * Each source fails independently so one outage doesn't block the rest.
 */
export async function fetchConditions(
  db: SQLiteDatabase,
  params: { lat: number | null; lng: number | null; at: Date; waterType: WaterType | null },
): Promise<ConditionsResult> {
  const { lat, lng, at, waterType } = params;
  const moon = moonInfo(at);
  const values: Partial<LogDraft> = {
    moon_phase: moon.phase,
    moon_illumination: moon.illumination,
    conditions_fetched_at: new Date().toISOString(),
  };
  const errors: string[] = [];

  if (lat == null || lng == null) {
    errors.push('Add a location to look up weather, tides and ocean conditions.');
    return { values, errors };
  }

  const sun = sunTimes(at, lat, lng);
  values.sunrise_at = sun.sunrise?.toISOString() ?? null;
  values.sunset_at = sun.sunset?.toISOString() ?? null;

  const saltwater = waterType !== 'fresh';
  const [weather, marine, tide] = await Promise.allSettled([
    fetchWeather(lat, lng, at),
    saltwater ? fetchMarine(lat, lng, at) : Promise.resolve(null),
    saltwater ? fetchTide(db, lat, lng, at) : Promise.resolve(null),
  ]);

  if (weather.status === 'fulfilled') Object.assign(values, weather.value);
  else errors.push(`Weather: ${reason(weather.reason)}`);

  if (marine.status === 'fulfilled') Object.assign(values, marine.value ?? EMPTY_MARINE);
  else errors.push(`Ocean: ${reason(marine.reason)}`);

  if (tide.status === 'fulfilled') Object.assign(values, tide.value ?? EMPTY_TIDE);
  else errors.push(`Tides: ${reason(tide.reason)}`);

  return { values, errors };
}

function reason(e: unknown): string {
  return e instanceof Error ? e.message : String(e);
}
