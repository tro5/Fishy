import { AppleMaps, GoogleMaps, type CameraMoveEvent } from 'expo-maps';
import { useRef } from 'react';
import { Platform, StyleSheet } from 'react-native';

import { nearestSpot, type Camera, type Spot } from '@/lib/spots';
import { useColors } from '@/theme';

export type LocationPickerMapProps = {
  initialCamera: Camera;
  spots: Spot[];
  selected: { lat: number; lng: number } | null;
  /** `spot` is set when the tap snapped to one of the user's existing spots. */
  onPick: (lat: number, lng: number, spot: Spot | null) => void;
};

const SPOT_CIRCLE_RADIUS_M = 80;
/** Fraction of the visible map height that counts as tapping an existing spot. */
const SNAP_TOLERANCE = 0.03;
const PICK_ID = 'picked';

/** Tap-to-pick map. Existing spots are drawn as circles and taps near them snap to them. */
export function LocationPickerMap({ initialCamera, spots, selected, onPick }: LocationPickerMapProps) {
  const c = useColors();
  const visibleLatDelta = useRef(0.05);

  const handleCameraMove = (e: CameraMoveEvent) => {
    if (e.latitudeDelta > 0) visibleLatDelta.current = e.latitudeDelta;
  };

  const handleTap = (e: { coordinates: { latitude?: number; longitude?: number } }) => {
    const { latitude, longitude } = e.coordinates;
    if (latitude == null || longitude == null) return;
    const spot = nearestSpot(spots, latitude, longitude, visibleLatDelta.current * SNAP_TOLERANCE);
    if (spot) onPick(spot.lat, spot.lng, spot);
    else onPick(latitude, longitude, null);
  };

  const handleCircleTap = (id: string | undefined) => {
    const spot = spots.find((s) => s.id === id);
    if (spot) onPick(spot.lat, spot.lng, spot);
  };

  const circles = spots.map((s) => ({
    id: s.id,
    center: { latitude: s.lat, longitude: s.lng },
    radius: SPOT_CIRCLE_RADIUS_M,
    color: `${c.accent}40`,
    lineColor: c.accent,
    lineWidth: 2,
  }));
  const pickCoordinates = selected ? { latitude: selected.lat, longitude: selected.lng } : null;

  if (Platform.OS === 'ios') {
    return (
      <AppleMaps.View
        style={StyleSheet.absoluteFill}
        cameraPosition={initialCamera}
        colorScheme={AppleMaps.MapColorScheme.AUTOMATIC}
        circles={circles}
        markers={
          pickCoordinates
            ? [{ id: PICK_ID, coordinates: pickCoordinates, systemImage: 'mappin', tintColor: c.danger }]
            : []
        }
        properties={{ isMyLocationEnabled: true }}
        uiSettings={{ myLocationButtonEnabled: true, scaleBarEnabled: true }}
        onMapClick={handleTap}
        onCircleClick={(circle) => handleCircleTap(circle.id)}
        onCameraMove={handleCameraMove}
      />
    );
  }

  return (
    <GoogleMaps.View
      style={StyleSheet.absoluteFill}
      cameraPosition={initialCamera}
      colorScheme={GoogleMaps.MapColorScheme.FOLLOW_SYSTEM}
      circles={circles}
      markers={pickCoordinates ? [{ id: PICK_ID, coordinates: pickCoordinates }] : []}
      properties={{ isMyLocationEnabled: true }}
      uiSettings={{ myLocationButtonEnabled: true, mapToolbarEnabled: false }}
      onMapClick={handleTap}
      onCircleClick={(circle) => handleCircleTap(circle.id)}
      onCameraMove={handleCameraMove}
    />
  );
}
