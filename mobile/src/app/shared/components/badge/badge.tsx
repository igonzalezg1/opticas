import { StyleProp, StyleSheet, View, ViewStyle } from 'react-native';
import { colors, radius, themed } from '../../theme';
import { AppText } from '../app-text/app-text';
import { Icon } from '../icon/icon';

type Tone = 'accent' | 'neutral' | 'success' | 'warning' | 'danger' | 'info' | 'dark';

const TONES: Record<Tone, { bg: string; fg: string }> = themed(() => ({
  accent: { bg: colors.accentSoft, fg: colors.brandText },
  neutral: { bg: colors.sunken, fg: colors.text },
  success: { bg: colors.successSoft, fg: colors.successText },
  warning: { bg: colors.warningSoft, fg: colors.warningText },
  danger: { bg: colors.dangerSoft, fg: colors.dangerText },
  info: { bg: colors.infoSoft, fg: colors.infoText },
  dark: { bg: colors.brand, fg: colors.onBrand },
}));

interface Props {
  label: string;
  tone?: Tone;
  icon?: string;
  style?: StyleProp<ViewStyle>;
}

/** Badge: radio 999, 12 px, peso 600; por defecto fondo `accent-soft` y texto `brand`. */
export function Badge({ label, tone = 'accent', icon, style }: Props) {
  const look = TONES[tone];
  return (
    <View style={[styles.badge, { backgroundColor: look.bg }, style]}>
      {icon ? <Icon name={icon} size={12} color={look.fg} /> : null}
      <AppText weight="semibold" style={[styles.label, { color: look.fg }]}>
        {label}
      </AppText>
    </View>
  );
}

const styles = themed(() =>
  StyleSheet.create({
    badge: {
      flexDirection: 'row',
      alignItems: 'center',
      alignSelf: 'flex-start',
      gap: 4,
      borderRadius: radius.pill,
      paddingHorizontal: 10,
      paddingVertical: 4,
    },
    label: { fontSize: 12, lineHeight: 16 },
  })
);
