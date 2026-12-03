import { StyleSheet } from 'react-native';
import { TILE_SIZE } from '../../../core/utils/map';
import { colors, radius, themed } from '../../theme';

export const styles = themed(() =>
  StyleSheet.create({
    map: {
      height: 260,
      overflow: 'hidden',
      borderRadius: radius.lg,
      borderWidth: 1,
      borderColor: colors.border,
      backgroundColor: colors.sunken,
    },
    fill: { ...StyleSheet.absoluteFill },
    tile: { position: 'absolute', width: TILE_SIZE, height: TILE_SIZE },
    pinLayer: { ...StyleSheet.absoluteFill, alignItems: 'center', justifyContent: 'center' },
    pin: {
      width: 28,
      height: 28,
      borderRadius: 14,
      borderWidth: 3,
      borderColor: colors.white,
      backgroundColor: colors.brand,
    },
    zoom: { position: 'absolute', top: 8, left: 8, gap: 4 },
    zoomButton: {
      width: 40,
      height: 40,
      alignItems: 'center',
      justifyContent: 'center',
      borderRadius: radius.md,
      borderWidth: 1,
      borderColor: colors.border,
      backgroundColor: colors.card,
    },
    zoomText: { fontSize: 20, lineHeight: 24, color: colors.text },
    // Los mosaicos son claros también en modo oscuro: la atribución va siempre sobre blanco.
    attribution: {
      position: 'absolute',
      right: 0,
      bottom: 0,
      paddingHorizontal: 6,
      paddingVertical: 2,
      fontSize: 10,
      lineHeight: 14,
      color: colors.black,
      backgroundColor: 'rgba(255, 255, 255, 0.8)',
    },
  })
);
