import type { SQLiteDatabase } from 'expo-sqlite';

import type { CustomFieldDef, CustomFieldType } from './types';

type Row = {
  id: number;
  name: string;
  type: CustomFieldType;
  options: string;
  unit: string | null;
  sort_order: number;
  archived: number;
};

function parseOptions(json: string): string[] {
  try {
    const parsed = JSON.parse(json);
    return Array.isArray(parsed) ? parsed.map(String) : [];
  } catch {
    return [];
  }
}

function fromRow(r: Row): CustomFieldDef {
  return { ...r, options: parseOptions(r.options), archived: r.archived === 1 };
}

export async function listCustomFields(
  db: SQLiteDatabase,
  { includeArchived = false } = {},
): Promise<CustomFieldDef[]> {
  const rows = await db.getAllAsync<Row>(
    `SELECT * FROM custom_field_defs ${includeArchived ? '' : 'WHERE archived = 0'}
     ORDER BY sort_order, id`,
  );
  return rows.map(fromRow);
}

export async function createCustomField(
  db: SQLiteDatabase,
  field: { name: string; type: CustomFieldType; options: string[]; unit: string | null },
): Promise<void> {
  const next = await db.getFirstAsync<{ n: number }>(
    'SELECT COALESCE(MAX(sort_order), 0) + 1 AS n FROM custom_field_defs',
  );
  await db.runAsync(
    'INSERT INTO custom_field_defs (name, type, options, unit, sort_order) VALUES (?, ?, ?, ?, ?)',
    field.name.trim(),
    field.type,
    JSON.stringify(field.options),
    field.unit?.trim() || null,
    next?.n ?? 1,
  );
}

export async function setCustomFieldArchived(
  db: SQLiteDatabase,
  id: number,
  archived: boolean,
): Promise<void> {
  await db.runAsync('UPDATE custom_field_defs SET archived = ? WHERE id = ?', archived ? 1 : 0, id);
}

/** Permanently deletes the field and every value recorded for it. */
export async function deleteCustomField(db: SQLiteDatabase, id: number): Promise<void> {
  await db.runAsync('DELETE FROM custom_field_defs WHERE id = ?', id);
}
