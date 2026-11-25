/**
 * Hands a location chosen on the map back to the log form. Expo Router screens
 * can't return values, so the picker stores it here and the form takes it on focus.
 */
export type PickedLocation = {
  lat: number;
  lng: number;
  name: string | null;
  /** Set when the user reused one of their spots that has a description. */
  description: string | null;
};

let pending: PickedLocation | null = null;

export function setPickedLocation(location: PickedLocation): void {
  pending = location;
}

export function takePickedLocation(): PickedLocation | null {
  const location = pending;
  pending = null;
  return location;
}
