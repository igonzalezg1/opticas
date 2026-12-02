import { useNavigation } from '@react-navigation/native';
import { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useT } from '../../core/i18n/use-t';
import { useAuth } from '../../core/services/auth';
import { RootStackParamList, SECTION_SCREENS } from '../../core/services/navigation';
import { sectionsFor } from '../../core/utils/sections';
import { AppText } from '../../shared/components/app-text/app-text';
import { Card } from '../../shared/components/card/card';
import { Icon } from '../../shared/components/icon/icon';
import { InboxBell } from '../../shared/components/inbox-bell/inbox-bell';
import { Screen } from '../../shared/components/screen/screen';
import { blockGap, colors, gutter, radius, themed } from '../../shared/theme';

const GROUPS = ['main', 'admin', 'optica'] as const;

/** «Más»: las secciones que no caben en la barra inferior, según el puesto de la persona. */
export function MorePage() {
  const t = useT();
  const { user } = useAuth();
  const navigation = useNavigation<NativeStackNavigationProp<RootStackParamList>>();
  const rest = sectionsFor(user?.role).filter((section) => !section.tab);

  return (
    <Screen tone="surface">
      <SafeAreaView style={styles.screen} edges={['top']}>
        <ScrollView contentContainerStyle={styles.scroll}>
          <View style={styles.titleRow}>
            <AppText variant="h1" accessibilityRole="header" style={styles.title}>
              {t('nav.panel.more')}
            </AppText>
            <InboxBell />
          </View>
          {GROUPS.map((group) => {
            const sections = rest.filter((section) => section.group === group);
            if (!sections.length) return null;
            return (
              <View key={group}>
                <AppText variant="overline" style={styles.group}>
                  {t(`nav.panel.groups.${group}`)}
                </AppText>
                <Card flush>
                  {sections.map((section, index) => (
                    <Pressable
                      key={section.label}
                      accessibilityRole="button"
                      onPress={() => navigation.navigate(SECTION_SCREENS[section.label])}
                      style={({ pressed }) => [
                        styles.row,
                        index > 0 && styles.divider,
                        pressed && styles.pressed,
                      ]}
                    >
                      <View style={styles.iconBadge}>
                        <Icon name={section.icon} size={20} color={colors.accentText} />
                      </View>
                      <AppText weight="medium" style={styles.label}>
                        {t(`nav.panel.${section.label}`)}
                      </AppText>
                      <Icon name="chevron-right" size={18} color={colors.subtle} />
                    </Pressable>
                  ))}
                </Card>
              </View>
            );
          })}
        </ScrollView>
      </SafeAreaView>
    </Screen>
  );
}

const styles = themed(() =>
  StyleSheet.create({
    screen: { flex: 1 },
    scroll: { paddingHorizontal: gutter, paddingTop: 16, paddingBottom: 32 },
    titleRow: { flexDirection: 'row', alignItems: 'center', gap: 12 },
    title: { flex: 1 },
    group: { marginTop: blockGap, marginBottom: 10, color: colors.muted },
    row: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 12,
      minHeight: 56,
      paddingHorizontal: 16,
    },
    divider: { borderTopWidth: 1, borderTopColor: colors.border },
    pressed: { backgroundColor: colors.surface },
    iconBadge: {
      width: 40,
      height: 40,
      alignItems: 'center',
      justifyContent: 'center',
      borderRadius: radius.md,
      backgroundColor: colors.accentSoft,
    },
    label: { flex: 1 },
  })
);
