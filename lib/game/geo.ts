export type LatLng = { lat: number; lng: number };

const EARTH_RADIUS_M = 6371000;

/** Great-circle distance in meters. */
export function distanceMeters(a: LatLng, b: LatLng): number {
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const dLat = toRad(b.lat - a.lat);
  const dLng = toRad(b.lng - a.lng);
  const sinLat = Math.sin(dLat / 2);
  const sinLng = Math.sin(dLng / 2);
  const h = sinLat * sinLat + Math.cos(toRad(a.lat)) * Math.cos(toRad(b.lat)) * sinLng * sinLng;
  return 2 * EARTH_RADIUS_M * Math.asin(Math.min(1, Math.sqrt(h)));
}

/** True if `point` is within `radiusM` of any of `centers`. */
export function isNearAny(point: LatLng, centers: readonly LatLng[], radiusM: number): boolean {
  return centers.some((c) => distanceMeters(point, c) <= radiusM);
}
