import { Image } from 'expo-image';
import { useState, type Dispatch, type SetStateAction } from 'react';
import { Alert, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

import type { PhotoDraft } from '@/db/types';
import {
  choosePhotos,
  MAX_PHOTOS_PER_LOG,
  photoUri,
  PHOTOS_SUPPORTED,
  takePhoto,
} from '@/services/photos';
import { radius, spacing, useColors } from '@/theme';

import { Button, Notice } from './ui';

const THUMB = 96;
const GALLERY_HEIGHT = 220;

/** Editable photo strip for the log form. */
export function PhotoField({
  photos,
  onChange,
}: {
  photos: PhotoDraft[];
  onChange: Dispatch<SetStateAction<PhotoDraft[]>>;
}) {
  const c = useColors();
  const [busy, setBusy] = useState<'camera' | 'library' | null>(null);

  if (!PHOTOS_SUPPORTED) {
    return <Notice>Photos can be added in the iOS and Android app.</Notice>;
  }

  const remaining = MAX_PHOTOS_PER_LOG - photos.length;

  const add = async (source: 'camera' | 'library') => {
    setBusy(source);
    try {
      const added =
        source === 'camera'
          ? [await takePhoto()].filter((p): p is PhotoDraft => p != null)
          : await choosePhotos(remaining);
      if (added.length) onChange((cur) => [...cur, ...added].slice(0, MAX_PHOTOS_PER_LOG));
    } catch (e) {
      Alert.alert('Could not add photo', e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(null);
    }
  };

  const remove = (fileName: string) => onChange((cur) => cur.filter((p) => p.file_name !== fileName));
  const makeCover = (fileName: string) =>
    onChange((cur) => {
      const photo = cur.find((p) => p.file_name === fileName);
      return photo ? [photo, ...cur.filter((p) => p.file_name !== fileName)] : cur;
    });

  return (
    <View style={{ gap: spacing.md }}>
      {photos.length > 0 && (
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.strip}>
          {photos.map((p, i) => (
            <Pressable
              key={p.file_name}
              onLongPress={() => makeCover(p.file_name)}
              accessibilityHint={i === 0 ? 'Cover photo' : 'Long press to make this the cover photo'}>
              <Image
                source={{ uri: photoUri(p.file_name) }}
                style={[styles.thumb, { backgroundColor: c.surfaceAlt }]}
                contentFit="cover"
                transition={150}
              />
              {i === 0 && photos.length > 1 && (
                <View style={[styles.coverBadge, { backgroundColor: c.accent }]}>
                  <Text style={{ color: c.accentText, fontSize: 11, fontWeight: '700' }}>COVER</Text>
                </View>
              )}
              <Pressable
                onPress={() => remove(p.file_name)}
                hitSlop={8}
                accessibilityRole="button"
                accessibilityLabel="Remove photo"
                style={styles.removeButton}>
                <Text style={styles.removeText}>✕</Text>
              </Pressable>
            </Pressable>
          ))}
        </ScrollView>
      )}
      {remaining > 0 ? (
        <View style={styles.buttons}>
          <View style={styles.flexButton}>
            <Button
              variant="secondary"
              title="Take photo"
              loading={busy === 'camera'}
              disabled={busy != null}
              onPress={() => add('camera')}
            />
          </View>
          <View style={styles.flexButton}>
            <Button
              variant="secondary"
              title="Choose photos"
              loading={busy === 'library'}
              disabled={busy != null}
              onPress={() => add('library')}
            />
          </View>
        </View>
      ) : (
        <Notice>That’s the limit of {MAX_PHOTOS_PER_LOG} photos for one log.</Notice>
      )}
      {photos.length > 1 && <Notice>Long-press a photo to make it the cover.</Notice>}
    </View>
  );
}

/** Read-only horizontal gallery for the log detail screen. */
export function PhotoGallery({
  photos,
  onOpen,
}: {
  photos: PhotoDraft[];
  onOpen: (index: number) => void;
}) {
  const c = useColors();
  if (photos.length === 0 || !PHOTOS_SUPPORTED) return null;
  return (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.strip}>
      {photos.map((p, i) => {
        const aspect = p.width && p.height ? p.width / p.height : 4 / 3;
        return (
          <Pressable
            key={p.file_name}
            onPress={() => onOpen(i)}
            accessibilityRole="imagebutton"
            accessibilityLabel={`Photo ${i + 1} of ${photos.length}`}>
            <Image
              source={{ uri: photoUri(p.file_name) }}
              style={{
                height: GALLERY_HEIGHT,
                width: GALLERY_HEIGHT * Math.min(Math.max(aspect, 0.6), 1.8),
                borderRadius: radius.md,
                backgroundColor: c.surfaceAlt,
              }}
              contentFit="cover"
              transition={150}
            />
          </Pressable>
        );
      })}
    </ScrollView>
  );
}

/** Small square cover photo for list rows. */
export function PhotoThumb({ fileName, size }: { fileName: string; size: number }) {
  const c = useColors();
  if (!PHOTOS_SUPPORTED) return null;
  return (
    <Image
      source={{ uri: photoUri(fileName) }}
      style={{ width: size, height: size, borderRadius: radius.sm, backgroundColor: c.surfaceAlt }}
      contentFit="cover"
      recyclingKey={fileName}
    />
  );
}

const styles = StyleSheet.create({
  strip: { gap: spacing.sm },
  thumb: { width: THUMB, height: THUMB, borderRadius: radius.sm },
  coverBadge: {
    position: 'absolute',
    left: 6,
    bottom: 6,
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 4,
  },
  removeButton: {
    position: 'absolute',
    top: 4,
    right: 4,
    width: 24,
    height: 24,
    borderRadius: 12,
    backgroundColor: 'rgba(0,0,0,0.6)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  removeText: { color: '#fff', fontSize: 13, fontWeight: '700' },
  buttons: { flexDirection: 'row', flexWrap: 'wrap', gap: 12 },
  flexButton: { flexGrow: 1, flexBasis: 0, minWidth: 140 },
});
