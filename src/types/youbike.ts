export interface YouBikeStation {
  id: string;
  cityCode: string;
  cityName: string;
  name: string;
  district: string;
  address: string;
  lat: number;
  lng: number;
  total: number;
  availableBikes: number;
  yb2: number;
  eyb: number;
  emptyDocks: number;
  status: number;
  updatedAt: string;
  distanceMeters?: number;
}

export interface CitySummary {
  code: string;
  name: string;
  lat: number;
  lng: number;
  zoom: number;
  stationCount: number;
  availableBikes: number;
  eybBikes: number;
  emptyDocks: number;
}

export type LookupMode = 'rent' | 'return';

export type ActiveTab = 'explore' | 'favorites' | 'overview';

export type AvailabilityLevel = 'plenty' | 'low' | 'empty' | 'suspended';

export function getAvailabilityLevel(
  station: YouBikeStation,
  mode: LookupMode
): AvailabilityLevel {
  if (station.status !== 1) return 'suspended';
  const count = mode === 'rent' ? station.availableBikes : station.emptyDocks;
  if (count <= 0) return 'empty';
  if (count <= 4) return 'low';
  return 'plenty';
}

export function getAvailabilityLabel(level: AvailabilityLevel, mode: LookupMode): string {
  if (level === 'suspended') return '暫停營運';
  if (level === 'empty') return mode === 'rent' ? '無車可借' : '車位已滿';
  if (level === 'low') return mode === 'rent' ? '僅剩少數' : '空位不多';
  return mode === 'rent' ? '車輛充足' : '空位充足';
}

export function formatDistance(meters?: number): string {
  if (meters === undefined || Number.isNaN(meters)) return '';
  if (meters < 1000) return `${meters} m`;
  return `${(meters / 1000).toFixed(1)} km`;
}

export function formatTimeShort(updatedAt: string): string {
  if (!updatedAt) return '—';
  const match = updatedAt.match(/(\d{2}:\d{2})/);
  return match ? match[1] : updatedAt;
}

export function calculateDistanceMeters(
  lat1: number,
  lng1: number,
  lat2: number,
  lng2: number
): number {
  const R = 6371000;
  const dLat = ((lat2 - lat1) * Math.PI) / 180;
  const dLng = ((lng2 - lng1) * Math.PI) / 180;
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos((lat1 * Math.PI) / 180) *
      Math.cos((lat2 * Math.PI) / 180) *
      Math.sin(dLng / 2) *
      Math.sin(dLng / 2);
  return Math.round(R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a)));
}
