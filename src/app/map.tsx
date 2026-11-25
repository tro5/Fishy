import { useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { useCallback, useRef, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { SpotsMap } from '@/components/SpotsMap';
import { listLogs } from '@/db/logs';
import { formatDate, formatTime } from '@/lib/format';
import { cameraForSpots, groupIntoSpots, nearestSpot, type Camera, type Spot } from '@/lib/spots';
import { radius, spacing, useColors } from '@/theme';

const FOCUS_ZOOM = 14;

export default function SpotsMapScreen() {
  const db = useSQLiteContext();
  const router = useRouter();
  const c = useColors();
  const insets = useSafeAreaInsets();
  const params = useLocalSearchParams<{ lat?: string; lng?: string }>();
  const [spots, setSpots] = useState<Spot[] | null>(null);
  const [initialCamera, setInitialCamera] = useState<Camera | null>(null);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const cameraChosen = useRef(false);

  useFocusEffect(
    useCallback(() => {
      void listLogs(db).then((logs) => {
        const grouped = groupIntoSpots(logs);
        setSpots(grouped);
        // Pick the camera once; later reloads must not yank the map around.
        if (cameraChosen.current) return;
        cameraChosen.current = true;
        const lat = Number(params.lat);
        const lng = Number(params.lng);
        if (params.lat && params.lng && Number.isFinite(lat) && Number.isFinite(lng)) {
          setSelectedId(nearestSpot(grouped, lat, lng, 0.01)?.id ?? null);
          setInitialCamera({ coordinates: { latitude: lat, longitude: lng }, zoom: FOCUS_ZOOM });
        } else {
          setInitialCamera(cameraForSpots(grouped));
        }
      });
    }, [db, params.lat, params.lng]),
  );

  const selected = spots?.find((s) => s.id === selectedId) ?? null;

  return (
    <View style={{ flex: 1, backgroundColor: c.background }}>
      {spots && initialCamera && (
        <SpotsMap
          spots={spots}
          initialCamera={initialCamera}
          onSelectSpot={(s) => setSelectedId(s?.id ?? null)}
        />
      )}

      {spots && spots.length === 0 && (
        <View style={[styles.banner, { backgroundColor: c.surface, borderColor: c.border }]}>
          <Text style={{ color: c.text, fontSize: 15 }}>
            No spots yet. Logs with a location will show up here.
          </Text>
        </View>
      )}

      {selected && (
        <View
          style={[
            styles.sheet,
            { backgroundColor: c.surface, borderColor: c.border, paddingBottom: insets.bottom + spacing.md },
          ]}>
          <View style={styles.sheetHeader}>
            <View style={{ flexShrink: 1 }}>
              <Text style={[styles.sheetTitle, { color: c.text }]} numberOfLines={1}>
                {selected.name ?? 'Unnamed spot'}
              </Text>
              <Text style={{ color: c.textSecondary, fontSize: 14 }}>
                {selected.logs.length} {selected.logs.length === 1 ? 'trip' : 'trips'}
                {selected.totalCatch > 0 ? ` · ${selected.totalCatch} fish` : ''}
              </Text>
              {selected.description ? (
                <Text style={{ color: c.text, fontSize: 14 }} numberOfLines={2}>
                  {selected.description}
                </Text>
              ) : null}
            </View>
            <Pressable onPress={() => setSelectedId(null)} hitSlop={12} accessibilityLabel="Close">
              <Text style={{ color: c.accent, fontSize: 16, fontWeight: '600' }}>Close</Text>
            </Pressable>
          </View>
          <ScrollView style={styles.sheetList}>
            {selected.logs.map((log) => (
              <Pressable
                key={log.id}
                onPress={() => router.push({ pathname: '/log/[id]', params: { id: String(log.id) } })}
                style={({ pressed }) => [
                  styles.logRow,
                  { borderTopColor: c.border, opacity: pressed ? 0.7 : 1 },
                ]}>
                <Text style={{ color: c.text, fontSize: 15, fontWeight: '500' }} numberOfLines={1}>
                  {log.species
                    ? `${log.catch_count != null ? `${log.catch_count} × ` : ''}${log.species}`
                    : 'Fishing trip'}
                </Text>
                <Text style={{ color: c.textSecondary, fontSize: 13 }} numberOfLines={1}>
                  {formatDate(log.fished_at)} · {formatTime(log.fished_at)}
                  {log.lure ?? log.bait ? ` · ${log.lure ?? log.bait}` : ''}
                </Text>
              </Pressable>
            ))}
          </ScrollView>
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  banner: {
    position: 'absolute',
    top: spacing.lg,
    left: spacing.lg,
    right: spacing.lg,
    padding: spacing.lg,
    borderRadius: radius.md,
    borderWidth: StyleSheet.hairlineWidth,
  },
  sheet: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    maxHeight: '45%',
    borderTopLeftRadius: 16,
    borderTopRightRadius: 16,
    borderWidth: StyleSheet.hairlineWidth,
    paddingTop: spacing.lg,
    paddingHorizontal: spacing.lg,
    gap: spacing.sm,
    shadowColor: '#000',
    shadowOpacity: 0.15,
    shadowRadius: 10,
    elevation: 8,
  },
  sheetHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start', gap: 12 },
  sheetTitle: { fontSize: 19, fontWeight: '700' },
  sheetList: { flexGrow: 0 },
  logRow: { paddingVertical: 10, borderTopWidth: StyleSheet.hairlineWidth, gap: 2 },
});
