import { useNavigation } from '@react-navigation/native';
import { Pressable, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useT } from '../../../core/i18n/use-t';
import { SECTIONS } from '../../../core/utils/sections';
import { colors, gutter, radius, themed, typography } from '../../theme';
import { AppText } from '../app-text/app-text';
import { Icon } from '../icon/icon';
import { Screen } from '../screen/screen';

interface Props {
  title: string;
  icon: string;
  /** Muestra la flecha para regresar; las pestañas no la llevan. */
  back?: boolean;
}

/** Sección que todavía no tiene su pantalla. */
export function ComingSoon({ title, icon, back = false }: Props) {
  const t = useT();
  const navigation = useNavigation();
  return (
    <Screen tone="surface">
      <SafeAreaView style={styles.screen} edges={['top']}>
        {back ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={t('common.back')}
            hitSlop={8}
            onPress={() => navigation.goBack()}
            style={styles.back}
          >
            <Icon name="chevron-left" size={20} color={colors.text} />
          </Pressable>
        ) : null}
        <AppText variant="h1" style={styles.title} accessibilityRole="header">
          {title}
        </AppText>
        <View style={styles.center}>
          <View style={styles.badge}>
            <Icon name={icon} size={26} color={colors.accentText} />
          </View>
          <AppText variant="h3">{t('shared.comingSoon.title')}</AppText>
          <AppText style={styles.text}>{t('shared.comingSoon.text')}</AppText>
        </View>
      </SafeAreaView>
    </Screen>
  );
}

/**
 * Pantalla provisional de una sección de `SECTIONS`, por su `label`. Cada área la sustituye por la
 * suya en `pages/<área>.routes.tsx`.
 */
export function sectionPlaceholder(label: string): () => React.JSX.Element {
  const section = SECTIONS.find((item) => item.label === label);
  return function SectionPlaceholder() {
    const t = useT();
    return (
      <ComingSoon
        title={t(`nav.panel.${label}`)}
        icon={section?.icon ?? 'sparkles'}
        back={!section?.tab}
      />
    );
  };
}

const styles = themed(() =>
  StyleSheet.create({
    screen: { flex: 1, paddingHorizontal: gutter },
    back: {
      width: 40,
      height: 40,
      marginTop: 8,
      alignItems: 'center',
      justifyContent: 'center',
      borderRadius: radius.pill,
      backgroundColor: colors.card,
    },
    title: { marginTop: 16 },
    center: { flex: 1, alignItems: 'center', justifyContent: 'center', paddingBottom: 48 },
    badge: {
      width: 56,
      height: 56,
      marginBottom: 16,
      alignItems: 'center',
      justifyContent: 'center',
      borderRadius: radius.lg,
      backgroundColor: colors.accentSoft,
    },
    text: { ...typography.body, marginTop: 6, textAlign: 'center', color: colors.muted },
  })
);
