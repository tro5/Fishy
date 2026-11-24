import type { LogDraft } from '@/db/types';

import { fetchJson, nearestHour, utcHourString } from './http';
import { hourlyValue, type OpenMeteoHourly } from './weather';

export type MarineFields = Pick<
  LogDraft,
  | 'wave_height_m'
  | 'wave_period_s'
  | 'wave_dir_deg'
  | 'swell_height_m'
  | 'swell_period_s'
  | 'swell_dir_deg'
  | 'sea_surface_temp_c'
>;

export const EMPTY_MARINE: MarineFields = {
  wave_height_m: null,
  wave_period_s: null,
  wave_dir_deg: null,
  swell_height_m: null,
  swell_period_s: null,
  swell_dir_deg: null,
  sea_surface_temp_c: null,
};

const MARINE_URL = 'https://marine-api.open-meteo.com/v1/marine';

const HOURLY_VARS = [
  'wave_height',
  'wave_period',
  'wave_direction',
  'swell_wave_height',
  'swell_wave_period',
  'swell_wave_direction',
  'sea_surface_temperature',
].join(',');

/**
 * Returns ocean conditions, or null when the spot is inland
 * (Open-Meteo returns all-null series for land points).
 */
export async function fetchMarine(lat: number, lng: number, at: Date): Promise<MarineFields | null> {
  const hour = utcHourString(nearestHour(at));
  const url =
    `${MARINE_URL}?latitude=${lat.toFixed(4)}&longitude=${lng.toFixed(4)}` +
    `&hourly=${HOURLY_VARS}&timezone=GMT&start_hour=${hour}&end_hour=${hour}`;

  const data = await fetchJson<OpenMeteoHourly>(url);
  const i = data.hourly.time.indexOf(hour);
  if (i < 0) return null;

  const fields: MarineFields = {
    wave_height_m: hourlyValue(data, 'wave_height', i),
    wave_period_s: hourlyValue(data, 'wave_period', i),
    wave_dir_deg: hourlyValue(data, 'wave_direction', i),
    swell_height_m: hourlyValue(data, 'swell_wave_height', i),
    swell_period_s: hourlyValue(data, 'swell_wave_period', i),
    swell_dir_deg: hourlyValue(data, 'swell_wave_direction', i),
    sea_surface_temp_c: hourlyValue(data, 'sea_surface_temperature', i),
  };
  return Object.values(fields).every((v) => v == null) ? null : fields;
}
