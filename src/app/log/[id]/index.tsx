import { Stack, useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { useCallback, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { ConditionsView } from '@/components/ConditionsView';
import { formatCustomValue } from '@/components/CustomFieldInput';
import { PhotoGallery } from '@/components/Photos';
import { Body, Button, HeaderButton, InfoRow, Screen, Section } from '@/components/ui';
import { useSettings } from '@/context/settings';
import { listCustomFields } from '@/db/customFields';
import { getCustomValues, getLog } from '@/db/logs';
import { listPhotos } from '@/db/photos';
import type { CustomFieldDef, CustomValues, LogPhoto, LogRecord } from '@/db/types';
import { timeOfDay } from '@/lib/astro';
import { formatCoords, formatDateTime } from '@/lib/format';
import { EMPTY, formatQuantity } from '@/lib/units';
import { useColors } from '@/theme';

const WATER_LABEL = { salt: 'Saltwater', fresh: 'Freshwater', brackish: 'Brackish' } as const;

export default function LogDetailScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const db = useSQLiteContext();
  const router = useRouter();
  const c = useColors();
  const { units } = useSettings();
  const [log, setLog] = useState<LogRecord | null | undefined>(undefined);
  const [custom, setCustom] = useState<CustomValues>({});
  const [fields, setFields] = useState<CustomFieldDef[]>([]);
  const [photos, setPhotos] = useState<LogPhoto[]>([]);

  useFocusEffect(
    useCallback(() => {
      void (async () => {
        const logId = Number(id);
        setLog(await getLog(db, logId));
        setCustom(await getCustomValues(db, logId));
        setFields(await listCustomFields(db, { includeArchived: true }));
        setPhotos(await listPhotos(db, logId));
      })();
    }, [db, id]),
  );

  if (log === undefined) return <View style={{ flex: 1, backgroundColor: c.background }} />;
  if (log === null) {
    return (
      <Screen>
        <Body muted>This log no longer exists.</Body>
      </Screen>
    );
  }

  const title = log.species
    ? `${log.catch_count != null ? `${log.catch_count} × ` : ''}${log.species}`
    : 'Fishing trip';
  const tod = timeOfDay(
    new Date(log.fished_at),
    log.sunrise_at ? new Date(log.sunrise_at) : null,
    log.sunset_at ? new Date(log.sunset_at) : null,
  );
  const customRows = fields.filter((f) => custom[f.id] != null && custom[f.id] !== '');
  const tackle: [string, string | null][] = [
    ['Style', log.fishing_style],
    ['Bait', log.bait],
    ['Lure', log.lure],
    ['Rig', log.rig],
  ];

  return (
    <>
      <Stack.Screen
        options={{
          title,
          headerRight: () => (
            <HeaderButton
              title="Edit"
              onPress={() => router.push({ pathname: '/log/[id]/edit', params: { id } })}
            />
          ),
        }}
      />
      <Screen>
        <View style={styles.hero}>
          <Text style={[styles.heroTitle, { color: c.text }]}>{title}</Text>
          <Text style={[styles.heroSub, { color: c.textSecondary }]}>
            {formatDateTime(log.fished_at)} · {tod}
          </Text>
          <Text style={[styles.heroSub, { color: c.textSecondary }]} selectable>
            {log.location_name ?? formatCoords(log.latitude, log.longitude)}
          </Text>
          {log.location_description ? (
            <Text style={[styles.heroSub, { color: c.text }]} selectable>
              {log.location_description}
            </Text>
          ) : null}
        </View>

        <PhotoGallery
          photos={photos}
          onOpen={(index) =>
            router.push({ pathname: '/log/[id]/photos', params: { id, index: String(index) } })
          }
        />

        <Section title="Water">
          <InfoRow label="Type" value={log.water_type ? WATER_LABEL[log.water_type] : EMPTY} />
          <InfoRow label="Depth" value={formatQuantity('depth', log.water_depth_m, units)} />
          <InfoRow label="Water temp" value={formatQuantity('temp', log.water_temp_c, units)} />
        </Section>

        <ConditionsView log={log} />

        <Section title="Tackle">
          {tackle.map(([label, value]) => (
            <InfoRow key={label} label={label} value={value ?? EMPTY} />
          ))}
        </Section>

        {customRows.length > 0 && (
          <Section title="Custom fields">
            {customRows.map((f) => (
              <InfoRow key={f.id} label={f.name} value={formatCustomValue(f, custom[f.id]!)} />
            ))}
          </Section>
        )}

        {log.notes ? (
          <Section title="Notes">
            <Body>{log.notes}</Body>
          </Section>
        ) : null}

        <Section title="Location">
          <InfoRow label="Coordinates" value={formatCoords(log.latitude, log.longitude)} />
          {log.latitude != null && log.longitude != null && (
            <Button
              variant="secondary"
              title="Show on map"
              onPress={() =>
                router.push({
                  pathname: '/map',
                  params: { lat: String(log.latitude), lng: String(log.longitude) },
                })
              }
            />
          )}
        </Section>
      </Screen>
    </>
  );
}

const styles = StyleSheet.create({
  hero: { gap: 4, paddingHorizontal: 4 },
  heroTitle: { fontSize: 26, fontWeight: '700' },
  heroSub: { fontSize: 15 },
});
