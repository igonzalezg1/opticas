import { ViewStyle } from 'react-native';

/** Escala de espaciado: 4, 8, 12, 16, 24, 32, 48, 64. */
export const space = {
  xs: 4,
  sm: 8,
  md: 12,
  lg: 16,
  xl: 24,
  xxl: 32,
  xxxl: 48,
  huge: 64,
} as const;

/** Margen lateral de las pantallas y separación entre bloques de la app. */
export const gutter = 20;
export const blockGap = 24;
export const itemGap = 12;

export const radius = { sm: 8, md: 12, lg: 16, pill: 999 } as const;

/** Alto de los controles táctiles. */
export const control = { button: 52, buttonSm: 40, input: 48 } as const;

/** Sombras neutras y bajas; nunca de color. */
export const shadow = {
  card: {
    shadowColor: '#101828',
    shadowOpacity: 0.07,
    shadowRadius: 14,
    shadowOffset: { width: 0, height: 6 },
    elevation: 2,
  },
  raised: {
    shadowColor: '#101828',
    shadowOpacity: 0.12,
    shadowRadius: 24,
    shadowOffset: { width: 0, height: 12 },
    elevation: 6,
  },
} satisfies Record<string, ViewStyle>;

export const fill = {
  position: 'absolute',
  top: 0,
  right: 0,
  bottom: 0,
  left: 0,
} as const;
