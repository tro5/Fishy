import type { SQLiteDatabase } from 'expo-sqlite';

import type { GearItem, GearKind, LogDraft } from './types';

export function listGear(db: SQLiteDatabase): Promise<GearItem[]> {
  return db.getAllAsync<GearItem>('SELECT id, kind, name FROM gear ORDER BY name COLLATE NOCASE');
}

export async function addGear(db: SQLiteDatabase, kind: GearKind, name: string): Promise<void> {
  const trimmed = name.trim();
  if (!trimmed) return;
  await db.runAsync('INSERT OR IGNORE INTO gear (kind, name) VALUES (?, ?)', kind, trimmed);
}

export async function deleteGear(db: SQLiteDatabase, id: number): Promise<void> {
  await db.runAsync('DELETE FROM gear WHERE id = ?', id);
}

/** Remembers any new style/bait/lure/rig typed into a log so it can be picked next time. */
export async function saveGearNames(db: SQLiteDatabase, draft: LogDraft): Promise<void> {
  const entries: [GearKind, string | null][] = [
    ['style', draft.fishing_style],
    ['bait', draft.bait],
    ['lure', draft.lure],
    ['rig', draft.rig],
  ];
  for (const [kind, name] of entries) {
    if (name) await addGear(db, kind, name);
  }
}
