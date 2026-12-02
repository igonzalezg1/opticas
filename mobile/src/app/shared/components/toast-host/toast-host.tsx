import { Pressable, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { ToastKind, useToastList, useToasts } from '../../../core/services/toast';
import { useT } from '../../../core/i18n/use-t';
import { colors, themed } from '../../theme';
import { AppText } from '../app-text/app-text';
import { Icon } from '../icon/icon';
import { Reveal } from '../reveal/reveal';
import { styles } from './toast-host.styles';

const LOOK: Record<ToastKind, { icon: string; color: string }> = themed(() => ({
  success: { icon: 'check-circle', color: colors.success },
  error: { icon: 'exclamation-circle', color: colors.danger },
  info: { icon: 'information-circle', color: colors.info },
}));

export function ToastHost() {
  const t = useT();
  const list = useToastList();
  const toasts = useToasts();
  const insets = useSafeAreaInsets();

  return (
    <View pointerEvents="box-none" style={[styles.host, { top: insets.top + 8 }]}>
      {list.map((toast) => {
        const look = LOOK[toast.kind];
        return (
          <Reveal
            key={toast.id}
            offset={-12}
            duration={280}
            style={[styles.toast, { borderLeftColor: look.color }]}
          >
            <Icon name={look.icon} size={24} color={look.color} />
            <AppText style={styles.message} accessibilityLiveRegion="polite">
              {toast.message}
            </AppText>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={t('common.closeNotification')}
              hitSlop={10}
              onPress={() => toasts.dismiss(toast.id)}
            >
              <Icon name="x-mark" size={16} color={colors.muted} />
            </Pressable>
          </Reveal>
        );
      })}
    </View>
  );
}
