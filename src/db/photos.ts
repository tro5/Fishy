import type { SQLiteDatabase } from 'expo-sqlite';

import type { LogPhoto, PhotoDraft } from './types';

export function listPhotos(db: SQLiteDatabase, logId: number): Promise<LogPhoto[]> {
  return db.getAllAsync<LogPhoto>(
    'SELECT * FROM log_photos WHERE log_id = ? ORDER BY sort_order, id',
    logId,
  );
}

/** First photo of every log that has one, keyed by log id. */
export async function listCoverPhotos(db: SQLiteDatabase): Promise<Record<number, string>> {
  const rows = await db.getAllAsync<{ log_id: number; file_name: string }>(
    `SELECT log_id, file_name FROM log_photos p
     WHERE id = (SELECT id FROM log_photos WHERE log_id = p.log_id ORDER BY sort_order, id LIMIT 1)`,
  );
  return Object.fromEntries(rows.map((r) => [r.log_id, r.file_name]));
}

export async function listAllPhotoFileNames(db: SQLiteDatabase): Promise<Set<string>> {
  const rows = await db.getAllAsync<{ file_name: string }>('SELECT file_name FROM log_photos');
  return new Set(rows.map((r) => r.file_name));
}

/** Replaces a log's photos with `photos`, in order. Call inside the log's transaction. */
export async function writePhotos(
  db: SQLiteDatabase,
  logId: number,
  photos: PhotoDraft[],
): Promise<void> {
  await db.runAsync('DELETE FROM log_photos WHERE log_id = ?', logId);
  for (const [i, p] of photos.entries()) {
    await db.runAsync(
      `INSERT INTO log_photos (log_id, file_name, width, height, taken_at, sort_order)
       VALUES (?, ?, ?, ?, ?, ?)`,
      logId,
      p.file_name,
      p.width,
      p.height,
      p.taken_at,
      i,
    );
  }
}
