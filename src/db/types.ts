/**
 * A fishing log row. Field names match the SQLite columns exactly.
 * Measurements are metric; timestamps are ISO-8601 UTC strings.
 */
export interface LogRecord {
  id: number;
  created_at: string;
  updated_at: string;

  // When & where
  fished_at: string;
  latitude: number | null;
  longitude: number | null;
  /** Required for new and edited logs; older logs may still be unnamed. */
  location_name: string | null;
  /** Where exactly within the spot, e.g. "east of the rock". */
  location_description: string | null;
  water_type: WaterType | null;
  water_depth_m: number | null;
  water_temp_c: number | null;

  // Catch & tackle
  species: string | null;
  catch_count: number | null;
  fishing_style: string | null;
  bait: string | null;
  lure: string | null;
  rig: string | null;
  notes: string | null;

  // Weather (auto-filled, editable)
  air_temp_c: number | null;
  feels_like_c: number | null;
  humidity_pct: number | null;
  pressure_hpa: number | null;
  pressure_trend: PressureTrend | null;
  wind_speed_kmh: number | null;
  wind_dir_deg: number | null;
  wind_gust_kmh: number | null;
  cloud_cover_pct: number | null;
  precip_mm: number | null;
  weather_code: number | null;

  // Ocean (auto-filled)
  wave_height_m: number | null;
  wave_period_s: number | null;
  wave_dir_deg: number | null;
  swell_height_m: number | null;
  swell_period_s: number | null;
  swell_dir_deg: number | null;
  sea_surface_temp_c: number | null;

  // Tide (auto-filled)
  tide_station_id: string | null;
  tide_station_name: string | null;
  tide_station_dist_km: number | null;
  tide_stage: TideStage | null;
  tide_height_m: number | null;
  tide_prev_type: TideType | null;
  tide_prev_at: string | null;
  tide_prev_height_m: number | null;
  tide_next_type: TideType | null;
  tide_next_at: string | null;
  tide_next_height_m: number | null;

  // Sun & moon (calculated)
  moon_phase: number | null;
  moon_illumination: number | null;
  sunrise_at: string | null;
  sunset_at: string | null;

  conditions_fetched_at: string | null;
}

export type WaterType = 'salt' | 'fresh' | 'brackish';
export type PressureTrend = 'rising' | 'falling' | 'steady';
export type TideStage = 'rising' | 'falling';
export type TideType = 'H' | 'L';

/** Everything the user (or a conditions fetch) can set. */
export type LogDraft = Omit<LogRecord, 'id' | 'created_at' | 'updated_at'>;

export const LOG_DRAFT_FIELDS = [
  'fished_at', 'latitude', 'longitude', 'location_name', 'location_description', 'water_type',
  'water_depth_m',
  'water_temp_c', 'species', 'catch_count', 'fishing_style', 'bait', 'lure', 'rig', 'notes',
  'air_temp_c', 'feels_like_c', 'humidity_pct', 'pressure_hpa', 'pressure_trend',
  'wind_speed_kmh', 'wind_dir_deg', 'wind_gust_kmh', 'cloud_cover_pct', 'precip_mm',
  'weather_code', 'wave_height_m', 'wave_period_s', 'wave_dir_deg', 'swell_height_m',
  'swell_period_s', 'swell_dir_deg', 'sea_surface_temp_c', 'tide_station_id',
  'tide_station_name', 'tide_station_dist_km', 'tide_stage', 'tide_height_m', 'tide_prev_type',
  'tide_prev_at', 'tide_prev_height_m', 'tide_next_type', 'tide_next_at', 'tide_next_height_m',
  'moon_phase', 'moon_illumination', 'sunrise_at', 'sunset_at', 'conditions_fetched_at',
] as const satisfies readonly (keyof LogDraft)[];

// Compile-time guard: fails if a LogDraft key is missing from LOG_DRAFT_FIELDS.
type MissingField = Exclude<keyof LogDraft, (typeof LOG_DRAFT_FIELDS)[number]>;
const _allFieldsListed: [MissingField] extends [never] ? true : MissingField = true;
void _allFieldsListed;

export function emptyDraft(at = new Date()): LogDraft {
  const draft = Object.fromEntries(LOG_DRAFT_FIELDS.map((k) => [k, null])) as unknown as LogDraft;
  return { ...draft, fished_at: at.toISOString() };
}

// ---------- Gear ----------

export type GearKind = 'style' | 'bait' | 'lure' | 'rig';

export const GEAR_KINDS: { kind: GearKind; label: string; plural: string }[] = [
  { kind: 'style', label: 'Fishing style', plural: 'Fishing styles' },
  { kind: 'bait', label: 'Bait', plural: 'Baits' },
  { kind: 'lure', label: 'Lure', plural: 'Lures' },
  { kind: 'rig', label: 'Rig', plural: 'Rigs' },
];

export interface GearItem {
  id: number;
  kind: GearKind;
  name: string;
}

// ---------- Custom fields ----------

export type CustomFieldType = 'text' | 'number' | 'choice' | 'boolean';

export interface CustomFieldDef {
  id: number;
  name: string;
  type: CustomFieldType;
  options: string[];
  unit: string | null;
  sort_order: number;
  archived: boolean;
}

/** Custom values keyed by field id. Values are stored as text. */
export type CustomValues = Record<number, string | null>;

// ---------- Photos ----------

/** A photo attached to a log, as edited in the form (not yet saved). */
export interface PhotoDraft {
  /** File name inside the app's photo folder (see services/photos). */
  file_name: string;
  width: number | null;
  height: number | null;
  /** When the photo was taken, from EXIF, as an ISO string. */
  taken_at: string | null;
}

export interface LogPhoto extends PhotoDraft {
  id: number;
  log_id: number;
  sort_order: number;
}
