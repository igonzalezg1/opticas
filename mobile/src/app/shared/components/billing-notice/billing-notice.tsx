import { Pressable, StyleSheet, View } from 'react-native';
import { BannerTone } from '../../../core/utils/billing';
import { AppText } from '../app-text/app-text';
import { Icon } from '../icon/icon';
import { colors, radius, themed } from '../../theme';

const TONES: Record<BannerTone, { bg: string; fg: string; icon: string }> = themed(() => ({
  info: { bg: colors.infoSoft, fg: colors.infoText, icon: 'information-circle' },
  warning: { bg: colors.warningSoft, fg: colors.warningText, icon: 'clock' },
  danger: { bg: colors.dangerSoft, fg: colors.dangerText, icon: 'exclamation-triangle' },
}));

interface Props {
  notice: { tone: BannerTone; title: string; body: string };
  /** Si se pasa, el aviso se puede tocar (p. ej. en Inicio lleva a elegir plan). */
  onPress?: () => void;
}

/** Aviso del estado del plan: prueba por terminar, cobro fallido, cancelado o vencido. */
export function BillingNotice({ notice, onPress }: Props) {
  const look = TONES[notice.tone];
  return (
    <Pressable
      disabled={!onPress}
      onPress={onPress}
      accessibilityRole={onPress ? 'button' : undefined}
      style={({ pressed }) => [styles.box, { backgroundColor: look.bg }, pressed && styles.pressed]}
    >
      <Icon name={look.icon} size={20} color={look.fg} />
      <View style={styles.flex}>
        <AppText weight="semibold" style={{ color: look.fg }}>
          {notice.title}
        </AppText>
        <AppText variant="small" style={styles.body}>
          {notice.body}
        </AppText>
      </View>
      {onPress ? <Icon name="chevron-right" size={18} color={look.fg} /> : null}
    </Pressable>
  );
}

const styles = themed(() =>
  StyleSheet.create({
    box: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 12,
      padding: 14,
      borderRadius: radius.lg,
    },
    flex: { flex: 1 },
    body: { color: colors.text, marginTop: 2 },
    pressed: { opacity: 0.7 },
  })
);
