import { Image } from 'expo-image';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { StatusBar } from 'expo-status-bar';
import { useEffect, useState } from 'react';
import { FlatList, Pressable, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { listPhotos } from '@/db/photos';
import type { LogPhoto } from '@/db/types';
import { formatDateTime } from '@/lib/format';
import { photoUri } from '@/services/photos';

/** Full-screen, swipeable photo viewer for one log. */
export default function PhotoViewerScreen() {
  const { id, index } = useLocalSearchParams<{ id: string; index?: string }>();
  const db = useSQLiteContext();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { width, height } = useWindowDimensions();
  const [photos, setPhotos] = useState<LogPhoto[] | null>(null);
  const [current, setCurrent] = useState(Math.max(0, Number(index) || 0));

  useEffect(() => {
    void listPhotos(db, Number(id)).then(setPhotos);
  }, [db, id]);

  const photo = photos?.[current];

  return (
    <View style={styles.screen}>
      <StatusBar style="light" />
      {photos && photos.length > 0 && (
        <FlatList
          data={photos}
          keyExtractor={(p) => String(p.id)}
          horizontal
          pagingEnabled
          showsHorizontalScrollIndicator={false}
          initialScrollIndex={Math.min(current, photos.length - 1)}
          getItemLayout={(_, i) => ({ length: width, offset: width * i, index: i })}
          onMomentumScrollEnd={(e) => setCurrent(Math.round(e.nativeEvent.contentOffset.x / width))}
          renderItem={({ item }) => (
            <Image
              source={{ uri: photoUri(item.file_name) }}
              style={{ width, height }}
              contentFit="contain"
              transition={150}
            />
          )}
        />
      )}

      <View style={[styles.topBar, { paddingTop: insets.top + 8 }]}>
        <Pressable
          onPress={() => router.back()}
          hitSlop={12}
          accessibilityRole="button"
          accessibilityLabel="Close"
          style={styles.closeButton}>
          <Text style={styles.closeText}>✕</Text>
        </Pressable>
        {photos && photos.length > 1 && (
          <Text style={styles.counter}>
            {current + 1} / {photos.length}
          </Text>
        )}
      </View>

      {photo?.taken_at && (
        <View style={[styles.caption, { paddingBottom: insets.bottom + 16 }]}>
          <Text style={styles.captionText}>Taken {formatDateTime(photo.taken_at)}</Text>
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: '#000' },
  topBar: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    paddingHorizontal: 16,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  closeButton: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: 'rgba(255,255,255,0.18)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  closeText: { color: '#fff', fontSize: 17, fontWeight: '700' },
  counter: { color: '#fff', fontSize: 15, fontWeight: '600' },
  caption: { position: 'absolute', left: 0, right: 0, bottom: 0, alignItems: 'center' },
  captionText: { color: 'rgba(255,255,255,0.85)', fontSize: 14 },
});
