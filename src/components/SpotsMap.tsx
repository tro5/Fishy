import { AppleMaps, GoogleMaps, type CameraMoveEvent } from 'expo-maps';
import { useRef } from 'react';
import { Platform, StyleSheet, Text, View } from 'react-native';

import { nearestSpot, type Camera, type Spot } from '@/lib/spots';
import { useColors } from '@/theme';

export type SpotsMapProps = {
  spots: Spot[];
  initialCamera: Camera;
  onSelectSpot: (spot: Spot | null) => void;
};

/** Fraction of the visible map height that counts as "tapped near a pin". */
const TAP_TOLERANCE = 0.04;

function spotTitle(s: Spot) {
  return s.name ?? 'Unnamed spot';
}

function spotSnippet(s: Spot) {
  return `${s.logs.length} ${s.logs.length === 1 ? 'trip' : 'trips'}`;
}

/** Apple Maps on iOS, Google Maps on Android. See SpotsMap.web.tsx for web. */
export function SpotsMap({ spots, initialCamera, onSelectSpot }: SpotsMapProps) {
  const c = useColors();
  const visibleLatDelta = useRef(10);

  const byId = (id: string | undefined) => spots.find((s) => s.id === id) ?? null;

  const handleCameraMove = (e: CameraMoveEvent) => {
    if (e.latitudeDelta > 0) visibleLatDelta.current = e.latitudeDelta;
  };

  // Marker taps need iOS 18+, so map taps near a pin also select it.
  const handleMapClick = (e: { coordinates: { latitude?: number; longitude?: number } }) => {
    const { latitude, longitude } = e.coordinates;
    if (latitude == null || longitude == null) return;
    onSelectSpot(nearestSpot(spots, latitude, longitude, visibleLatDelta.current * TAP_TOLERANCE));
  };

  if (Platform.OS === 'ios') {
    return (
      <AppleMaps.View
        style={StyleSheet.absoluteFill}
        cameraPosition={initialCamera}
        colorScheme={AppleMaps.MapColorScheme.AUTOMATIC}
        markers={spots.map((s) => ({
          id: s.id,
          coordinates: { latitude: s.lat, longitude: s.lng },
          title: spotTitle(s),
          systemImage: 'fish.fill',
          tintColor: c.accent,
        }))}
        properties={{ isMyLocationEnabled: true }}
        uiSettings={{ myLocationButtonEnabled: true, scaleBarEnabled: true }}
        onMarkerClick={(m) => onSelectSpot(byId(m.id))}
        onMapClick={handleMapClick}
        onCameraMove={handleCameraMove}
      />
    );
  }

  if (Platform.OS === 'android') {
    return (
      <GoogleMaps.View
        style={StyleSheet.absoluteFill}
        cameraPosition={initialCamera}
        colorScheme={GoogleMaps.MapColorScheme.FOLLOW_SYSTEM}
        markers={spots.map((s) => ({
          id: s.id,
          coordinates: { latitude: s.lat, longitude: s.lng },
          title: spotTitle(s),
          snippet: spotSnippet(s),
        }))}
        properties={{ isMyLocationEnabled: true }}
        uiSettings={{ myLocationButtonEnabled: true, mapToolbarEnabled: false }}
        onMarkerClick={(m) => onSelectSpot(byId(m.id))}
        onMapClick={handleMapClick}
        onCameraMove={handleCameraMove}
      />
    );
  }

  return (
    <View style={[StyleSheet.absoluteFill, styles.unsupported]}>
      <Text style={{ color: c.textSecondary }}>Maps are only available on iOS and Android.</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  unsupported: { alignItems: 'center', justifyContent: 'center' },
});
