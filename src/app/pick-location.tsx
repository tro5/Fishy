import * as Location from 'expo-location';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { useEffect, useRef, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { LocationPickerMap } from '@/components/LocationPickerMap';
import { Button } from '@/components/ui';
import { listLogs } from '@/db/logs';
import { formatCoords } from '@/lib/format';
import { setPickedLocation } from '@/lib/pickedLocation';
import { cameraForSpots, groupIntoSpots, type Camera, type Spot } from '@/lib/spots';
import { defaultSpotName } from '@/services/spotNames';
import { radius, spacing, useColors } from '@/theme';

const FOCUS_ZOOM = 14;
const CURRENT_POSITION_ZOOM = 12;

type Selection = {
  lat: number;
  lng: number;
  name: string | null;
  description: string | null;
  isSpot: boolean;
};

function parseCoord(value: string | undefined): number | null {
  if (!value) return null;
  const n = Number(value);
  return Number.isFinite(n) ? n : null;
}

export default function PickLocationScreen() {
  const db = useSQLiteContext();
  const router = useRouter();
  const c = useColors();
  const insets = useSafeAreaInsets();
  const params = useLocalSearchParams<{ lat?: string; lng?: string; name?: string }>();
  const [spots, setSpots] = useState<Spot[]>([]);
  const [camera, setCamera] = useState<Camera | null>(null);
  const [selection, setSelection] = useState<Selection | null>(null);
  const [naming, setNaming] = useState(false);
  const pickCount = useRef(0);

  useEffect(() => {
    void (async () => {
      const grouped = groupIntoSpots(await listLogs(db));
      setSpots(grouped);

      const lat = parseCoord(params.lat);
      const lng = parseCoord(params.lng);
      if (lat != null && lng != null) {
        setSelection({ lat, lng, name: params.name || null, description: null, isSpot: false });
        setCamera({ coordinates: { latitude: lat, longitude: lng }, zoom: FOCUS_ZOOM });
        return;
      }
      // No starting point: try where the user is (without prompting), then their spots.
      try {
        const { status } = await Location.getForegroundPermissionsAsync();
        if (status === 'granted') {
          const pos = await Location.getLastKnownPositionAsync();
          if (pos) {
            setCamera({
              coordinates: { latitude: pos.coords.latitude, longitude: pos.coords.longitude },
              zoom: CURRENT_POSITION_ZOOM,
            });
            return;
          }
        }
      } catch {
        // Fall through to spots.
      }
      setCamera(cameraForSpots(grouped));
    })();
  }, [db, params.lat, params.lng, params.name]);

  const handlePick = async (lat: number, lng: number, spot: Spot | null) => {
    const pick = ++pickCount.current;
    if (spot) {
      setSelection({ lat, lng, name: spot.name, description: spot.description, isSpot: true });
      setNaming(false);
      return;
    }
    setSelection({ lat, lng, name: null, description: null, isSpot: false });
    setNaming(true);
    const name = await defaultSpotName(db, lat, lng);
    // Ignore the result if the user has tapped somewhere else since.
    if (pick !== pickCount.current) return;
    setSelection({ lat, lng, name, description: null, isSpot: false });
    setNaming(false);
  };

  const confirm = () => {
    if (!selection) return;
    const { lat, lng, name, description } = selection;
    setPickedLocation({ lat, lng, name, description });
    router.back();
  };

  return (
    <View style={{ flex: 1, backgroundColor: c.background }}>
      {camera && (
        <LocationPickerMap
          initialCamera={camera}
          spots={spots}
          selected={selection}
          onPick={handlePick}
        />
      )}

      <View
        style={[
          styles.panel,
          { backgroundColor: c.surface, borderColor: c.border, paddingBottom: insets.bottom + spacing.md },
        ]}>
        {selection ? (
          <>
            <Text style={[styles.title, { color: c.text }]} numberOfLines={1}>
              {selection.name ?? (naming ? 'Looking up place…' : 'Unnamed pin — name it in the log')}
            </Text>
            <Text style={{ color: c.textSecondary, fontSize: 14 }}>
              {selection.isSpot ? 'One of your spots · ' : ''}
              {formatCoords(selection.lat, selection.lng)}
            </Text>
            {selection.description ? (
              <Text style={{ color: c.text, fontSize: 14 }} numberOfLines={2}>
                {selection.description}
              </Text>
            ) : null}
            <Button title="Use this location" onPress={confirm} />
          </>
        ) : (
          <Text style={{ color: c.textSecondary, fontSize: 15, lineHeight: 21 }}>
            Tap the map to drop a pin. Tap a circle to reuse one of your spots.
          </Text>
        )}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  panel: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    borderTopLeftRadius: radius.md + 4,
    borderTopRightRadius: radius.md + 4,
    borderWidth: StyleSheet.hairlineWidth,
    padding: spacing.lg,
    gap: spacing.sm,
    shadowColor: '#000',
    shadowOpacity: 0.15,
    shadowRadius: 10,
    elevation: 8,
  },
  title: { fontSize: 19, fontWeight: '700' },
});
