/** Estilo vectorial del mapa: OpenFreeMap, con datos de OpenStreetMap. */
export const MAP_STYLE_URL = 'https://tiles.openfreemap.org/styles/bright';

export interface MapPoint {
  latitude: number;
  longitude: number;
}

/** Centro de México: donde abre el mapa cuando todavía no hay un punto. */
export const MEXICO_CENTER: MapPoint = { latitude: 23.6345, longitude: -102.5528 };

/** Zoom para ver todo el país y para ver la cuadra de un punto. */
export const COUNTRY_ZOOM = 4;
export const POINT_ZOOM = 15;

/** El punto de algo que guarda coordenadas; `null` si le falta alguna. */
export function pointOf(place: {
  latitude: number | null;
  longitude: number | null;
}): MapPoint | null {
  return place.latitude !== null && place.longitude !== null
    ? { latitude: place.latitude, longitude: place.longitude }
    : null;
}
