import { StyleProp, StyleSheet, View, ViewStyle } from 'react-native';
import { colors, themed } from '../../theme';
import { AppText } from '../app-text/app-text';

type Tone = 'soft' | 'accent' | 'onDark';

const TONES: Record<Tone, { bg: string; fg: string }> = themed(() => ({
  /** Sobre fondo claro: listas y encabezados. */
  soft: { bg: colors.accentSoft, fg: colors.accentText },
  /** Para destacar a la persona (p. ej. la siguiente cita). */
  accent: { bg: colors.accent, fg: colors.onAccent },
  /** Sobre `brand`/`brandStrong`. */
  onDark: { bg: 'rgba(255, 255, 255, 0.14)', fg: colors.onBrand },
}));

/**
 * Tonos pastel para distinguir pacientes en listas largas. Cada tinta da al menos 4.5:1 sobre su
 * fondo.
 */
const PALETTE = [
  { bg: '#FCE4EA', fg: '#9C2449' },
  { bg: '#DDF4E8', fg: '#16694A' },
  { bg: '#ECE6FB', fg: '#5A3EA6' },
  { bg: '#E2F0FD', fg: '#0B5FAD' },
  { bg: '#FDF1CF', fg: '#7F5605' },
  { bg: '#FDE7DA', fg: '#9A3F12' },
] as const;

interface Props {
  name: string;
  size?: number;
  tone?: Tone;
  /** Si se indica (p. ej. el id del paciente), el color sale de la paleta y siempre es el mismo. */
  colorKey?: number;
  style?: StyleProp<ViewStyle>;
}

/** Iniciales de nombre y apellido: "Carlos Méndez" → "CM". */
export function initials(name: string): string {
  const words = name
    .replace(/^(dr|dra)\.?\s+/i, '')
    .trim()
    .split(/\s+/);
  const first = words[0]?.[0] ?? '';
  const last = words.length > 1 ? words[words.length - 1][0] : '';
  return (first + last).toUpperCase();
}

/** Círculo con las iniciales de la persona. */
export function Avatar({ name, size = 40, tone = 'soft', colorKey, style }: Props) {
  const look = colorKey === undefined ? TONES[tone] : PALETTE[Math.abs(colorKey) % PALETTE.length];
  return (
    <View
      style={[
        styles.circle,
        { width: size, height: size, borderRadius: size / 2, backgroundColor: look.bg },
        style,
      ]}
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
    >
      <AppText weight="bold" style={{ color: look.fg, fontSize: size * 0.36 }}>
        {initials(name)}
      </AppText>
    </View>
  );
}

const styles = themed(() =>
  StyleSheet.create({
    circle: { alignItems: 'center', justifyContent: 'center' },
  })
);
