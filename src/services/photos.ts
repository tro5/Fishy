import { Directory, File, Paths } from 'expo-file-system';
import type { SQLiteDatabase } from 'expo-sqlite';
import * as ImagePicker from 'expo-image-picker';

import { listAllPhotoFileNames } from '@/db/photos';
import type { PhotoDraft } from '@/db/types';

export const PHOTOS_SUPPORTED = true;
export const MAX_PHOTOS_PER_LOG = 12;

/** JPEG quality for picked photos; keeps phone-camera photos to a few hundred KB. */
const QUALITY = 0.7;

/** Lives in the documents folder, which the OS doesn't clear (unlike the picker's cache). */
function photoDir(): Directory {
  return new Directory(Paths.document, 'photos');
}

export function photoUri(fileName: string): string {
  return new File(photoDir(), fileName).uri;
}

function extensionOf(asset: ImagePicker.ImagePickerAsset): string {
  const fromName = (asset.fileName ?? asset.uri).split('?')[0].split('.').pop()?.toLowerCase();
  if (fromName && /^[a-z0-9]{2,5}$/.test(fromName)) return fromName;
  const fromMime = asset.mimeType?.split('/')[1]?.toLowerCase();
  return fromMime && /^[a-z0-9]{2,5}$/.test(fromMime) ? fromMime : 'jpg';
}

/** EXIF "2026:11:24 06:05:00" (camera-local time) → ISO string. */
function exifTakenAt(exif: Record<string, unknown> | null | undefined): string | null {
  const raw = exif?.DateTimeOriginal ?? exif?.DateTime;
  if (typeof raw !== 'string') return null;
  const m = /^(\d{4}):(\d{2}):(\d{2})[ T](\d{2}):(\d{2}):(\d{2})/.exec(raw);
  if (!m) return null;
  const d = new Date(+m[1], +m[2] - 1, +m[3], +m[4], +m[5], +m[6]);
  return Number.isNaN(d.getTime()) ? null : d.toISOString();
}

/** Copies a picked photo out of the picker's temporary cache into the photo folder. */
async function importAsset(asset: ImagePicker.ImagePickerAsset): Promise<PhotoDraft> {
  const dir = photoDir();
  dir.create({ intermediates: true, idempotent: true });
  const fileName = `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}.${extensionOf(asset)}`;
  await new File(asset.uri).copy(new File(dir, fileName));
  return {
    file_name: fileName,
    width: asset.width || null,
    height: asset.height || null,
    taken_at: exifTakenAt(asset.exif),
  };
}

/** Opens the camera. Null if the user cancels. */
export async function takePhoto(): Promise<PhotoDraft | null> {
  const permission = await ImagePicker.requestCameraPermissionsAsync();
  if (!permission.granted) {
    throw new Error('Camera access is off for Fishy. You can turn it on in your phone’s Settings.');
  }
  const result = await ImagePicker.launchCameraAsync({ mediaTypes: 'images', quality: QUALITY, exif: true });
  if (result.canceled) return null;
  return importAsset(result.assets[0]);
}

/** Opens the photo library for up to `limit` photos. Empty if the user cancels. */
export async function choosePhotos(limit: number): Promise<PhotoDraft[]> {
  const result = await ImagePicker.launchImageLibraryAsync({
    mediaTypes: 'images',
    allowsMultipleSelection: true,
    selectionLimit: limit,
    orderedSelection: true,
    quality: QUALITY,
    exif: true,
  });
  if (result.canceled) return [];
  return Promise.all(result.assets.slice(0, limit).map(importAsset));
}

export function deletePhotoFiles(fileNames: string[]): void {
  for (const name of fileNames) {
    try {
      const file = new File(photoDir(), name);
      if (file.exists) file.delete();
    } catch {
      // Best effort; the orphan sweep will retry.
    }
  }
}

/**
 * Deletes photo files that no log refers to, e.g. photos added to a form that
 * was then discarded. Only run when no log form is open. Returns the count.
 */
export async function cleanUpOrphanPhotos(db: SQLiteDatabase): Promise<number> {
  const dir = photoDir();
  if (!dir.exists) return 0;
  const used = await listAllPhotoFileNames(db);
  let removed = 0;
  for (const item of dir.list()) {
    if (item instanceof File && !used.has(item.name)) {
      try {
        item.delete();
        removed += 1;
      } catch {
        // Ignore; try again next launch.
      }
    }
  }
  return removed;
}
