import type { LogDraft, PressureTrend } from '@/db/types';

import { fetchJson, nearestHour, utcHourString } from './http';

/** Open-Meteo hourly response (only the parts we read). */
export type OpenMeteoHourly = {
  hourly: { time: string[] } & Record<string, (number | null)[] | string[]>;
};

export type WeatherFields = Pick<
  LogDraft,
  | 'air_temp_c'
  | 'feels_like_c'
  | 'humidity_pct'
  | 'pressure_hpa'
  | 'pressure_trend'
  | 'wind_speed_kmh'
  | 'wind_dir_deg'
  | 'wind_gust_kmh'
  | 'cloud_cover_pct'
  | 'precip_mm'
  | 'weather_code'
>;

const FORECAST_URL = 'https://api.open-meteo.com/v1/forecast';
const ARCHIVE_URL = 'https://archive-api.open-meteo.com/v1/archive';
/** The forecast API serves up to 92 past days; older dates go to the archive. */
const FORECAST_MAX_PAST_DAYS = 85;
const TREND_WINDOW_HOURS = 3;
/** hPa change over the trend window that counts as rising/falling. */
const TREND_THRESHOLD_HPA = 1;

const HOURLY_VARS = [
  'temperature_2m',
  'apparent_temperature',
  'relative_humidity_2m',
  'pressure_msl',
  'wind_speed_10m',
  'wind_direction_10m',
  'wind_gusts_10m',
  'cloud_cover',
  'precipitation',
  'weather_code',
].join(',');

export function hourlyValue(data: OpenMeteoHourly, key: string, index: number): number | null {
  const series = data.hourly[key] as (number | null)[] | undefined;
  const v = series?.[index];
  return typeof v === 'number' ? v : null;
}

export async function fetchWeather(lat: number, lng: number, at: Date): Promise<WeatherFields> {
  const target = nearestHour(at);
  const start = new Date(target.getTime() - TREND_WINDOW_HOURS * 3_600_000);
  const ageDays = (Date.now() - target.getTime()) / 86_400_000;
  const base = ageDays > FORECAST_MAX_PAST_DAYS ? ARCHIVE_URL : FORECAST_URL;

  const url =
    `${base}?latitude=${lat.toFixed(4)}&longitude=${lng.toFixed(4)}` +
    `&hourly=${HOURLY_VARS}&timezone=GMT` +
    `&start_hour=${utcHourString(start)}&end_hour=${utcHourString(target)}`;

  const data = await fetchJson<OpenMeteoHourly>(url);
  const i = data.hourly.time.indexOf(utcHourString(target));
  if (i < 0) throw new Error('No weather data for that time');

  const pressureNow = hourlyValue(data, 'pressure_msl', i);
  const pressureBefore = hourlyValue(data, 'pressure_msl', 0);
  let trend: PressureTrend | null = null;
  if (pressureNow != null && pressureBefore != null && i > 0) {
    const delta = pressureNow - pressureBefore;
    trend =
      delta >= TREND_THRESHOLD_HPA ? 'rising' : delta <= -TREND_THRESHOLD_HPA ? 'falling' : 'steady';
  }

  const weatherCode = hourlyValue(data, 'weather_code', i);
  return {
    air_temp_c: hourlyValue(data, 'temperature_2m', i),
    feels_like_c: hourlyValue(data, 'apparent_temperature', i),
    humidity_pct: hourlyValue(data, 'relative_humidity_2m', i),
    pressure_hpa: pressureNow,
    pressure_trend: trend,
    wind_speed_kmh: hourlyValue(data, 'wind_speed_10m', i),
    wind_dir_deg: hourlyValue(data, 'wind_direction_10m', i),
    wind_gust_kmh: hourlyValue(data, 'wind_gusts_10m', i),
    cloud_cover_pct: hourlyValue(data, 'cloud_cover', i),
    precip_mm: hourlyValue(data, 'precipitation', i),
    weather_code: weatherCode == null ? null : Math.round(weatherCode),
  };
}
