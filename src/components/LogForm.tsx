import { Stack, useFocusEffect, useRouter } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { ActivityIndicator, Alert, StyleSheet, View } from 'react-native';

import { listCustomFields } from '@/db/customFields';
import { listGear } from '@/db/gear';
import {
  GEAR_KINDS,
  type CustomFieldDef,
  type CustomValues,
  type GearKind,
  type LogDraft,
  type PhotoDraft,
  type WaterType,
} from '@/db/types';
import { formatCoords, formatDateTime } from '@/lib/format';
import { takePickedLocation } from '@/lib/pickedLocation';
import { fetchConditions } from '@/services/conditions';
import { getCurrentPosition } from '@/services/location';
import { defaultSpotName } from '@/services/spotNames';
import { useColors } from '@/theme';

import { ConditionsView } from './ConditionsView';
import { CustomFieldInput } from './CustomFieldInput';
import { DateTimeField } from './DateTimeField';
import { GearField } from './GearField';
import { NumberField } from './NumberField';
import { PhotoField } from './Photos';
import {
  Body,
  Button,
  HeaderButton,
  Notice,
  Screen,
  Section,
  Segmented,
  TextField,
} from './ui';

const WATER_TYPES: { value: WaterType; label: string }[] = [
  { value: 'salt', label: 'Salt' },
  { value: 'brackish', label: 'Brackish' },
  { value: 'fresh', label: 'Fresh' },
];

const GEAR_FIELD: Record<GearKind, 'fishing_style' | 'bait' | 'lure' | 'rig'> = {
  style: 'fishing_style',
  bait: 'bait',
  lure: 'lure',
  rig: 'rig',
};

/** Identifies the inputs that conditions depend on, to detect stale lookups. */
function conditionsKey(d: LogDraft): string {
  return [d.latitude?.toFixed(3), d.longitude?.toFixed(3), d.fished_at.slice(0, 13), d.water_type].join('|');
}

