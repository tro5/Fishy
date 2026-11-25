import type { LogRecord } from '@/db/types';

import { distanceKm } from './geo';

/** Logs within this distance of each other are treated as the same spot. */
export const SPOT_RADIUS_KM = 0.2;

export type Spot = {
  id: string;
  lat: number;
  lng: number;
  name: string | null;
  /** Newest non-empty description, e.g. "east of the rock". */
  description: string | null;
  /** Newest first. */
  logs: LogRecord[];
  totalCatch: number;
};

/**
 * Groups logs into spots. The newest log in a group anchors its position and
 * the newest non-empty name and description label it.
 */
export function groupIntoSpots(logs: LogRecord[]): Spot[] {
  const sorted = [...logs].sort((a, b) => b.fished_at.localeCompare(a.fished_at));
  const spots: Spot[] = [];
  for (const log of sorted) {
    if (log.latitude == null || log.longitude == null) continue;
    const lat = log.latitude;
    const lng = log.longitude;
    const spot = spots.find((s) => distanceKm(s.lat, s.lng, lat, lng) <= SPOT_RADIUS_KM);
    if (spot) {
      spot.logs.push(log);
      spot.name ??= log.location_name;
      spot.description ??= log.location_description;
      spot.totalCatch += log.catch_count ?? 0;
    } else {
      spots.push({
        id: `spot-${log.id}`,
        lat,
        lng,
        name: log.location_name,
        description: log.location_description,
        logs: [log],
        totalCatch: log.catch_count ?? 0,
      });
    }
  }
  return spots;
}

export type Camera = { coordinates: { latitude: number; longitude: number }; zoom: number };

/** Roughly the center of the contiguous US. */
const US_CAMERA: Camera = { coordinates: { latitude: 39.5, longitude: -98.35 }, zoom: 3 };
const SINGLE_SPOT_ZOOM = 13;
const MAX_FIT_ZOOM = 14;

/** A camera that shows every spot (expo-maps has no fit-to-bounds method). */
export function cameraForSpots(spots: Spot[]): Camera {
  if (spots.length === 0) return US_CAMERA;
  if (spots.length === 1) {
    return { coordinates: { latitude: spots[0].lat, longitude: spots[0].lng }, zoom: SINGLE_SPOT_ZOOM };
  }
  const lats = spots.map((s) => s.lat);
  const lngs = spots.map((s) => s.lng);
  const minLat = Math.min(...lats);
  const maxLat = Math.max(...lats);
  const minLng = Math.min(...lngs);
  const maxLng = Math.max(...lngs);
  const centerLat = (minLat + maxLat) / 2;
  const PADDING = 1.6;
  const latSpan = Math.max((maxLat - minLat) * PADDING, 0.005);
  const lngSpan = Math.max((maxLng - minLng) * PADDING, 0.005);
  // Web-Mercator approximation for a phone-sized viewport (~400×700 pt).
  const zoomForLng = Math.log2((400 / 256) * (360 / lngSpan));
  const zoomForLat = Math.log2((700 / 256) * (180 / latSpan) * Math.cos((centerLat * Math.PI) / 180));
  const zoom = Math.max(2, Math.min(MAX_FIT_ZOOM, Math.floor(Math.min(zoomForLng, zoomForLat))));
  return {
    coordinates: { latitude: centerLat, longitude: (minLng + maxLng) / 2 },
    zoom,
  };
}

/** The spot nearest to a point, if it's within `maxDegrees` (used for tap fallback). */
export function nearestSpot(
  spots: Spot[],
  lat: number,
  lng: number,
  maxDegrees: number,
): Spot | null {
  let best: Spot | null = null;
  let bestDist = Infinity;
  for (const s of spots) {
    const d = Math.hypot(s.lat - lat, (s.lng - lng) * Math.cos((lat * Math.PI) / 180));
    if (d < bestDist) {
      best = s;
      bestDist = d;
    }
  }
  return best && bestDist <= maxDegrees ? best : null;
}
