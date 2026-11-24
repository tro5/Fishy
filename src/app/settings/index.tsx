import { useRouter } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { useState } from 'react';
import { Pressable, StyleSheet, Text } from 'react-native';

import { Button, Divider, Label, Notice, Screen, Section, Segmented } from '@/components/ui';
import { useSettings } from '@/context/settings';
import type { UnitSystem } from '@/lib/units';
import { syncTideStations } from '@/services/tides';
import { useColors } from '@/theme';

export default function SettingsScreen() {
  const db = useSQLiteContext();
  const { units, setUnits } = useSettings();
  const [syncing, setSyncing] = useState(false);
  const [syncMessage, setSyncMessage] = useState<string | null>(null);

  const refreshStations = async () => {
    setSyncing(true);
    setSyncMessage(null);
    try {
      const n = await syncTideStations(db);
      setSyncMessage(`Downloaded ${n.toLocaleString()} NOAA tide stations.`);
    } catch (e) {
      setSyncMessage(`Couldn't download stations: ${e instanceof Error ? e.message : String(e)}`);
    } finally {
      setSyncing(false);
    }
  };

  return (
    <Screen>
      <Section title="Units">
        <Segmented<UnitSystem>
          options={[
            { value: 'imperial', label: 'Imperial (°F, ft, mph)' },
            { value: 'metric', label: 'Metric (°C, m, km/h)' },
          ]}
          value={units}
          onChange={(v) => v && setUnits(v)}
        />
      </Section>

      <Section title="Logging">
        <NavRow title="Gear lists (styles, baits, lures, rigs)" href="/settings/gear" />
        <Divider />
        <NavRow title="Custom fields" href="/settings/fields" />
      </Section>

      <Section title="Tide stations">
        <Label>NOAA tide predictions (US only)</Label>
        <Notice>
          The station list downloads automatically the first time you log near the coast and
          refreshes monthly. Stations within 25 miles of your spot are used.
        </Notice>
        <Button title="Refresh station list" variant="secondary" loading={syncing} onPress={refreshStations} />
        {syncMessage ? <Notice>{syncMessage}</Notice> : null}
      </Section>

      <Section title="Data sources">
        <Notice>
          Weather and ocean data from Open-Meteo (open-meteo.com, CC BY 4.0). Tide predictions from
          NOAA CO-OPS. Sun and moon are calculated on your device.
        </Notice>
      </Section>
    </Screen>
  );
}

function NavRow({ title, href }: { title: string; href: '/settings/gear' | '/settings/fields' }) {
  const router = useRouter();
  const c = useColors();
  return (
    <Pressable onPress={() => router.push(href)} style={styles.navRow} accessibilityRole="button">
      <Text style={[styles.navText, { color: c.text }]}>{title}</Text>
      <Text style={[styles.navText, { color: c.textSecondary }]}>›</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  navRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', minHeight: 32 },
  navText: { fontSize: 16 },
});
