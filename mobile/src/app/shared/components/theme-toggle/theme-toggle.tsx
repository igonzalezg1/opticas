import { Pressable, StyleSheet, View } from 'react-native';
import { useT } from '../../../core/i18n/use-t';
import { toggleTheme, useThemeMode } from '../../../core/theme/theme';
import { colors, radius, shadow, themed } from '../../theme';
import { Icon } from '../icon/icon';

/** Interruptor de modo oscuro: una pastilla con el sol o la luna en la perilla. */
export function ThemeToggle() {
  const t = useT();
  const dark = useThemeMode() === 'dark';
  return (
    <Pressable
      accessibilityRole="switch"
      accessibilityLabel={t('common.darkMode')}
      accessibilityState={{ checked: dark }}
      hitSlop={8}
      onPress={toggleTheme}
      style={[styles.track, dark && styles.trackOn]}
    >
      <View style={[styles.knob, dark && styles.knobOn]}>
        <Icon
          name={dark ? 'moon' : 'sun'}
          size={14}
          color={dark ? colors.brand : colors.warningText}
        />
      </View>
    </Pressable>
  );
}

const styles = themed(() =>
  StyleSheet.create({
    track: {
      width: 52,
      height: 30,
      justifyContent: 'center',
      paddingHorizontal: 3,
      borderRadius: radius.pill,
      borderWidth: 1,
      borderColor: colors.borderStrong,
      backgroundColor: colors.sunken,
    },
    trackOn: { borderColor: colors.accent, backgroundColor: colors.accent },
    knob: {
      width: 22,
      height: 22,
      alignItems: 'center',
      justifyContent: 'center',
      borderRadius: radius.pill,
      backgroundColor: colors.white,
      ...shadow.card,
    },
    knobOn: { alignSelf: 'flex-end' },
  })
);
