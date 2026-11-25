/**
 * Hand-off between the location picker screen and the log form. Expo Router
 * has no "return a result" API, so the picker stores the choice here and the
 * form takes it when it regains focus.
 */
export type PickedLocation = { lat: number; lng: number; name: string | null };

let pending: PickedLocation | null = null;

export function setPickedLocation(location: PickedLocation): void {
  pending = location;
}

/** Returns and clears the pending pick, if any. */
export function takePickedLocation(): PickedLocation | null {
  const location = pending;
  pending = null;
  return location;
}
