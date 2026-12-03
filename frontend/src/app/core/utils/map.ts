/** Plantilla de los mosaicos del mapa (OpenStreetMap), con {z}, {x} y {y}. */
export const MAP_TILES_URL = 'https://tile.openstreetmap.org/{z}/{x}/{y}.png';

/** Lado de un mosaico de mapa, en puntos de pantalla. */
export const TILE_SIZE = 256;

export interface MapPoint {
  latitude: number;
  longitude: number;
}

/** Centro de México: donde abre el mapa cuando todavía no hay un punto. */
export const MEXICO_CENTER: MapPoint = { latitude: 23.6345, longitude: -102.5528 };

/** Posición de un punto en el "mapa mundial" de ese zoom, en puntos (proyección Web Mercator). */
export function toWorld(point: MapPoint, zoom: number): { x: number; y: number } {
  const scale = TILE_SIZE * 2 ** zoom;
  const sin = Math.sin((point.latitude * Math.PI) / 180);
  return {
    x: ((point.longitude + 180) / 360) * scale,
    y: (0.5 - Math.log((1 + sin) / (1 - sin)) / (4 * Math.PI)) * scale,
  };
}

export function fromWorld(world: { x: number; y: number }, zoom: number): MapPoint {
  const scale = TILE_SIZE * 2 ** zoom;
  const n = Math.PI * (1 - (2 * world.y) / scale);
  return {
    latitude: (Math.atan(Math.sinh(n)) * 180) / Math.PI,
    longitude: (world.x / scale) * 360 - 180,
  };
}

export function tileUrl(template: string, zoom: number, x: number, y: number): string {
  return template.replace('{z}', String(zoom)).replace('{x}', String(x)).replace('{y}', String(y));
}

/** El punto de algo que guarda coordenadas; `null` si le falta alguna. */
export function pointOf(place: {
  latitude: number | null;
  longitude: number | null;
}): MapPoint | null {
  return place.latitude !== null && place.longitude !== null
    ? { latitude: place.latitude, longitude: place.longitude }
    : null;
}
