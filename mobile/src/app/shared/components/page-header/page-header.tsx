import { useNavigation } from '@react-navigation/native';
import { ReactNode } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { useT } from '../../../core/i18n/use-t';
import { colors, gutter, radius, themed } from '../../theme';
import { AppText } from '../app-text/app-text';
import { cardStyle } from '../card/card';
import { Icon } from '../icon/icon';

interface Props {
  title: string;
  subtitle?: string;
  /** Acción a la derecha, p. ej. el botón de agregar. */
  action?: ReactNode;
}

/** Encabezado de las pantallas de la pila: flecha para regresar, título y una acción opcional. */
export function PageHeader({ title, subtitle, action }: Props) {
  const t = useT();
  const navigation = useNavigation();
  return (
    <View style={styles.header}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={t('common.back')}
        hitSlop={8}
        onPress={() => navigation.goBack()}
        style={({ pressed }) => [styles.round, pressed && styles.pressed]}
      >
        <Icon name="chevron-left" size={20} color={colors.text} />
      </Pressable>
      <View style={styles.text}>
        <AppText variant="h2" numberOfLines={1} accessibilityRole="header">
          {title}
        </AppText>
        {subtitle ? (
          <AppText variant="small" style={styles.subtitle}>
            {subtitle}
          </AppText>
        ) : null}
      </View>
      {action}
    </View>
  );
}

const styles = themed(() =>
  StyleSheet.create({
    header: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 10,
      paddingHorizontal: gutter,
      paddingTop: 8,
      paddingBottom: 12,
    },
    round: {
      ...cardStyle(),
      width: 40,
      height: 40,
      alignItems: 'center',
      justifyContent: 'center',
      borderRadius: radius.pill,
    },
    pressed: { opacity: 0.6 },
    text: { flex: 1 },
    subtitle: { color: colors.muted },
  })
);
