import type { SQLiteDatabase } from 'expo-sqlite';

import { saveGearNames } from './gear';
import { writePhotos } from './photos';
import {
  LOG_DRAFT_FIELDS,
  type CustomValues,
  type LogDraft,
  type LogRecord,
  type PhotoDraft,
} from './types';

export function listLogs(db: SQLiteDatabase): Promise<LogRecord[]> {
  return db.getAllAsync<LogRecord>('SELECT * FROM logs ORDER BY fished_at DESC');
}

export function getLog(db: SQLiteDatabase, id: number): Promise<LogRecord | null> {
  return db.getFirstAsync<LogRecord>('SELECT * FROM logs WHERE id = ?', id);
}

export async function getCustomValues(db: SQLiteDatabase, logId: number): Promise<CustomValues> {
  const rows = await db.getAllAsync<{ field_id: number; value: string | null }>(
    'SELECT field_id, value FROM custom_field_values WHERE log_id = ?',
    logId,
  );
  return Object.fromEntries(rows.map((r) => [r.field_id, r.value]));
}

function draftValues(draft: LogDraft) {
  return LOG_DRAFT_FIELDS.map((k) => draft[k] ?? null);
}

async function writeCustomValues(db: SQLiteDatabase, logId: number, values: CustomValues) {
  for (const [fieldId, value] of Object.entries(values)) {
    if (value == null || value === '') {
      await db.runAsync(
        'DELETE FROM custom_field_values WHERE log_id = ? AND field_id = ?',
        logId,
        Number(fieldId),
      );
    } else {
      await db.runAsync(
        `INSERT INTO custom_field_values (log_id, field_id, value) VALUES (?, ?, ?)
         ON CONFLICT (log_id, field_id) DO UPDATE SET value = excluded.value`,
        logId,
        Number(fieldId),
        value,
      );
    }
  }
}

export async function createLog(
  db: SQLiteDatabase,
  draft: LogDraft,
  custom: CustomValues,
  photos: PhotoDraft[],
): Promise<number> {
  const now = new Date().toISOString();
  const cols = LOG_DRAFT_FIELDS.join(', ');
  const placeholders = LOG_DRAFT_FIELDS.map(() => '?').join(', ');
  let id = 0;
  await db.withTransactionAsync(async () => {
    const result = await db.runAsync(
      `INSERT INTO logs (created_at, updated_at, ${cols}) VALUES (?, ?, ${placeholders})`,
      [now, now, ...draftValues(draft)],
    );
    id = result.lastInsertRowId;
    await writeCustomValues(db, id, custom);
    await writePhotos(db, id, photos);
    await saveGearNames(db, draft);
  });
  return id;
}

export async function updateLog(
  db: SQLiteDatabase,
  id: number,
  draft: LogDraft,
  custom: CustomValues,
  photos: PhotoDraft[],
): Promise<void> {
  const assignments = LOG_DRAFT_FIELDS.map((k) => `${k} = ?`).join(', ');
  await db.withTransactionAsync(async () => {
    await db.runAsync(`UPDATE logs SET updated_at = ?, ${assignments} WHERE id = ?`, [
      new Date().toISOString(),
      ...draftValues(draft),
      id,
    ]);
    await writeCustomValues(db, id, custom);
    await writePhotos(db, id, photos);
    await saveGearNames(db, draft);
  });
}

export async function deleteLog(db: SQLiteDatabase, id: number): Promise<void> {
  await db.runAsync('DELETE FROM logs WHERE id = ?', id);
}

export function draftFromRecord(record: LogRecord): LogDraft {
  const { id: _id, created_at: _c, updated_at: _u, ...draft } = record;
  return draft;
}

/** Custom field values per log joined into one string, for free-text search. */
export async function listCustomSearchText(db: SQLiteDatabase): Promise<Record<number, string>> {
  const rows = await db.getAllAsync<{ log_id: number; text: string | null }>(
    `SELECT v.log_id, group_concat(d.name || ' ' || v.value, char(10)) AS text
     FROM custom_field_values v JOIN custom_field_defs d ON d.id = v.field_id
     WHERE v.value IS NOT NULL
     GROUP BY v.log_id`,
  );
  return Object.fromEntries(rows.map((r) => [r.log_id, r.text ?? '']));
}
