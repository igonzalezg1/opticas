import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { product } from '../../core/product/product';
import { Logo } from '../../shared/components/logo';
import { ZelunkoSeal } from '../../shared/components/zelunko-seal';
import { colors } from '../../shared/theme/colors';
import { layout } from '../../shared/theme/layout';

export function WelcomePage() {
  const insets = useSafeAreaInsets();

  return (
    <ScrollView style={styles.screen} contentContainerStyle={{ paddingBottom: insets.bottom + 32 }}>
      <View style={[styles.hero, { paddingTop: insets.top + 24 }]}>
        <View style={styles.heroTop}>
          <Logo onDark />
          <Text style={styles.status}>{product.status}</Text>
        </View>
        <Text style={styles.eyebrow}>
          {product.category} · {product.madeIn}
        </Text>
        <Text style={styles.display} accessibilityRole="header">
          {product.tagline}
        </Text>
        <Text style={styles.heroLead}>{product.lead}</Text>

        <View style={styles.facts}>
          {product.facts.map((fact) => (
            <View key={fact.value} style={styles.fact}>
              <Text style={styles.factValue}>{fact.value}</Text>
              <Text style={styles.factLabel}>{fact.label}</Text>
            </View>
          ))}
        </View>
      </View>

      <View style={styles.section}>
        <Text style={styles.overline}>Funciones</Text>
        <Text style={styles.h2} accessibilityRole="header">
          {product.modulesTitle}
        </Text>
        <Text style={styles.body}>{product.modulesLead}</Text>
        <View style={styles.list}>
          {product.modules.map((module, index) => (
            <View key={module.title} style={styles.row}>
              <Text style={styles.rowNumber}>{String(index + 1).padStart(2, '0')}</Text>
              <View style={styles.rowText}>
                <Text style={styles.h3}>{module.title}</Text>
                <Text style={styles.rowBody}>{module.text}</Text>
              </View>
            </View>
          ))}
        </View>
      </View>

      <View style={[styles.section, styles.sectionSurface]}>
        <Text style={styles.overline}>Cómo funciona</Text>
        <Text style={styles.h2} accessibilityRole="header">
          {product.flowTitle}
        </Text>
        <Text style={styles.body}>{product.flowLead}</Text>
        <View style={styles.cards}>
          {product.flow.map((step, index) => (
            <View key={step.title} style={styles.card}>
              <View style={styles.stepNumber}>
                <Text style={styles.stepNumberText}>{index + 1}</Text>
              </View>
              <View style={styles.rowText}>
                <Text style={styles.h3}>{step.title}</Text>
                <Text style={styles.rowBody}>{step.text}</Text>
              </View>
            </View>
          ))}
        </View>
      </View>

      <View style={styles.section}>
        <Text style={styles.overline}>Alcance nacional</Text>
        <Text style={styles.h2} accessibilityRole="header">
          {product.nationalTitle}
        </Text>
        <Text style={styles.body}>{product.nationalLead}</Text>
        <View style={styles.bullets}>
          {product.national.map((item) => (
            <View key={item} style={styles.bullet}>
              <View style={styles.bulletDot} />
              <Text style={styles.bulletText}>{item}</Text>
            </View>
          ))}
        </View>
      </View>

      <View style={styles.closing}>
        <Text style={styles.closingTitle} accessibilityRole="header">
          {product.closingTitle}
        </Text>
        <Text style={styles.closingLead}>{product.closingLead}</Text>
        <ZelunkoSeal color={colors.onBrand} />
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.bg },
  hero: {
    backgroundColor: colors.brandStrong,
    paddingHorizontal: layout.screenMargin,
    paddingBottom: 32,
  },
  heroTop: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 40,
  },
  status: {
    color: colors.onBrand,
    backgroundColor: colors.brandLine,
    fontSize: 13,
    fontWeight: '600',
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 999,
    overflow: 'hidden',
  },
  eyebrow: {
    color: colors.accent,
    fontSize: 12,
    fontWeight: '600',
    letterSpacing: 1,
    textTransform: 'uppercase',
  },
  display: {
    color: colors.onBrand,
    fontSize: 34,
    lineHeight: 38,
    fontWeight: '800',
    letterSpacing: -1,
    marginTop: 16,
  },
  heroLead: { color: colors.onBrandMuted, fontSize: 17, lineHeight: 26, marginTop: 16 },
  facts: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    rowGap: 20,
    marginTop: 32,
    paddingTop: 24,
    borderTopWidth: 1,
    borderTopColor: colors.brandLine,
  },
  fact: { width: '50%', paddingRight: 12 },
  factValue: { color: colors.onBrand, fontSize: 17, fontWeight: '700' },
  factLabel: { color: colors.onBrandMuted, fontSize: 13, lineHeight: 18, marginTop: 4 },

  section: { paddingHorizontal: layout.screenMargin, paddingVertical: 40 },
  sectionSurface: { backgroundColor: colors.surface },
  overline: {
    color: colors.accentText,
    fontSize: 12,
    fontWeight: '600',
    letterSpacing: 1,
    textTransform: 'uppercase',
  },
  h2: {
    color: colors.text,
    fontSize: 22,
    lineHeight: 28,
    fontWeight: '700',
    letterSpacing: -0.4,
    marginTop: 12,
  },
  h3: { color: colors.text, fontSize: 18, lineHeight: 24, fontWeight: '600' },
  body: { color: colors.muted, fontSize: 16, lineHeight: 25, marginTop: 12 },

  list: { marginTop: layout.blockGap, borderTopWidth: 1, borderTopColor: colors.border },
  row: {
    flexDirection: 'row',
    gap: 16,
    paddingVertical: 20,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
  },
  rowNumber: {
    width: 24,
    color: colors.accentText,
    fontSize: 14,
    fontWeight: '600',
    lineHeight: 24,
    fontVariant: ['tabular-nums'],
  },
  rowText: { flex: 1 },
  rowBody: { color: colors.muted, fontSize: 15, lineHeight: 23, marginTop: 4 },

  cards: { marginTop: layout.blockGap, gap: layout.itemGap },
  card: {
    flexDirection: 'row',
    gap: 16,
    backgroundColor: colors.card,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: layout.radiusCard,
    padding: 20,
  },
  stepNumber: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: colors.brand,
    alignItems: 'center',
    justifyContent: 'center',
  },
  stepNumberText: { color: colors.onBrand, fontSize: 15, fontWeight: '600' },

  bullets: { marginTop: layout.blockGap, gap: 16 },
  bullet: { flexDirection: 'row', gap: 12 },
  bulletDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: colors.success,
    marginTop: 9,
  },
  bulletText: { flex: 1, color: colors.text, fontSize: 16, lineHeight: 25 },

  closing: {
    backgroundColor: colors.brand,
    marginHorizontal: layout.screenMargin,
    borderRadius: layout.radiusCard,
    padding: 24,
    gap: 12,
  },
  closingTitle: { color: colors.onBrand, fontSize: 22, lineHeight: 28, fontWeight: '700' },
  closingLead: { color: colors.onBrandMuted, fontSize: 16, lineHeight: 25, marginBottom: 8 },
});
