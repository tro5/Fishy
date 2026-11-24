import type { SQLiteDatabase } from 'expo-sqlite';

import { getSetting, setSetting } from '@/db/settings';
import type { LogDraft, TideType } from '@/db/types';
import { distanceKm } from '@/lib/geo';

import { fetchJson } from './http';

export type TideFields = Pick<
  LogDraft,
  | 'tide_station_id'
  | 'tide_station_name'
  | 'tide_station_dist_km'
  | 'tide_stage'
  | 'tide_height_m'
  | 'tide_prev_type'
  | 'tide_prev_at'
  | 'tide_prev_height_m'
  | 'tide_next_type'
  | 'tide_next_at'
  | 'tide_next_height_m'
>;

export const EMPTY_TIDE: TideFields = {
  tide_station_id: null,
  tide_station_name: null,
  tide_station_dist_km: null,
  tide_stage: null,
  tide_height_m: null,
  tide_prev_type: null,
  tide_prev_at: null,
  tide_prev_height_m: null,
  tide_next_type: null,
  tide_next_at: null,
  tide_next_height_m: null,
};

const STATIONS_URL =
  'https://api.tidesandcurrents.noaa.gov/mdapi/prod/webapi/stations.json?type=tidepredictions';
const DATA_URL = 'https://api.tidesandcurrents.noaa.gov/api/prod/datagetter';
const APPLICATION = 'fishy-app';

/** Stations farther than this are not considered relevant to the spot. */
export const MAX_STATION_DISTANCE_KM = 40;
const STATIONS_REFRESH_DAYS = 30;
const STATIONS_SYNCED_KEY = 'tide_stations_synced_at';

type StationsResponse = {
  stations: { id: string; name: string; state: string | null; lat: number; lng: number; type: string }[];
};

type PredictionsResponse = {
  predictions?: { t: string; v: string; type: TideType }[];
  error?: { message: string };
};

export type TideStation = {
  id: string;
  name: string;
  state: string | null;
  lat: number;
  lng: number;
  distanceKm: number;
};

/** Downloads NOAA's tide station list (~3,500 stations) into SQLite. */
export async function syncTideStations(db: SQLiteDatabase): Promise<number> {
  const data = await fetchJson<StationsResponse>(STATIONS_URL, 60_000);
  const stations = data.stations.filter(
    (s) => typeof s.lat === 'number' && typeof s.lng === 'number',
  );
  await db.withTransactionAsync(async () => {
    await db.runAsync('DELETE FROM tide_stations');
    const stmt = await db.prepareAsync(
      'INSERT OR REPLACE INTO tide_stations (id, name, state, lat, lng, type) VALUES (?, ?, ?, ?, ?, ?)',
    );
    try {
      for (const s of stations) {
        await stmt.executeAsync([s.id, s.name, s.state || null, s.lat, s.lng, s.type]);
      }
    } finally {
      await stmt.finalizeAsync();
    }
  });
  await setSetting(db, STATIONS_SYNCED_KEY, new Date().toISOString());
  return stations.length;
}

async function ensureStations(db: SQLiteDatabase) {
  const synced = await getSetting(db, STATIONS_SYNCED_KEY);
  const stale =
    !synced || Date.now() - new Date(synced).getTime() > STATIONS_REFRESH_DAYS * 86_400_000;
  if (!stale) return;
  try {
    await syncTideStations(db);
  } catch (e) {
    // A stale list is fine; only fail if we have nothing at all.
    if (!synced) throw e;
  }
}

export async function findNearestStation(
  db: SQLiteDatabase,
  lat: number,
  lng: number,
): Promise<TideStation | null> {
  await ensureStations(db);
  const dLat = MAX_STATION_DISTANCE_KM / 111;
  const dLng = dLat / Math.max(Math.cos((lat * Math.PI) / 180), 0.1);
  const candidates = await db.getAllAsync<Omit<TideStation, 'distanceKm'>>(
    `SELECT id, name, state, lat, lng FROM tide_stations
     WHERE lat BETWEEN ? AND ? AND lng BETWEEN ? AND ?`,
    lat - dLat,
    lat + dLat,
    lng - dLng,
    lng + dLng,
  );
  let best: TideStation | null = null;
  for (const c of candidates) {
    const d = distanceKm(lat, lng, c.lat, c.lng);
    if (d <= MAX_STATION_DISTANCE_KM && (!best || d < best.distanceKm)) {
      best = { ...c, distanceKm: d };
    }
  }
  return best;
}

function noaaDate(d: Date): string {
  return d.toISOString().slice(0, 10).replaceAll('-', '');
}

/** NOAA GMT timestamps look like "2026-11-24 06:05". */
function parseNoaaGmt(t: string): Date {
  return new Date(`${t.replace(' ', 'T')}:00Z`);
}

/**
 * Tide state at `at` from the nearest NOAA station, or null when no station is
 * within range (e.g. inland lakes).
 */
export async function fetchTide(
  db: SQLiteDatabase,
  lat: number,
  lng: number,
  at: Date,
): Promise<TideFields | null> {
  const station = await findNearestStation(db, lat, lng);
  if (!station) return null;

  const begin = new Date(at.getTime() - 86_400_000);
  const end = new Date(at.getTime() + 86_400_000);
  const url =
    `${DATA_URL}?station=${station.id}&product=predictions&datum=MLLW&interval=hilo` +
    `&time_zone=gmt&units=metric&format=json&application=${APPLICATION}` +
    `&begin_date=${noaaDate(begin)}&end_date=${noaaDate(end)}`;

  const data = await fetchJson<PredictionsResponse>(url);
  if (data.error) throw new Error(data.error.message);

  const events = (data.predictions ?? [])
    .map((p) => ({ at: parseNoaaGmt(p.t), height: Number(p.v), type: p.type }))
    .sort((a, b) => a.at.getTime() - b.at.getTime());

  const t = at.getTime();
  const nextIndex = events.findIndex((e) => e.at.getTime() > t);
  const prev = nextIndex > 0 ? events[nextIndex - 1] : nextIndex === -1 ? events.at(-1) : undefined;
  const next = nextIndex >= 0 ? events[nextIndex] : undefined;

  // Estimate the current height with cosine interpolation between the two extremes.
  let height: number | null = null;
  if (prev && next) {
    const f = (t - prev.at.getTime()) / (next.at.getTime() - prev.at.getTime());
    height = prev.height + ((next.height - prev.height) * (1 - Math.cos(Math.PI * f))) / 2;
  }

  return {
    tide_station_id: station.id,
    tide_station_name: station.state ? `${station.name}, ${station.state}` : station.name,
    tide_station_dist_km: station.distanceKm,
    tide_stage: prev ? (prev.type === 'L' ? 'rising' : 'falling') : null,
    tide_height_m: height,
    tide_prev_type: prev?.type ?? null,
    tide_prev_at: prev?.at.toISOString() ?? null,
    tide_prev_height_m: prev?.height ?? null,
    tide_next_type: next?.type ?? null,
    tide_next_at: next?.at.toISOString() ?? null,
    tide_next_height_m: next?.height ?? null,
  };
}
