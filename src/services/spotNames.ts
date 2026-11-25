import type { SQLiteDatabase } from 'expo-sqlite';

import { distanceKm } from '@/lib/geo';
import { SPOT_RADIUS_KM } from '@/lib/spots';

import { placeName } from './location';

const KM_PER_DEGREE_LAT = 111.32;
/** Apple and Google throttle reverse geocoding, so backfill a few at a time. */
const BACKFILL_BATCH = 20;

/** Name of the newest named log within the same-spot radius, if any. */
export async function nearbySpotName(
  db: SQLiteDatabase,
  lat: number,
  lng: number,
): Promise<string | null> {
  const dLat = SPOT_RADIUS_KM / KM_PER_DEGREE_LAT;
  const dLng = dLat / Math.max(Math.cos((lat * Math.PI) / 180), 0.01);
  const rows = await db.getAllAsync<{ location_name: string; latitude: number; longitude: number }>(
    `SELECT location_name, latitude, longitude FROM logs
     WHERE location_name IS NOT NULL AND trim(location_name) <> ''
       AND latitude BETWEEN ? AND ? AND longitude BETWEEN ? AND ?
     ORDER BY fished_at DESC`,
    lat - dLat,
    lat + dLat,
    lng - dLng,
    lng + dLng,
  );
  const match = rows.find((r) => distanceKm(lat, lng, r.latitude, r.longitude) <= SPOT_RADIUS_KM);
  return match?.location_name ?? null;
}

/**
 * The name to use when the user didn't type one: an existing spot's name if
 * this point is part of it (keeps repeat trips grouped), otherwise the map's
 * reverse-geocoded place name. Null when neither is available (web, offline).
 */
export async function defaultSpotName(
  db: SQLiteDatabase,
  lat: number,
  lng: number,
): Promise<string | null> {
  return (await nearbySpotName(db, lat, lng)) ?? (await placeName(lat, lng));
}

/**
 * Names logs saved before spot names were required. Best effort: logs that
 * can't be named yet (offline, web) are retried on a later run.
 * Returns how many logs were named.
 */
export async function nameUnnamedLogs(db: SQLiteDatabase): Promise<number> {
  const rows = await db.getAllAsync<{ id: number; latitude: number; longitude: number }>(
    `SELECT id, latitude, longitude FROM logs
     WHERE (location_name IS NULL OR trim(location_name) = '')
       AND latitude IS NOT NULL AND longitude IS NOT NULL
     ORDER BY fished_at DESC LIMIT ?`,
    BACKFILL_BATCH,
  );
  let named = 0;
  for (const r of rows) {
    const name = await defaultSpotName(db, r.latitude, r.longitude);
    if (!name) continue;
    await db.runAsync('UPDATE logs SET location_name = ? WHERE id = ?', name, r.id);
    named += 1;
  }
  return named;
}
