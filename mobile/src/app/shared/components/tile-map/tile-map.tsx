import { useMemo, useRef, useState } from 'react';
import { Image, PanResponder, Pressable, View } from 'react-native';
import { useT } from '../../../core/i18n/use-t';
import {
  fromWorld,
  MAP_TILES_URL,
  MapPoint,
  TILE_SIZE,
  tileUrl,
  toWorld,
} from '../../../core/utils/map';
import { AppText } from '../app-text/app-text';
import { styles } from './tile-map.styles';

const MIN_ZOOM = 5;
const MAX_ZOOM = 18;
// OpenStreetMap pide que cada app se identifique al pedir mosaicos.
const TILE_HEADERS = { 'User-Agent': 'Nitido/1.0 (app movil)' };

interface Props {
  /** Punto elegido; siempre queda al centro, bajo el marcador. */
  point: MapPoint;
  onChange: (point: MapPoint) => void;
  initialZoom?: number;
}

/**
 * Mapa de mosaicos de OpenStreetMap hecho con vistas de React Native, sin librerías nativas:
 * el marcador está fijo al centro y se arrastra el mapa.
 */
export function TileMap({ point, onChange, initialZoom = 16 }: Props) {
  const t = useT();
  const [zoom, setZoom] = useState(initialZoom);
  const [size, setSize] = useState({ width: 0, height: 0 });
  const [drag, setDrag] = useState({ x: 0, y: 0 });

  // El gesto se crea una vez; lee siempre lo último a través de esta referencia.
  const latest = useRef({ point, zoom, onChange });
  latest.current = { point, zoom, onChange };

  const pan = useMemo(
    () =>
      PanResponder.create({
        onStartShouldSetPanResponder: () => true,
        onMoveShouldSetPanResponderCapture: () => true,
        // La pantalla no debe desplazarse mientras se arrastra el mapa.
        onPanResponderTerminationRequest: () => false,
        onPanResponderMove: (_event, gesture) => setDrag({ x: gesture.dx, y: gesture.dy }),
        onPanResponderRelease: (_event, gesture) => {
          const current = latest.current;
          const center = toWorld(current.point, current.zoom);
          setDrag({ x: 0, y: 0 });
          current.onChange(
            fromWorld({ x: center.x - gesture.dx, y: center.y - gesture.dy }, current.zoom)
          );
        },
        onPanResponderTerminate: () => setDrag({ x: 0, y: 0 }),
      }),
    []
  );

  const center = toWorld(point, zoom);
  const left = center.x - drag.x - size.width / 2;
  const top = center.y - drag.y - size.height / 2;
  const tiles: { key: string; x: number; y: number }[] = [];
  if (size.width) {
    const last = 2 ** zoom - 1;
    for (
      let x = Math.floor(left / TILE_SIZE);
      x <= Math.floor((left + size.width) / TILE_SIZE);
      x++
    ) {
      for (
        let y = Math.floor(top / TILE_SIZE);
        y <= Math.floor((top + size.height) / TILE_SIZE);
        y++
      ) {
        if (x >= 0 && y >= 0 && x <= last && y <= last)
          tiles.push({ key: `${zoom}/${x}/${y}`, x, y });
      }
    }
  }

  return (
    <View
      style={styles.map}
      accessibilityLabel={t('location.mapLabel')}
      onLayout={({ nativeEvent }) =>
        setSize({ width: nativeEvent.layout.width, height: nativeEvent.layout.height })
      }
    >
      <View style={styles.fill} {...pan.panHandlers}>
        {tiles.map((tile) => (
          <Image
            key={tile.key}
            source={{ uri: tileUrl(MAP_TILES_URL, zoom, tile.x, tile.y), headers: TILE_HEADERS }}
            style={[
              styles.tile,
              { left: tile.x * TILE_SIZE - left, top: tile.y * TILE_SIZE - top },
            ]}
          />
        ))}
      </View>

      <View style={styles.pinLayer} pointerEvents="none">
        <View style={styles.pin} />
      </View>

      <View style={styles.zoom}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={t('location.zoomIn')}
          style={styles.zoomButton}
          onPress={() => setZoom(Math.min(MAX_ZOOM, zoom + 1))}
        >
          <AppText weight="bold" style={styles.zoomText}>
            +
          </AppText>
        </Pressable>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={t('location.zoomOut')}
          style={styles.zoomButton}
          onPress={() => setZoom(Math.max(MIN_ZOOM, zoom - 1))}
        >
          <AppText weight="bold" style={styles.zoomText}>
            −
          </AppText>
        </Pressable>
      </View>

      <AppText style={styles.attribution}>© OpenStreetMap</AppText>
    </View>
  );
}
