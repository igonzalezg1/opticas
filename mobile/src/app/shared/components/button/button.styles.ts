import { StyleSheet, ViewStyle } from 'react-native';
import { colors, control, paletteMode, radius, themed } from '../../theme';

export const styles = themed(() =>
  StyleSheet.create({
    base: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: 8,
      borderRadius: radius.md,
      borderWidth: 1,
      borderColor: 'transparent',
    },
    sm: { minHeight: control.buttonSm, paddingHorizontal: 16 },
    md: { minHeight: control.button, paddingHorizontal: 20 },
    lg: { minHeight: control.button, paddingHorizontal: 24 },
    label: { fontSize: 15, lineHeight: 20 },
    smallLabel: { fontSize: 14, lineHeight: 18 },
    pill: { borderRadius: radius.pill },
    disabled: { opacity: 0.45 },
  })
);

export type ButtonVariant =
  | 'primary'
  | 'secondary'
  | 'dark'
  | 'outline'
  | 'ghost'
  | 'danger'
  | 'light'
  | 'ring';

/**
 * Primario = acento; secundario = borde sobre blanco; oscuro = tinta.
 * `light` y `ring` son para fondos oscuros (héroe); `outline` y `ghost` se conservan como
 * alias de variantes secundarias para no tocar cada pantalla.
 */
export const variants: Record<
  ButtonVariant,
  { container: ViewStyle; pressed: ViewStyle; color: string }
> = themed(() => ({
  primary: {
    container: { backgroundColor: colors.accent },
    pressed: { backgroundColor: colors.accentPressed },
    color: colors.onAccent,
  },
  secondary: {
    container: { backgroundColor: colors.card, borderColor: colors.borderStrong },
    pressed: { backgroundColor: colors.surface },
    color: colors.text,
  },
  // Sobre tarjetas oscuras el botón principal del sistema necesita el acento para destacar.
  dark:
    paletteMode() === 'dark'
      ? {
          container: { backgroundColor: colors.accent },
          pressed: { backgroundColor: colors.accentPressed },
          color: colors.onAccent,
        }
      : {
          container: { backgroundColor: colors.brand },
          pressed: { backgroundColor: colors.brandStrong },
          color: colors.onBrand,
        },
  outline: {
    container: { backgroundColor: colors.card, borderColor: colors.borderStrong },
    pressed: { backgroundColor: colors.surface },
    color: colors.text,
  },
  ghost: {
    container: { backgroundColor: colors.surface, borderColor: colors.border },
    pressed: { backgroundColor: colors.sunken },
    color: colors.text,
  },
  danger: {
    container: { backgroundColor: colors.card, borderColor: colors.danger },
    pressed: { backgroundColor: colors.dangerSoft },
    color: colors.dangerText,
  },
  light: {
    container: { backgroundColor: colors.white },
    pressed: { backgroundColor: colors.accentSoft },
    color: colors.brand,
  },
  ring: {
    container: { borderColor: colors.brandLine },
    pressed: { backgroundColor: 'rgba(255, 255, 255, 0.08)' },
    color: colors.onBrand,
  },
}));
