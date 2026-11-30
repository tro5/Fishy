import { Stack, useFocusEffect, useRouter } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { useCallback, useState } from 'react';
import { FlatList, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { PhotoThumb } from '@/components/Photos';
import { Button, Chip, HeaderButton, TextField } from '@/components/ui';
import { useFilters } from '@/context/filters';
import { useSettings } from '@/context/settings';
import { listCustomSearchText, listLogs } from '@/db/logs';
import { listCoverPhotos } from '@/db/photos';
import type { LogRecord } from '@/db/types';
import { moonEmoji } from '@/lib/astro';
import { compass, formatDate, formatTime } from '@/lib/format';
import { activeFilters, applyFilters, EMPTY_FILTERS, isFiltering, logTimeOfDay } from '@/lib/logFilter';
import { formatQuantity, type UnitSystem } from '@/lib/units';
import { cleanUpOrphanPhotos } from '@/services/photos';
import { nameUnnamedLogs } from '@/services/spotNames';
import { radius, spacing, useColors } from '@/theme';

/** Once per app launch: name logs saved before spot names were required, and delete
 * photo files left behind by log forms that were never saved. */
let launchTasksStarted = false;

const COVER_SIZE = 64;

export default function LogListScreen() {
  const db = useSQLiteContext();
  const router = useRouter();
  const c = useColors();
  const insets = useSafeAreaInsets();
  const { units } = useSettings();
  const { filters, setFilters } = useFilters();
  const [logs, setLogs] = useState<LogRecord[] | null>(null);
  const [customText, setCustomText] = useState<Record<number, string>>({});
  const [covers, setCovers] = useState<Record<number, string>>({});

  const load = useCallback(async () => {
    setLogs(await listLogs(db));
    setCustomText(await listCustomSearchText(db));
    setCovers(await listCoverPhotos(db));
  }, [db]);

  useFocusEffect(
    useCallback(() => {
      void load();
      if (!launchTasksStarted) {
        launchTasksStarted = true;
        void cleanUpOrphanPhotos(db);
        void nameUnnamedLogs(db).then((named) => {
          if (named > 0) void load();
        });
      }
    }, [db, load]),
  );

  const newLog = () => router.push('/log/new');
  const visible = logs ? applyFilters(logs, filters, customText) : [];
  const chips = activeFilters(filters);
  const filtering = isFiltering(filters);
  const hasLogs = logs != null && logs.length > 0;

  return (
    <View style={{ flex: 1, backgroundColor: c.background }}>
      <Stack.Screen
        options={{
          headerLeft: () => <HeaderButton title="Settings" onPress={() => router.push('/settings')} />,
          headerRight: () => (
            <View style={styles.headerButtons}>
              <HeaderButton title="Map" onPress={() => router.push('/map')} />
              <HeaderButton title="Stats" onPress={() => router.push('/stats')} />
            </View>
          ),
        }}
      />

      {hasLogs && (
        <View style={[styles.toolbar, { borderBottomColor: c.border }]}>
          <View style={styles.searchRow}>
            <TextField
              value={filters.query}
              onChangeText={(query) => setFilters((f) => ({ ...f, query }))}
              placeholder="Search species, spots, notes…"
              returnKeyType="search"
              clearButtonMode="while-editing"
              autoCapitalize="none"
              autoCorrect={false}
              accessibilityLabel="Search logs"
            />
            <View style={styles.filterButton}>
              <Button
                title={chips.length > 0 ? `Filters · ${chips.length}` : 'Filters'}
                variant={chips.length > 0 ? 'primary' : 'secondary'}
                onPress={() => router.push('/filters')}
              />
            </View>
          </View>
          {filtering && (
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              keyboardShouldPersistTaps="handled"
              contentContainerStyle={styles.chipRow}>
              <Text style={[styles.resultCount, { color: c.textSecondary }]}>
                {visible.length} of {logs.length}
              </Text>
              {chips.map((chip) => (
                <Chip
                  key={chip.id}
                  label={`${chip.label}  ✕`}
                  selected
                  onPress={() => setFilters(chip.clear)}
                />
              ))}
              <HeaderButton title="Clear all" onPress={() => setFilters(EMPTY_FILTERS)} />
            </ScrollView>
          )}
        </View>
      )}

      <FlatList
        data={visible}
        keyExtractor={(l) => String(l.id)}
        contentInsetAdjustmentBehavior="automatic"
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="on-drag"
        contentContainerStyle={[styles.list, { paddingBottom: insets.bottom + 96 }]}
        renderItem={({ item }) => (
          <LogRow
            log={item}
            units={units}
            cover={covers[item.id]}
            onPress={() => router.push({ pathname: '/log/[id]', params: { id: String(item.id) } })}
          />
        )}
        ListEmptyComponent={
          !logs ? undefined : hasLogs ? (
            <View style={styles.empty}>
              <Text style={[styles.emptyTitle, { color: c.text }]}>No matching logs</Text>
              <Text style={[styles.emptyBody, { color: c.textSecondary }]}>
                Try a different search or remove some filters.
              </Text>
              <Button
                variant="secondary"
                title="Clear search & filters"
                onPress={() => setFilters(EMPTY_FILTERS)}
              />
            </View>
          ) : (
            <View style={styles.empty}>
              <Text style={[styles.emptyTitle, { color: c.text }]}>No logs yet</Text>
              <Text style={[styles.emptyBody, { color: c.textSecondary }]}>
                Start a log at the water and Fishy will record the weather, tide, moon and ocean
                conditions for your spot automatically.
              </Text>
              <Button title="Log a trip" onPress={newLog} />
            </View>
          )
        }
      />
      {hasLogs && (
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

function LogRow({
  log,
  units,
  cover,
  onPress,
}: {
  log: LogRecord;
  units: UnitSystem;
  cover: string | undefined;
  onPress: () => void;
}) {
  const c = useColors();
  const title = log.species
    ? `${log.catch_count != null ? `${log.catch_count} × ` : ''}${log.species}`
    : 'Fishing trip';
  const when = logTimeOfDay(log);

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
      <View style={styles.rowBody}>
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
      </View>
      {cover ? <PhotoThumb fileName={cover} size={COVER_SIZE} /> : null}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  toolbar: {
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.md,
    paddingBottom: spacing.sm,
    gap: spacing.sm,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  searchRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  filterButton: { flexShrink: 0 },
  chipRow: { alignItems: 'center', gap: spacing.sm, paddingRight: spacing.lg },
  resultCount: { fontSize: 13, fontWeight: '600' },
  list: { padding: spacing.lg, gap: spacing.md, flexGrow: 1 },
  headerButtons: { flexDirection: 'row', gap: spacing.lg },
  row: {
    borderRadius: radius.md,
    borderWidth: StyleSheet.hairlineWidth,
    padding: spacing.lg,
    gap: spacing.md,
    flexDirection: 'row',
    alignItems: 'center',
  },
  rowBody: { flex: 1, gap: 4 },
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
