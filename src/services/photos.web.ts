import type { SQLiteDatabase } from 'expo-sqlite';

import type { PhotoDraft } from '@/db/types';

/** expo-file-system has no web implementation, so photos are native-only. */
export const PHOTOS_SUPPORTED = false;
export const MAX_PHOTOS_PER_LOG = 12;

export function photoUri(fileName: string): string {
  return fileName;
}

export async function takePhoto(): Promise<PhotoDraft | null> {
  throw new Error('Photos are only available in the iOS and Android app.');
}

export async function choosePhotos(_limit: number): Promise<PhotoDraft[]> {
  throw new Error('Photos are only available in the iOS and Android app.');
}

export function deletePhotoFiles(_fileNames: string[]): void {}

export async function cleanUpOrphanPhotos(_db: SQLiteDatabase): Promise<number> {
  return 0;
}
