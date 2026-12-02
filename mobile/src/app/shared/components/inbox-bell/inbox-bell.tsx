import { useNavigation } from '@react-navigation/native';
import { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { Pressable, StyleSheet, View } from 'react-native';
import { tCount } from '../../../core/i18n/i18n';
import { useT } from '../../../core/i18n/use-t';
import { useInbox } from '../../../core/services/inbox';
import { RootStackParamList } from '../../../core/services/navigation';
import { badgeLabel } from '../../../core/utils/inbox';
import { colors, radius, themed } from '../../theme';
import { AppText } from '../app-text/app-text';
import { cardStyle } from '../card/card';
import { Icon } from '../icon/icon';

/** Campanita del encabezado: lleva a las notificaciones y avisa cuántas hay sin leer. */
export function InboxBell() {
  const t = useT();
  const { unread } = useInbox();
  const navigation = useNavigation<NativeStackNavigationProp<RootStackParamList>>();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={unread > 0 ? tCount('inbox.bellUnread', unread) : t('inbox.bell')}
      hitSlop={8}
      onPress={() => navigation.navigate('Notifications')}
      style={({ pressed }) => [styles.button, pressed && styles.pressed]}
    >
      <Icon name="bell" size={20} color={colors.text} />
      {unread > 0 ? (
        <View style={styles.badge}>
          <AppText variant="small" weight="bold" style={styles.badgeText}>
            {badgeLabel(unread)}
          </AppText>
        </View>
      ) : null}
    </Pressable>
  );
}

const styles = themed(() =>
  StyleSheet.create({
    button: {
      ...cardStyle(),
      width: 40,
      height: 40,
      alignItems: 'center',
      justifyContent: 'center',
      borderRadius: radius.pill,
    },
    pressed: { opacity: 0.6 },
    badge: {
      position: 'absolute',
      top: -4,
      right: -4,
      minWidth: 20,
      height: 20,
      paddingHorizontal: 5,
      alignItems: 'center',
      justifyContent: 'center',
      borderRadius: radius.pill,
      backgroundColor: colors.accent,
    },
    badgeText: { color: colors.onAccent, fontSize: 11, lineHeight: 14 },
  })
);
