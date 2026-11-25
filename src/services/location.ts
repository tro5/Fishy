import * as Location from 'expo-location';
import { Platform } from 'react-native';

export type CurrentPlace = { lat: number; lng: number; name: string | null };

export async function getCurrentPlace(): Promise<CurrentPlace> {
  const { status } = await Location.requestForegroundPermissionsAsync();
  if (status !== 'granted') {
    throw new Error('Location permission was denied. You can enter coordinates by hand.');
  }

  const position =
    (await Location.getLastKnownPositionAsync({ maxAge: 60_000, requiredAccuracy: 200 })) ??
    (await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced }));

  const { latitude: lat, longitude: lng } = position.coords;
  return { lat, lng, name: await placeName(lat, lng) };
}

/** Best-effort reverse geocode. Not available on web. */
export async function placeName(lat: number, lng: number): Promise<string | null> {
  if (Platform.OS === 'web') return null;
  try {
    const [a] = await Location.reverseGeocodeAsync({ latitude: lat, longitude: lng });
    if (!a) return null;
    const parts = [a.name && a.name !== a.street ? a.name : null, a.city, a.region].filter(Boolean);
    return parts.length ? parts.join(', ') : null;
  } catch {
    return null;
  }
}
