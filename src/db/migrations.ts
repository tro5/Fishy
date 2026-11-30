import type { SQLiteDatabase } from 'expo-sqlite';

const DATABASE_VERSION = 3;

const DEFAULT_GEAR: Record<string, string[]> = {
  style: [
    'Spinning', 'Baitcasting', 'Fly fishing', 'Trolling', 'Bottom fishing', 'Jigging',
    'Surf casting', 'Drift fishing', 'Float fishing', 'Ice fishing',
  ],
  bait: ['Nightcrawler', 'Live shrimp', 'Minnow', 'Squid', 'Cut bait', 'Crickets'],
  lure: [
    'Soft plastic worm', 'Crankbait', 'Spinnerbait', 'Jig', 'Topwater popper', 'Spoon',
    'Bucktail', 'Swimbait',
  ],
  rig: [
    'Texas rig', 'Carolina rig', 'Drop shot', 'Ned rig', 'Wacky rig', 'Fish-finder rig',
    'Hi-lo rig', 'Slip bobber', 'Split shot', 'Free line',
  ],
};

/**
 * Runs on every app launch (via SQLiteProvider's onInit). Add new migrations as
 * `if (version < N)` blocks — never edit a migration that has shipped.
 */
export async function migrateDbIfNeeded(db: SQLiteDatabase): Promise<void> {
  // Per-connection setting; must run every launch.
  await db.execAsync('PRAGMA foreign_keys = ON;');

  const row = await db.getFirstAsync<{ user_version: number }>('PRAGMA user_version');
  const version = row?.user_version ?? 0;
  if (version >= DATABASE_VERSION) return;

  if (version < 1) {
    await db.execAsync(`
      PRAGMA journal_mode = 'wal';

      CREATE TABLE logs (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL,

        fished_at TEXT NOT NULL,
        latitude REAL,
        longitude REAL,
        location_name TEXT,
        water_type TEXT,
        water_depth_m REAL,
        water_temp_c REAL,

        species TEXT,
        catch_count INTEGER,
        fishing_style TEXT,
        bait TEXT,
        lure TEXT,
        rig TEXT,
        notes TEXT,

        air_temp_c REAL,
        feels_like_c REAL,
        humidity_pct REAL,
        pressure_hpa REAL,
        pressure_trend TEXT,
        wind_speed_kmh REAL,
        wind_dir_deg REAL,
        wind_gust_kmh REAL,
        cloud_cover_pct REAL,
        precip_mm REAL,
        weather_code INTEGER,

        wave_height_m REAL,
        wave_period_s REAL,
        wave_dir_deg REAL,
        swell_height_m REAL,
        swell_period_s REAL,
        swell_dir_deg REAL,
        sea_surface_temp_c REAL,

        tide_station_id TEXT,
        tide_station_name TEXT,
        tide_station_dist_km REAL,
        tide_stage TEXT,
        tide_height_m REAL,
        tide_prev_type TEXT,
        tide_prev_at TEXT,
        tide_prev_height_m REAL,
        tide_next_type TEXT,
        tide_next_at TEXT,
        tide_next_height_m REAL,

        moon_phase REAL,
        moon_illumination REAL,
        sunrise_at TEXT,
        sunset_at TEXT,

        conditions_fetched_at TEXT
      );
      CREATE INDEX logs_fished_at ON logs (fished_at DESC);

      CREATE TABLE custom_field_defs (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        name TEXT NOT NULL,
        type TEXT NOT NULL,
        options TEXT NOT NULL DEFAULT '[]',
        unit TEXT,
        sort_order INTEGER NOT NULL DEFAULT 0,
        archived INTEGER NOT NULL DEFAULT 0
      );

      CREATE TABLE custom_field_values (
        log_id INTEGER NOT NULL REFERENCES logs (id) ON DELETE CASCADE,
        field_id INTEGER NOT NULL REFERENCES custom_field_defs (id) ON DELETE CASCADE,
        value TEXT,
        PRIMARY KEY (log_id, field_id)
      );

      CREATE TABLE gear (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        kind TEXT NOT NULL,
        name TEXT NOT NULL COLLATE NOCASE,
        UNIQUE (kind, name)
      );

      CREATE TABLE settings (
        key TEXT PRIMARY KEY,
        value TEXT
      );

      CREATE TABLE tide_stations (
        id TEXT PRIMARY KEY,
        name TEXT NOT NULL,
        state TEXT,
        lat REAL NOT NULL,
        lng REAL NOT NULL,
        type TEXT
      );
      CREATE INDEX tide_stations_lat ON tide_stations (lat);
    `);

    for (const [kind, names] of Object.entries(DEFAULT_GEAR)) {
      for (const name of names) {
        await db.runAsync('INSERT OR IGNORE INTO gear (kind, name) VALUES (?, ?)', kind, name);
      }
    }
  }

  if (version < 2) {
    // Free-text directions within a spot, e.g. "east of the rock".
    await db.execAsync('ALTER TABLE logs ADD COLUMN location_description TEXT;');
  }

  if (version < 3) {
    // Photo files live in the app's documents folder; only the file name is stored,
    // because the folder's absolute path can change between app updates on iOS.
    await db.execAsync(`
      CREATE TABLE log_photos (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        log_id INTEGER NOT NULL REFERENCES logs (id) ON DELETE CASCADE,
        file_name TEXT NOT NULL,
        width INTEGER,
        height INTEGER,
        taken_at TEXT,
        sort_order INTEGER NOT NULL DEFAULT 0
      );
      CREATE INDEX log_photos_log ON log_photos (log_id, sort_order);
    `);
  }

  await db.execAsync(`PRAGMA user_version = ${DATABASE_VERSION}`);
}
