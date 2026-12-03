import { useEffect, useMemo, useRef } from 'react';
import { StyleSheet, View } from 'react-native';
import { WebView, WebViewMessageEvent } from 'react-native-webview';
import { useT } from '../../../core/i18n/use-t';
import { MapPoint } from '../../../core/utils/map';
import { colors, radius, themed } from '../../theme';
import { mapHtml } from './map-html';

interface Props {
  /** Punto elegido; siempre queda al centro, bajo el marcador. */
  point: MapPoint;
  onChange: (point: MapPoint) => void;
}

const samePoint = (a: MapPoint, b: MapPoint) =>
  Math.abs(a.latitude - b.latitude) < 1e-7 && Math.abs(a.longitude - b.longitude) < 1e-7;

/**
 * Mapa vectorial (MapLibre en un WebView) para marcar un punto: el marcador está fijo al
 * centro y se arrastra el mapa.
 */
export function MapPicker({ point, onChange }: Props) {
  const t = useT();
  const web = useRef<{ injectJavaScript: (script: string) => void } | null>(null);
  /** Lo último que el mapa ya muestra: evita regresarle el punto que él mismo avisó. */
  const shown = useRef(point);
  // La página se arma una sola vez; los cambios posteriores llegan por `setPoint`.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const html = useMemo(() => mapHtml(point, colors.brand, colors.sunken), []);

  useEffect(() => {
    if (samePoint(point, shown.current)) return;
    shown.current = point;
    web.current?.injectJavaScript(
      `window.setPoint && window.setPoint(${point.latitude}, ${point.longitude}); true;`
    );
  }, [point]);

  const onMessage = (event: WebViewMessageEvent) => {
    try {
      const moved = JSON.parse(event.nativeEvent.data) as MapPoint;
      if (typeof moved.latitude !== 'number' || typeof moved.longitude !== 'number') return;
      shown.current = moved;
      onChange(moved);
    } catch {
      // Un mensaje que no es del mapa se ignora.
    }
  };

  return (
    <View style={styles.map} accessibilityLabel={t('location.mapLabel')}>
      <WebView
        ref={(instance) => {
          web.current = instance;
        }}
        source={{ html }}
        originWhitelist={['*']}
        onMessage={onMessage}
        javaScriptEnabled
        domStorageEnabled
        scrollEnabled={false}
        nestedScrollEnabled
        style={styles.web}
      />
    </View>
  );
}

const styles = themed(() =>
  StyleSheet.create({
    map: {
      height: 280,
      overflow: 'hidden',
      borderRadius: radius.lg,
      borderWidth: 1,
      borderColor: colors.border,
      backgroundColor: colors.sunken,
    },
    web: { flex: 1, backgroundColor: 'transparent' },
  })
);
