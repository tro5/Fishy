import { Stack, useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { useCallback, useRef, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { SpotsMap } from '@/components/SpotsMap';
import { HeaderButton } from '@/components/ui';
import { useFilters } from '@/context/filters';
import { listCustomSearchText, listLogs } from '@/db/logs';
import type { LogRecord } from '@/db/types';
import { formatDate, formatTime } from '@/lib/format';
import { distanceKm } from '@/lib/geo';
import { activeFilters, EMPTY_FILTERS, isFiltering, matchesFilters } from '@/lib/logFilter';
import {
  cameraForSpots,
  groupIntoSpots,
  nearestSpot,
  SPOT_RADIUS_KM,
  type Camera,
  type Spot,
} from '@/lib/spots';
import { radius, spacing, useColors } from '@/theme';

const FOCUS_ZOOM = 14;
/** ~200 m: re-finds the selected spot after filters regroup the logs. */
const SELECT_TOLERANCE_DEG = 0.002;

export default function SpotsMapScreen() {
  const db = useSQLiteContext();
  const router = useRouter();
  const c = useColors();
  const insets = useSafeAreaInsets();
  const params = useLocalSearchParams<{ lat?: string; lng?: string }>();
  const { filters, setFilters } = useFilters();
  const [data, setData] = useState<{ logs: LogRecord[]; customText: Record<number, string> } | null>(
    null,
  );
  const [initialCamera, setInitialCamera] = useState<Camera | null>(null);
  // Selected by position, not id: a spot's id changes when filters hide its newest log.
  const [selectedPoint, setSelectedPoint] = useState<{ lat: number; lng: number } | null>(null);
  const cameraChosen = useRef(false);

  const focusLat = Number(params.lat);
  const focusLng = Number(params.lng);
  const focus =
    params.lat && params.lng && Number.isFinite(focusLat) && Number.isFinite(focusLng)
      ? { lat: focusLat, lng: focusLng }
      : null;

  /**
   * Logs matching the filters. When opened from a log ("Show on map"), that
   * log's spot always stays visible even if the filters would hide it.
   */
  const visibleSpots = (logs: LogRecord[], customText: Record<number, string>): Spot[] =>
    groupIntoSpots(
      logs.filter(
        (l) =>
          matchesFilters(l, filters, customText[l.id]) ||
          (focus != null &&
            l.latitude != null &&
            l.longitude != null &&
            distanceKm(focus.lat, focus.lng, l.latitude, l.longitude) <= SPOT_RADIUS_KM),
      ),
    );

  useFocusEffect(
    useCallback(() => {
      void (async () => {
        const logs = await listLogs(db);
        const customText = await listCustomSearchText(db);
        setData({ logs, customText });
        // Pick the camera once; later reloads and filter changes must not yank the map around.
        if (cameraChosen.current) return;
        cameraChosen.current = true;
        if (focus) {
          setSelectedPoint(focus);
          setInitialCamera({
            coordinates: { latitude: focus.lat, longitude: focus.lng },
            zoom: FOCUS_ZOOM,
          });
        } else {
          setInitialCamera(cameraForSpots(visibleSpots(logs, customText)));
        }
      })();
      // visibleSpots/focus derive from filters and params; the camera is only chosen once.
      // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [db]),
  );

  const spots = data ? visibleSpots(data.logs, data.customText) : null;
  const totalSpots = data ? groupIntoSpots(data.logs).length : 0;
  const filtering = isFiltering(filters);
  const filterCount = activeFilters(filters).length + (filters.query.trim() ? 1 : 0);
  const selected =
    spots && selectedPoint
      ? nearestSpot(spots, selectedPoint.lat, selectedPoint.lng, SELECT_TOLERANCE_DEG)
      : null;

  return (
    <View style={{ flex: 1, backgroundColor: c.background }}>
      <Stack.Screen
        options={{
          headerRight: () => (
            <HeaderButton
              title={filterCount > 0 ? `Filters · ${filterCount}` : 'Filters'}
              onPress={() => router.push('/filters')}
            />
          ),
        }}
      />

      {spots && initialCamera && (
        <SpotsMap
          spots={spots}
          initialCamera={initialCamera}
          onSelectSpot={(s) => setSelectedPoint(s ? { lat: s.lat, lng: s.lng } : null)}
        />
      )}

      {data && totalSpots === 0 ? (
        <View style={[styles.banner, { backgroundColor: c.surface, borderColor: c.border }]}>
          <Text style={{ color: c.text, fontSize: 15 }}>
            No spots yet. Logs with a location will show up here.
          </Text>
        </View>
      ) : spots && filtering ? (
        <View
          style={[styles.banner, styles.filterBanner, { backgroundColor: c.surface, borderColor: c.border }]}>
          <Text style={{ color: c.text, fontSize: 15, flexShrink: 1 }}>
            {spots.length === 0
              ? 'No spots match your filters'
              : `Showing ${spots.length} of ${totalSpots} ${totalSpots === 1 ? 'spot' : 'spots'}`}
            {filters.query.trim() ? ` for “${filters.query.trim()}”` : ''}
          </Text>
          <HeaderButton title="Clear" onPress={() => setFilters(EMPTY_FILTERS)} />
        </View>
      ) : null}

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
                {selected.logs.length} {filtering ? 'matching ' : ''}
                {selected.logs.length === 1 ? 'trip' : 'trips'}
                {selected.totalCatch > 0 ? ` · ${selected.totalCatch} fish` : ''}
              </Text>
              {selected.description ? (
                <Text style={{ color: c.text, fontSize: 14 }} numberOfLines={2}>
                  {selected.description}
                </Text>
              ) : null}
            </View>
            <Pressable onPress={() => setSelectedPoint(null)} hitSlop={12} accessibilityLabel="Close">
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
  filterBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.md,
    paddingVertical: spacing.md,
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
