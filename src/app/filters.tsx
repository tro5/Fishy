import { Stack, useRouter } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { Button, Chip, HeaderButton, Notice, Screen, Section } from '@/components/ui';
import { useFilters } from '@/context/filters';
import { listCustomSearchText, listLogs } from '@/db/logs';
import type { LogRecord, TideStage, WaterType } from '@/db/types';
import {
  applyFilters,
  EMPTY_FILTERS,
  filterOptions,
  isFiltering,
  MOON_LABELS,
  PERIODS,
  TIDE_LABELS,
  TIMES_OF_DAY,
  toggleValue,
  WATER_TYPE_LABELS,
  type FilterOption,
  type MoonBucket,
} from '@/lib/logFilter';

/** Data-driven groups show this many chips before "Show all". */
const COLLAPSED_COUNT = 12;

export default function FiltersScreen() {
  const db = useSQLiteContext();
  const router = useRouter();
  const { filters, setFilters } = useFilters();
  const [logs, setLogs] = useState<LogRecord[]>([]);
  const [customText, setCustomText] = useState<Record<number, string>>({});

  useEffect(() => {
    void (async () => {
      setLogs(await listLogs(db));
      setCustomText(await listCustomSearchText(db));
    })();
  }, [db]);

  const options = filterOptions(logs);
  const count = applyFilters(logs, filters, customText).length;

  return (
    <>
      <Stack.Screen
        options={{
          headerLeft: () =>
            isFiltering(filters) ? (
              <HeaderButton title="Reset" onPress={() => setFilters(EMPTY_FILTERS)} />
            ) : null,
          headerRight: () => <HeaderButton title="Done" onPress={() => router.back()} />,
        }}
      />
      <Screen>
        <Section title="Date">
          <View style={styles.chips}>
            {PERIODS.map((p) => (
              <Chip
                key={p.value}
                label={p.value === 'all' ? 'Any time' : `Last ${p.label}`}
                selected={filters.period === p.value}
                onPress={() => setFilters((f) => ({ ...f, period: p.value }))}
              />
            ))}
          </View>
          <View style={styles.chips}>
            <Chip
              label="Only trips with a catch"
              selected={filters.caughtOnly}
              onPress={() => setFilters((f) => ({ ...f, caughtOnly: !f.caughtOnly }))}
            />
          </View>
        </Section>

        <OptionGroup
          title="Species"
          options={options.species}
          selected={filters.species}
          onToggle={(v) => setFilters((f) => toggleValue(f, 'species', v))}
        />
        <OptionGroup
          title="Spots"
          options={options.spots}
          selected={filters.spots}
          onToggle={(v) => setFilters((f) => toggleValue(f, 'spots', v))}
        />

        <Section title="Water">
          <View style={styles.chips}>
            {(Object.keys(WATER_TYPE_LABELS) as WaterType[]).map((w) => (
              <Chip
                key={w}
                label={WATER_TYPE_LABELS[w]}
                selected={filters.waterTypes.includes(w)}
                onPress={() => setFilters((f) => toggleValue(f, 'waterTypes', w))}
              />
            ))}
          </View>
        </Section>

        <Section title="Tide & moon">
          <View style={styles.chips}>
            {(Object.keys(TIDE_LABELS) as TideStage[]).map((t) => (
              <Chip
                key={t}
                label={TIDE_LABELS[t]}
                selected={filters.tideStages.includes(t)}
                onPress={() => setFilters((f) => toggleValue(f, 'tideStages', t))}
              />
            ))}
          </View>
          <View style={styles.chips}>
            {(Object.keys(MOON_LABELS) as MoonBucket[]).map((m) => (
              <Chip
                key={m}
                label={MOON_LABELS[m]}
                selected={filters.moon.includes(m)}
                onPress={() => setFilters((f) => toggleValue(f, 'moon', m))}
              />
            ))}
          </View>
          <Notice>New and full moon include about 3 days either side.</Notice>
        </Section>

        <Section title="Time of day">
          <View style={styles.chips}>
            {TIMES_OF_DAY.map((t) => (
              <Chip
                key={t}
                label={t}
                selected={filters.timesOfDay.includes(t)}
                onPress={() => setFilters((f) => toggleValue(f, 'timesOfDay', t))}
              />
            ))}
          </View>
        </Section>

        <OptionGroup
          title="Fishing style"
          options={options.styles}
          selected={filters.styles}
          onToggle={(v) => setFilters((f) => toggleValue(f, 'styles', v))}
        />
        <OptionGroup
          title="Bait & lure"
          options={options.tackle}
          selected={filters.tackle}
          onToggle={(v) => setFilters((f) => toggleValue(f, 'tackle', v))}
        />

        <Button
          title={count === 1 ? 'Show 1 log' : `Show ${count} logs`}
          onPress={() => router.back()}
        />
      </Screen>
    </>
  );
}

/** Chips built from the user's own logs, with counts. */
function OptionGroup({
  title,
  options,
  selected,
  onToggle,
}: {
  title: string;
  options: FilterOption[];
  selected: string[];
  onToggle: (value: string) => void;
}) {
  const [expanded, setExpanded] = useState(false);
  // Keep selected values visible even if no log uses them any more, so they can be cleared.
  const missing = selected
    .filter((s) => !options.some((o) => o.value.toLowerCase() === s.toLowerCase()))
    .map((value) => ({ value, count: 0 }));
  const all = [...missing, ...options];
  const shown = expanded ? all : all.slice(0, COLLAPSED_COUNT);
  const isSelected = (v: string) => selected.some((s) => s.toLowerCase() === v.toLowerCase());

  return (
    <Section
      title={title}
      action={
        all.length > COLLAPSED_COUNT ? (
          <HeaderButton
            title={expanded ? 'Show less' : `Show all ${all.length}`}
            onPress={() => setExpanded((e) => !e)}
          />
        ) : undefined
      }>
      {all.length === 0 ? (
        <Notice>None logged yet.</Notice>
      ) : (
        <View style={styles.chips}>
          {shown.map((o) => (
            <Chip
              key={o.value}
              label={o.count > 0 ? `${o.value} (${o.count})` : o.value}
              selected={isSelected(o.value)}
              onPress={() => onToggle(selected.find((s) => s.toLowerCase() === o.value.toLowerCase()) ?? o.value)}
            />
          ))}
        </View>
      )}
    </Section>
  );
}

const styles = StyleSheet.create({
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
});
