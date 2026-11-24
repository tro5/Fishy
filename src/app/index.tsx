import { Stack, useFocusEffect, useRouter } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { useCallback, useState } from 'react';
import { FlatList, Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Button, HeaderButton } from '@/components/ui';
import { useSettings } from '@/context/settings';
import { listLogs } from '@/db/logs';
import type { LogRecord } from '@/db/types';
import { moonEmoji, timeOfDay } from '@/lib/astro';
import { compass, formatDate, formatTime } from '@/lib/format';
import { formatQuantity, type UnitSystem } from '@/lib/units';
import { radius, spacing, useColors } from '@/theme';

export default function LogListScreen() {
  const db = useSQLiteContext();
  const router = useRouter();
  const c = useColors();
  const insets = useSafeAreaInsets();
  const { units } = useSettings();
  const [logs, setLogs] = useState<LogRecord[] | null>(null);

  useFocusEffect(
    useCallback(() => {
      void listLogs(db).then(setLogs);
    }, [db]),
  );

  const newLog = () => router.push('/log/new');

  return (
    <View style={{ flex: 1, backgroundColor: c.background }}>
      <Stack.Screen
        options={{
          headerLeft: () => <HeaderButton title="Settings" onPress={() => router.push('/settings')} />,
          headerRight: () => (
            <View style={styles.headerButtons}>
              <HeaderButton title="Map" onPress={() => router.push('/map')} />
              <HeaderButton title="New" onPress={newLog} />
            </View>
          ),
        }}
      />
      <FlatList
        data={logs ?? []}
        keyExtractor={(l) => String(l.id)}
        contentInsetAdjustmentBehavior="automatic"
        contentContainerStyle={[styles.list, { paddingBottom: insets.bottom + 96 }]}
        renderItem={({ item }) => (
          <LogRow
            log={item}
            units={units}
            onPress={() => router.push({ pathname: '/log/[id]', params: { id: String(item.id) } })}
          />
        )}
        ListEmptyComponent={
          logs ? (
            <View style={styles.empty}>
              <Text style={[styles.emptyTitle, { color: c.text }]}>No logs yet</Text>
              <Text style={[styles.emptyBody, { color: c.textSecondary }]}>
                Start a log at the water and Fishy will record the weather, tide, moon and ocean
                conditions for your spot automatically.
              </Text>
              <Button title="Log a trip" onPress={newLog} />
            </View>
          ) : undefined
        }
      />
      {logs && logs.length > 0 && (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="New log"
          onPress={newLog}
          style={({ pressed }) => [
            styles.fab,
            { backgroundColor: c.accent, bottom: insets.bottom + 24, opacity: pressed ? 0.8 : 1 },
          ]}>
          <Text style={[styles.fabText, { color: c.accentText }]}>+ New log</Text>
        </Pressable>
      )}
    </View>
  );
}

function LogRow({ log, units, onPress }: { log: LogRecord; units: UnitSystem; onPress: () => void }) {
  const c = useColors();
  const title = log.species
    ? `${log.catch_count != null ? `${log.catch_count} × ` : ''}${log.species}`
    : 'Fishing trip';
  const when = timeOfDay(
    new Date(log.fished_at),
    log.sunrise_at ? new Date(log.sunrise_at) : null,
    log.sunset_at ? new Date(log.sunset_at) : null,
  );

  const facts = [
    log.air_temp_c != null ? formatQuantity('temp', log.air_temp_c, units) : null,
    log.wind_speed_kmh != null
      ? `${formatQuantity('speed', log.wind_speed_kmh, units)} ${compass(log.wind_dir_deg)}`.trim()
      : null,
    log.tide_stage ? `${log.tide_stage} tide` : null,
    log.water_temp_c != null ? `water ${formatQuantity('temp', log.water_temp_c, units)}` : null,
    log.moon_phase != null ? moonEmoji(log.moon_phase) : null,
  ].filter(Boolean);

  const tackle = [log.lure ?? log.bait, log.rig].filter(Boolean).join(' · ');

  return (
    <Pressable
      onPress={onPress}
      style={({ pressed }) => [
        styles.row,
        { backgroundColor: c.surface, borderColor: c.border, opacity: pressed ? 0.85 : 1 },
      ]}>
      <View style={styles.rowTop}>
        <Text style={[styles.rowTitle, { color: c.text }]} numberOfLines={1}>
          {title}
        </Text>
        <Text style={[styles.rowWhen, { color: c.textSecondary }]}>{when}</Text>
      </View>
      <Text style={[styles.rowSub, { color: c.textSecondary }]} numberOfLines={1}>
        {formatDate(log.fished_at)} · {formatTime(log.fished_at)}
        {log.location_name ? ` · ${log.location_name}` : ''}
      </Text>
      {facts.length > 0 && (
        <Text style={[styles.rowFacts, { color: c.text }]} numberOfLines={1}>
          {facts.join('  ·  ')}
        </Text>
      )}
      {tackle ? (
        <Text style={[styles.rowSub, { color: c.textSecondary }]} numberOfLines={1}>
          {tackle}
        </Text>
      ) : null}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  list: { padding: spacing.lg, gap: spacing.md, flexGrow: 1 },
  headerButtons: { flexDirection: 'row', gap: spacing.lg },
  row: {
    borderRadius: radius.md,
    borderWidth: StyleSheet.hairlineWidth,
    padding: spacing.lg,
    gap: 4,
  },
  rowTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline', gap: 8 },
  rowTitle: { fontSize: 17, fontWeight: '600', flexShrink: 1 },
  rowWhen: { fontSize: 13, fontWeight: '500' },
  rowSub: { fontSize: 14 },
  rowFacts: { fontSize: 14, marginTop: 2 },
  empty: { flex: 1, justifyContent: 'center', gap: spacing.lg, paddingHorizontal: spacing.md },
  emptyTitle: { fontSize: 22, fontWeight: '700', textAlign: 'center' },
  emptyBody: { fontSize: 15, lineHeight: 21, textAlign: 'center' },
  fab: {
    position: 'absolute',
    alignSelf: 'center',
    paddingHorizontal: 22,
    paddingVertical: 14,
    borderRadius: radius.pill,
    shadowColor: '#000',
    shadowOpacity: 0.2,
    shadowRadius: 8,
    shadowOffset: { width: 0, height: 3 },
    elevation: 4,
  },
  fabText: { fontSize: 16, fontWeight: '700' },
});
