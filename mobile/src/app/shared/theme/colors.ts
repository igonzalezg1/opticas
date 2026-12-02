/**
 * Tokens de color de Nítido según el sistema de diseño de Zelunko
 * (`Zelunko/docs/sistema-de-diseno.md`). Son los mismos valores que la web
 * (`frontend/src/styles.css`): si cambias uno, cambia el otro. Base clara; el violeta (`brand`)
 * queda para el héroe y los botones oscuros, y el ámbar solo como acento.
 */
const light = {
  brand: '#33207A',
  brandStrong: '#1A1040',
  /** El violeta de marca cuando es texto, ícono o borde y no relleno. */
  brandText: '#33207A',
  accent: '#FFC233',
  /** El acento oscurecido ~4 %, para el estado presionado. */
  accentPressed: '#F5B51F',
  /** Ámbar oscuro para texto chico sobre fondo claro: el acento puro no se lee. */
  accentText: '#8A5B00',
  /** Tinta sobre el ámbar: el blanco no cumple AA. */
  onAccent: '#1A1040',
  accentSoft: '#FFF5D9',

  bg: '#FFFFFF',
  /** Tarjetas, hojas, campos y chips: lo que va encima del fondo de la pantalla. */
  card: '#FFFFFF',
  surface: '#F7F6FB',
  /** Un tono más que `surface`: rellenos de skeleton, pistas de barras y estados apagados. */
  sunken: '#EEECF6',
  border: '#E6E3F0',
  /** Bordes que deben distinguirse del fondo (inputs, casillas). */
  borderStrong: '#D2CDE3',

  text: '#15102B',
  muted: '#5E5878',
  /** Placeholders e íconos secundarios. */
  subtle: '#8F89A8',

  /** Texto e íconos sobre `brand`/`brandStrong`. */
  onBrand: '#FFFFFF',
  onBrandMuted: 'rgba(255, 255, 255, 0.72)',
  brandLine: 'rgba(255, 255, 255, 0.28)',

  success: '#18A874',
  successText: '#0F7A54',
  successSoft: '#E7F6F0',
  warning: '#E7A72B',
  warningText: '#8F6106',
  warningSoft: '#FDF5E4',
  danger: '#D9534F',
  dangerText: '#B83A36',
  dangerSoft: '#FCEDEC',
  dangerLine: '#F5CFCD',
  info: '#3787D6',
  infoText: '#22649F',
  infoSoft: '#EAF3FB',

  white: '#FFFFFF',
  black: '#000000',
  /** Velo detrás de modales y hojas. */
  scrim: 'rgba(26, 16, 64, 0.48)',
};
export type Palette = { [K in keyof typeof light]: string };

/** Los mismos valores que el modo oscuro de la web (`frontend/src/styles.css`). */
const dark: Palette = {
  ...light,
  brand: '#46309C',
  brandStrong: '#1F1450',
  brandText: '#C9BDF7',
  accentPressed: '#FFD166',
  accentText: '#FFCF5C',
  accentSoft: '#3A2F14',

  bg: '#100B22',
  card: '#1A1333',
  surface: '#140E2A',
  sunken: '#241B45',
  border: '#2B2150',
  borderStrong: '#42357A',

  text: '#F0EDFB',
  muted: '#B3ABCF',
  subtle: '#857CA8',

  success: '#2CC38C',
  successText: '#5FDCAE',
  successSoft: '#0E3329',
  warning: '#F0B849',
  warningText: '#F5CD7A',
  warningSoft: '#3A2D0E',
  danger: '#EF6B67',
  dangerText: '#F79A97',
  dangerSoft: '#3D1A1C',
  dangerLine: '#6B2A2C',
  info: '#5AA3E8',
  infoText: '#8FC3F5',
  infoSoft: '#10305A',

  scrim: 'rgba(0, 0, 0, 0.6)',
};

export type ThemeMode = 'light' | 'dark';

const palettes: Record<ThemeMode, Palette> = { light, dark };
let activeMode: ThemeMode = 'light';

/** La paleta activa. Se cambia en sitio: quien la lea al pintar ve el modo vigente. */
export const colors: Palette = { ...light };

export function paletteMode(): ThemeMode {
  return activeMode;
}

export function applyPalette(mode: ThemeMode): void {
  activeMode = mode;
  Object.assign(colors, palettes[mode]);
}

/**
 * Estilos que dependen de la paleta: se construyen por modo la primera vez que se leen. Los
 * componentes los leen al pintar, así que basta volver a montar el árbol al cambiar de modo.
 */
export function themed<T extends object>(build: () => T): T {
  const built: Partial<Record<ThemeMode, T>> = {};
  const current = () => (built[activeMode] ??= build());
  return new Proxy({} as T, { get: (_, key) => Reflect.get(current(), key) });
}

export type ColorToken = keyof Palette;

/** `#RRGGBB` → `rgba()` con la opacidad indicada. */
export function alpha(hex: string, opacity: number): string {
  const channel = (start: number) => parseInt(hex.slice(start, start + 2), 16);
  return `rgba(${channel(1)}, ${channel(3)}, ${channel(5)}, ${opacity})`;
}