export function LogForm({
  initialDraft,
  initialCustom,
  initialPhotos,
  isNew,
  onSubmit,
  footer,
}: {
  initialDraft: LogDraft;
  initialCustom: CustomValues;
  initialPhotos: PhotoDraft[];
  isNew: boolean;
  onSubmit: (draft: LogDraft, custom: CustomValues, photos: PhotoDraft[]) => Promise<void>;
  footer?: ReactNode;
}) {
  const db = useSQLiteContext();
  const router = useRouter();
  const c = useColors();
  const [draft, setDraft] = useState(initialDraft);
  const [custom, setCustom] = useState<CustomValues>(initialCustom);
  const [photos, setPhotos] = useState<PhotoDraft[]>(initialPhotos);
  const [fields, setFields] = useState<CustomFieldDef[]>([]);
  const [gear, setGear] = useState<Record<GearKind, string[]>>({ style: [], bait: [], lure: [], rig: [] });
  const [locating, setLocating] = useState(isNew);
  const [fetching, setFetching] = useState(false);
  const [messages, setMessages] = useState<string[]>([]);
  const [fetchedKey, setFetchedKey] = useState<string | null>(
    initialDraft.conditions_fetched_at ? conditionsKey(initialDraft) : null,
  );
  const [saving, setSaving] = useState(false);

  const set = (patch: Partial<LogDraft>) => setDraft((d) => ({ ...d, ...patch }));

  // Latest draft for async work that resumes after an await.
  const draftRef = useRef(draft);
  useEffect(() => {
    draftRef.current = draft;
  });

  // Bumped whenever the user sets the location themselves, so a slow automatic
  // GPS lookup that finishes afterwards doesn't overwrite their choice.
  const locationVersion = useRef(0);
  const setLocationManually = (patch: Partial<LogDraft>) => {
    locationVersion.current += 1;
    set(patch);
  };

  const runFetch = async (d: LogDraft) => {
    setFetching(true);
    setMessages([]);
    try {
      const { values, errors } = await fetchConditions(db, {
        lat: d.latitude,
        lng: d.longitude,
        at: new Date(d.fished_at),
        waterType: d.water_type,
      });
      setDraft((cur) => {
        const next = { ...cur, ...values };
        // Pre-fill water temp from sea surface temp if the user hasn't entered one.
        if (cur.water_temp_c == null && values.sea_surface_temp_c != null) {
          next.water_temp_c = values.sea_surface_temp_c;
        }
        return next;
      });
      setFetchedKey(conditionsKey(d));
      setMessages(errors);
    } finally {
      setFetching(false);
    }
  };

  // On focus: apply a location chosen on the map, and reload settings-driven
  // lists (custom fields, gear) in case they were edited.
  useFocusEffect(
    useCallback(() => {
      const picked = takePickedLocation();
      if (picked) {
        locationVersion.current += 1;
        const next: LogDraft = {
          ...draftRef.current,
          latitude: picked.lat,
          longitude: picked.lng,
          location_name: picked.name ?? draftRef.current.location_name,
          location_description: picked.description ?? draftRef.current.location_description,
        };
        setDraft(next);
        void runFetch(next);
      }
      void (async () => {
        const all = await listCustomFields(db, { includeArchived: true });
        // Show archived fields only if this log already has a value for them.
        setFields(all.filter((f) => !f.archived || initialCustom[f.id] != null));
        const items = await listGear(db);
        const grouped: Record<GearKind, string[]> = { style: [], bait: [], lure: [], rig: [] };
        for (const g of items) grouped[g.kind]?.push(g.name);
        setGear(grouped);
      })();
      // runFetch is recreated each render; it only uses setters and its argument.
      // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [db, initialCustom]),
  );

  const locate = (thenFetch: boolean) => {
    setLocating(true);
    locationVersion.current += 1;
    return locateNow(thenFetch);
  };

  /** Caller is responsible for setting `locating` to true first. */
  const locateNow = async (thenFetch: boolean) => {
    const version = locationVersion.current;
    try {
      const { lat, lng } = await getCurrentPosition();
      if (version !== locationVersion.current) return; // User picked a location meanwhile.
      const name = draftRef.current.location_name || (await defaultSpotName(db, lat, lng));
      if (version !== locationVersion.current) return;
      const base = draftRef.current;
      const next: LogDraft = {
        ...base,
        latitude: lat,
        longitude: lng,
        // The user may have typed a name while we were geocoding.
        location_name: base.location_name || name,
      };
      setDraft(next);
      if (thenFetch) await runFetch(next);
    } catch (e) {
      setMessages([e instanceof Error ? e.message : String(e)]);
    } finally {
      setLocating(false);
    }
  };

  // New logs: grab location and conditions right away (`locating` starts true).
  useEffect(() => {
    if (isNew) void locateNow(true);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const save = async () => {
    setSaving(true);
    try {
      let name = draft.location_name?.trim() || null;
      // Every spot needs a name: default to an existing nearby spot or the map's name.
      if (!name && draft.latitude != null && draft.longitude != null) {
        name = await defaultSpotName(db, draft.latitude, draft.longitude);
      }
      if (!name) {
        Alert.alert(
          'Name this spot',
          draft.latitude != null && draft.longitude != null
            ? "Couldn't get a place name from the map. Type a name for this spot."
            : 'Type a spot name, or pick a location so one can be filled in from the map.',
        );
        setSaving(false);
        return;
      }
      const finalDraft: LogDraft = {
        ...draft,
        location_name: name,
        location_description: draft.location_description?.trim() || null,
      };
      setDraft(finalDraft);
      await onSubmit(finalDraft, custom, photos);
    } catch (e) {
      Alert.alert('Could not save', e instanceof Error ? e.message : String(e));
      setSaving(false);
    }
  };

  const stale = fetchedKey != null && fetchedKey !== conditionsKey(draft);
  const showOceanInputs =
    draft.water_type !== 'fresh' && (draft.wave_height_m != null || draft.sea_surface_temp_c != null);

  return (
    <>
      <Stack.Screen
        options={{
          headerRight: () =>
            saving ? <ActivityIndicator color={c.accent} /> : <HeaderButton title="Save" onPress={save} />,
        }}
      />
      <Screen>
        <Section title="When & where">
          <DateTimeField
            label="Date & time"
            value={new Date(draft.fished_at)}
            onChange={(d) => set({ fished_at: d.toISOString() })}
          />
          <TextField
            label="Spot name (required)"
            value={draft.location_name ?? ''}
            onChangeText={(t) => set({ location_name: t || null })}
            placeholder="Leave blank to use the map's name"
          />
          <TextField
            label="Spot description"
            value={draft.location_description ?? ''}
            onChangeText={(t) => set({ location_description: t || null })}
            placeholder="e.g. East of the big rock, 30 yd off the point"
            multiline
            style={{ minHeight: 64 }}
          />
          <View style={styles.row}>
            <NumberField
              label="Latitude"
              value={draft.latitude}
              onChange={(v) => setLocationManually({ latitude: v })}
              allowNegative
            />
            <NumberField
              label="Longitude"
              value={draft.longitude}
              onChange={(v) => setLocationManually({ longitude: v })}
              allowNegative
            />
          </View>
          <View style={styles.row}>
            <View style={styles.flexButton}>
              <Button
                variant="secondary"
                title="Pick on map"
                onPress={() =>
                  router.push({
                    pathname: '/pick-location',
                    params:
                      draft.latitude != null && draft.longitude != null
                        ? {
                            lat: String(draft.latitude),
                            lng: String(draft.longitude),
                            name: draft.location_name ?? '',
                          }
                        : {},
                  })
                }
              />
            </View>
            <View style={styles.flexButton}>
              <Button
                variant="secondary"
                title="Current location"
                loading={locating}
                onPress={() => locate(false)}
              />
            </View>
          </View>
          <View style={{ gap: 6 }}>
            <Body muted>Water</Body>
            <Segmented
              options={WATER_TYPES}
              value={draft.water_type}
              onChange={(v) => set({ water_type: v })}
              allowDeselect
            />
          </View>
        </Section>

        <Section
          title="Conditions"
          action={
            <HeaderButton
              title={fetchedKey ? 'Refresh' : 'Look up'}
              onPress={() => runFetch(draft)}
            />
          }>
          {fetching || locating ? (
            <View style={styles.loading}>
              <ActivityIndicator color={c.accent} />
              <Body muted>
                {fetching ? 'Looking up weather, tides & ocean…' : 'Finding your location…'}
              </Body>
            </View>
          ) : fetchedKey ? (
            <Notice>
              Auto-filled for {formatCoords(draft.latitude, draft.longitude)} at{' '}
              {formatDateTime(draft.fished_at)}. Edit anything that doesn&apos;t match what you saw.
            </Notice>
          ) : (
            <Notice>Tap “Look up” to fill in weather, tides and ocean conditions.</Notice>
          )}
          {stale && !fetching && (
            <Notice tone="warning">Time, place or water type changed — tap Refresh to update.</Notice>
          )}
          {messages.map((m) => (
            <Notice key={m} tone="warning">
              {m}
            </Notice>
          ))}
          <View style={styles.row}>
            <NumberField
              label="Air temp"
              quantity="temp"
              value={draft.air_temp_c}
              onChange={(v) => set({ air_temp_c: v })}
              allowNegative
            />
            <NumberField
              label="Wind"
              quantity="speed"
              value={draft.wind_speed_kmh}
              onChange={(v) => set({ wind_speed_kmh: v })}
            />
          </View>
          <View style={styles.row}>
            <NumberField
              label="Pressure"
              quantity="pressure"
              value={draft.pressure_hpa}
              onChange={(v) => set({ pressure_hpa: v })}
            />
            <View style={{ flexGrow: 1, flexBasis: 0, minWidth: 120 }} />
          </View>
          {showOceanInputs && (
            <View style={styles.row}>
              <NumberField
                label="Wave height"
                quantity="wave"
                value={draft.wave_height_m}
                onChange={(v) => set({ wave_height_m: v })}
              />
              <NumberField
                label="Sea surface temp"
                quantity="temp"
                value={draft.sea_surface_temp_c}
                onChange={(v) => set({ sea_surface_temp_c: v })}
              />
            </View>
          )}
        </Section>

        {fetchedKey && <ConditionsView log={draft} hideEditable />}

        <Section title="Water">
          <View style={styles.row}>
            <NumberField
              label="Depth"
              quantity="depth"
              value={draft.water_depth_m}
              onChange={(v) => set({ water_depth_m: v })}
            />
            <NumberField
              label="Water temp"
              quantity="temp"
              value={draft.water_temp_c}
              onChange={(v) => set({ water_temp_c: v })}
              allowNegative
            />
          </View>
        </Section>

        <Section title="Catch">
          <View style={styles.row}>
            <View style={{ flexGrow: 2, flexBasis: 0, minWidth: 160 }}>
              <TextField
                label="Species"
                value={draft.species ?? ''}
                onChangeText={(t) => set({ species: t || null })}
                placeholder="e.g. Redfish"
              />
            </View>
            <NumberField
              label="Count"
              integer
              value={draft.catch_count}
              onChange={(v) => set({ catch_count: v })}
            />
          </View>
        </Section>

        <Section title="Photos">
          <PhotoField photos={photos} onChange={setPhotos} />
        </Section>

        <Section title="Tackle">
          {GEAR_KINDS.map(({ kind, label }) => (
            <GearField
              key={kind}
              label={label}
              options={gear[kind]}
              value={draft[GEAR_FIELD[kind]]}
              onChange={(v) => set({ [GEAR_FIELD[kind]]: v })}
            />
          ))}
        </Section>

        <Section
          title="Custom fields"
          action={
            <HeaderButton title="Manage" onPress={() => router.push('/settings/fields')} />
          }>
          {fields.length === 0 ? (
            <Notice>
              Track anything else — water clarity, line weight, fish length — by adding your own fields.
            </Notice>
          ) : (
            fields.map((f) => (
              <CustomFieldInput
                key={f.id}
                field={f}
                value={custom[f.id] ?? null}
                onChange={(v) => setCustom((cur) => ({ ...cur, [f.id]: v }))}
              />
            ))
          )}
        </Section>

        <Section title="Notes">
          <TextField
            value={draft.notes ?? ''}
            onChangeText={(t) => set({ notes: t || null })}
            placeholder="What worked, what didn't…"
            multiline
          />
        </Section>

        {footer}
      </Screen>
    </>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', flexWrap: 'wrap', gap: 12 },
  loading: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  flexButton: { flexGrow: 1, flexBasis: 0, minWidth: 140 },
});
