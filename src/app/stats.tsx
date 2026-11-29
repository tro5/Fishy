import { Stack, useFocusEffect, useRouter } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { useCallback, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { Body, HeaderButton, Notice, Screen, Section, Segmented } from '@/components/ui';
import { useFilters } from '@/context/filters';
import { useSettings } from '@/context/settings';
import { listCustomSearchText, listLogs } from '@/db/logs';
import type { LogRecord } from '@/db/types';
import { formatPercent } from '@/lib/format';
import { activeFilters, applyFilters, EMPTY_FILTERS, isFiltering } from '@/lib/logFilter';
import {
  breakdowns,
  metricValue,
  METRICS,
  MIN_RELIABLE_TRIPS,
  sortRows,
  summarize,
  type Breakdown,
  type Metric,
  type StatRow,
} from '@/lib/stats';
import { radius, spacing, useColors } from '@/theme';

/** Data-driven breakdowns (species, lures…) show this many rows before "Show all". */
const COLLAPSED_ROWS = 8;
const UNRELIABLE_OPACITY = 0.35;

const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;
const formatRate = (r: number | null) => (r == null ? '—' : r.toFixed(r < 10 ? 1 : 0));

export default function StatsScreen() {
  const db = useSQLiteContext();
  const router = useRouter();
  const c = useColors();
  const { units } = useSettings();
  const { filters, setFilters } = useFilters();
  const [data, setData] = useState<{ logs: LogRecord[]; customText: Record<number, string> } | null>(
    null,
  );
  const [metric, setMetric] = useState<Metric>('rate');

  useFocusEffect(
    useCallback(() => {
      void (async () => {
        const logs = await listLogs(db);
        setData({ logs, customText: await listCustomSearchText(db) });
      })();
    }, [db]),
  );

  const filterCount = activeFilters(filters).length + (filters.query.trim() ? 1 : 0);
  const header = (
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
  );

  if (!data) return <View style={{ flex: 1, backgroundColor: c.background }}>{header}</View>;

  const logs = applyFilters(data.logs, filters, data.customText);
  const summary = summarize(logs);
  const sections = breakdowns(logs, units).filter((b) => b.rows.some((r) => r.trips > 0));

  return (
    <>
      {header}
      <Screen>
        {isFiltering(filters) && (
          <View style={[styles.banner, { backgroundColor: c.surface, borderColor: c.border }]}>
            <Text style={{ color: c.text, fontSize: 15, flexShrink: 1 }}>
              Stats for {logs.length} of {plural(data.logs.length, 'log')} matching your filters
            </Text>
            <HeaderButton title="Clear" onPress={() => setFilters(EMPTY_FILTERS)} />
          </View>
        )}

        {data.logs.length === 0 ? (
          <Section>
            <Body muted>Log a few trips and your stats will show up here.</Body>
          </Section>
        ) : logs.length === 0 ? (
          <Section>
            <Body muted>No logs match your filters.</Body>
          </Section>
        ) : (
          <>
            <View style={styles.tiles}>
              <Tile label="Trips" value={String(summary.trips)} />
              <Tile label="Fish caught" value={String(summary.fish)} />
              <Tile label="Fish per trip" value={formatRate(summary.rate)} />
              <Tile label="Trips with a catch" value={formatPercent(summary.catchRate)} />
            </View>

            <View style={{ gap: spacing.sm }}>
              <Segmented options={METRICS} value={metric} onChange={(m) => m && setMetric(m)} />
              <Notice>
                Faded bars have fewer than {MIN_RELIABLE_TRIPS} trips, so treat them as hints, not
                patterns. Trips without a fish count count as 0 fish.
              </Notice>
            </View>

            {sections.map((b) => (
              <BreakdownSection key={b.id} breakdown={b} metric={metric} />
            ))}
          </>
        )}
      </Screen>
    </>
  );
}

function Tile({ label, value }: { label: string; value: string }) {
  const c = useColors();
  return (
    <View style={[styles.tile, { backgroundColor: c.surface, borderColor: c.border }]}>
      <Text style={[styles.tileValue, { color: c.text }]}>{value}</Text>
      <Text style={[styles.tileLabel, { color: c.textSecondary }]}>{label}</Text>
    </View>
  );
}

function BreakdownSection({ breakdown, metric }: { breakdown: Breakdown; metric: Metric }) {
  const [expanded, setExpanded] = useState(false);
  const rows = breakdown.ordered
    ? breakdown.rows
    : sortRows(
        breakdown.rows.filter((r) => r.trips > 0),
        metric,
      );
  const shown = breakdown.ordered || expanded ? rows : rows.slice(0, COLLAPSED_ROWS);
  const max = Math.max(0, ...rows.map((r) => metricValue(r, metric) ?? 0));

  return (
    <Section
      title={breakdown.title}
      action={
        !breakdown.ordered && rows.length > COLLAPSED_ROWS ? (
          <HeaderButton
            title={expanded ? 'Show less' : `Show all ${rows.length}`}
            onPress={() => setExpanded((e) => !e)}
          />
        ) : undefined
      }>
      {shown.map((row) => (
        <BarRow key={row.key} row={row} metric={metric} max={max} />
      ))}
      {breakdown.note ? <Notice>{breakdown.note}</Notice> : null}
    </Section>
  );
}

function BarRow({ row, metric, max }: { row: StatRow; metric: Metric; max: number }) {
  const c = useColors();
  const value = metricValue(row, metric);
  const fraction = value != null && max > 0 ? value / max : 0;
  const reliable = row.trips >= MIN_RELIABLE_TRIPS;

  const primary =
    row.trips === 0
      ? 'No trips'
      : metric === 'rate'
        ? `${formatRate(row.rate)} / trip`
        : metric === 'fish'
          ? plural(row.fish, 'fish', 'fish')
          : plural(row.trips, 'trip');
  const secondary =
    row.trips === 0
      ? ''
      : metric === 'trips'
        ? plural(row.fish, 'fish', 'fish')
        : plural(row.trips, 'trip');

  return (
    <View
      style={styles.barRow}
      accessible
      accessibilityLabel={`${row.label}: ${primary}${secondary ? `, ${secondary}` : ''}`}>
      <View style={styles.barLabels}>
        <Text style={[styles.barLabel, { color: c.text }]} numberOfLines={1}>
          {row.label}
        </Text>
        <Text style={[styles.barValue, { color: row.trips ? c.text : c.textSecondary }]}>
          {primary}
          {secondary ? <Text style={{ color: c.textSecondary, fontWeight: '400' }}>  ·  {secondary}</Text> : null}
        </Text>
      </View>
      <View style={[styles.track, { backgroundColor: c.surfaceAlt }]}>
        {fraction > 0 && (
          <View
            style={[
              styles.fill,
              {
                width: `${Math.max(fraction * 100, 2)}%`,
                backgroundColor: c.accent,
                opacity: reliable ? 1 : UNRELIABLE_OPACITY,
              },
            ]}
          />
        )}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  banner: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.md,
    padding: spacing.md,
    borderRadius: radius.md,
    borderWidth: StyleSheet.hairlineWidth,
  },
  tiles: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.md },
  tile: {
    flexGrow: 1,
    flexBasis: '40%',
    padding: spacing.lg,
    borderRadius: radius.md,
    borderWidth: StyleSheet.hairlineWidth,
    gap: 2,
  },
  tileValue: { fontSize: 28, fontWeight: '700', fontVariant: ['tabular-nums'] },
  tileLabel: { fontSize: 13, fontWeight: '500' },
  barRow: { gap: 6 },
  barLabels: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline', gap: 8 },
  barLabel: { fontSize: 15, flexShrink: 1 },
  barValue: { fontSize: 14, fontWeight: '600', fontVariant: ['tabular-nums'] },
  track: { height: 10, borderRadius: 4, overflow: 'hidden' },
  fill: { height: '100%', borderRadius: 4 },
});
