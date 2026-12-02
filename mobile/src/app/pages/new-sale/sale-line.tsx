import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { t } from '../../core/i18n/i18n';
import { LensDetail } from '../../core/models/money';
import { pesos } from '../../core/utils/mexico';
import {
  CartLine,
  LENS_DESIGNS,
  LENS_MATERIALS,
  LENS_TREATMENTS,
  isFree,
  lineTotal,
  stockShortfall,
} from '../../core/utils/sales';
import { AppText } from '../../shared/components/app-text/app-text';
import { Icon } from '../../shared/components/icon/icon';
import { MoneyAmountField } from '../../shared/components/money-amount-field/money-amount-field';
import { MoneyChip } from '../../shared/components/money-chips/money-chips';
import { Select } from '../../shared/components/select/select';
import { TextField } from '../../shared/components/text-field/text-field';
import { colors, radius, themed } from '../../shared/theme';

let nextLineKey = 1;
export const newLineKey = () => `line-${nextLineKey++}`;

interface Props {
  line: CartLine;
  lines: CartLine[];
  onPatch: (key: string, changes: Partial<CartLine>) => void;
  onRemove: (key: string) => void;
}

const DESIGN_OPTIONS = [
  { value: '', label: t('sales.pos.lens.choose') },
  ...LENS_DESIGNS.map((design) => ({
    value: t(`sales.pos.lens.designs.${design}`),
    label: t(`sales.pos.lens.designs.${design}`),
  })),
];

const MATERIAL_OPTIONS = [
  { value: '', label: t('sales.pos.lens.choose') },
  ...LENS_MATERIALS.map((material) => ({
    value: t(`sales.pos.lens.materials.${material}`),
    label: t(`sales.pos.lens.materials.${material}`),
  })),
];

/** Una partida del carrito: cantidad, precio, descuento y, en micas, su detalle. */
export function SaleLine({ line, lines, onPatch, onRemove }: Props) {
  const [expanded, setExpanded] = useState(false);
  const shortfall = stockShortfall(lines, line);
  const free = isFree(line);

  const setQuantity = (value: number | null) =>
    onPatch(line.key, { quantity: Math.max(1, Math.floor(value ?? 1)) });
  const setDiscount = (value: number | null) => {
    const gross = line.quantity * line.unitPrice;
    onPatch(line.key, { discount: Math.min(Math.max(0, value ?? 0), gross) });
  };
  const patchLens = (changes: Partial<LensDetail>) =>
    onPatch(line.key, { lensDetail: { ...line.lensDetail, ...changes } });
  const treatments = line.lensDetail.treatments ?? [];
  const toggleTreatment = (label: string) =>
    patchLens({
      treatments: treatments.includes(label)
        ? treatments.filter((item) => item !== label)
        : [...treatments, label],
    });

  return (
    <View style={styles.line}>
      <View style={styles.top}>
        <View style={styles.titles}>
          <AppText weight="semibold">{line.description}</AppText>
          <AppText variant="small" style={styles.muted}>
            {t(`sales.kinds.${line.kind}`)}
            {line.sku ? ` · ${line.sku}` : ''}
            {free ? ` · ${t('sales.pos.items.free')}` : ''}
          </AppText>
          {line.available !== null ? (
            shortfall > 0 ? (
              <AppText variant="small" accessibilityRole="alert" style={styles.danger}>
                {line.available === 1
                  ? t('sales.pos.items.stockShortOne')
                  : line.available > 0
                  ? t('sales.pos.items.stockShort', { count: line.available })
                  : t('sales.pos.items.stockShortNone')}
              </AppText>
            ) : (
              <AppText variant="small" style={styles.muted}>
                {line.available === 1
                  ? t('sales.pos.items.stockOne')
                  : t('sales.pos.items.stock', { count: line.available })}
              </AppText>
            )
          ) : null}
        </View>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={t('sales.pos.items.remove', { name: line.description })}
          hitSlop={8}
          onPress={() => onRemove(line.key)}
          style={styles.remove}
        >
          <Icon name="trash" size={20} color={colors.dangerText} />
        </Pressable>
      </View>

      <View style={styles.stepper}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={t('sales.pos.items.decrease')}
          disabled={line.quantity <= 1}
          onPress={() => setQuantity(line.quantity - 1)}
          style={[styles.step, line.quantity <= 1 && styles.stepOff]}
        >
          <Icon name="minus" size={20} color={colors.text} />
        </Pressable>
        <MoneyAmountField
          integer
          accessibilityLabel={t('sales.pos.items.quantity')}
          value={line.quantity}
          onChange={setQuantity}
          containerStyle={styles.quantity}
        />
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={t('sales.pos.items.increase')}
          onPress={() => setQuantity(line.quantity + 1)}
          style={styles.step}
        >
          <Icon name="plus" size={20} color={colors.text} />
        </Pressable>
        <View style={styles.total}>
          <AppText variant="overline" style={styles.muted}>
            {t('sales.pos.items.lineTotal')}
          </AppText>
          <AppText variant="h3" style={styles.figure}>
            {pesos(lineTotal(line))}
          </AppText>
        </View>
      </View>

      <View style={styles.prices}>
        {free ? (
          <MoneyAmountField
            label={t('sales.pos.items.unitPrice')}
            value={line.unitPrice || null}
            onChange={(value) => onPatch(line.key, { unitPrice: value ?? 0 })}
            containerStyle={styles.price}
          />
        ) : (
          <View style={styles.price}>
            <AppText weight="medium">{t('sales.pos.items.unitPrice')}</AppText>
            <AppText style={styles.fixedPrice}>{pesos(line.unitPrice)}</AppText>
          </View>
        )}
        <MoneyAmountField
          label={t('sales.pos.items.discount')}
          value={line.discount || null}
          onChange={setDiscount}
          containerStyle={styles.price}
        />
      </View>

      {line.kind === 'lens' ? (
        <>
          <Pressable
            accessibilityRole="button"
            accessibilityState={{ expanded }}
            onPress={() => setExpanded(!expanded)}
            style={styles.toggle}
          >
            <AppText weight="semibold" style={styles.link}>
              {expanded ? t('sales.pos.items.lensDetailHide') : t('sales.pos.items.lensDetail')}
            </AppText>
          </Pressable>
          {expanded ? (
            <View style={styles.lens}>
              <Select
                label={t('sales.pos.lens.design')}
                value={line.lensDetail.design ?? ''}
                options={DESIGN_OPTIONS}
                onChange={(design) => patchLens({ design })}
              />
              <Select
                label={t('sales.pos.lens.material')}
                value={line.lensDetail.material ?? ''}
                options={MATERIAL_OPTIONS}
                onChange={(material) => patchLens({ material })}
              />
              <View style={styles.treatments}>
                <AppText weight="medium">{t('sales.pos.lens.treatments')}</AppText>
                <View style={styles.chips}>
                  {LENS_TREATMENTS.map((treatment) => {
                    const label = t(`sales.pos.lens.treatmentsList.${treatment}`);
                    return (
                      <MoneyChip
                        key={treatment}
                        label={label}
                        selected={treatments.includes(label)}
                        onPress={() => toggleTreatment(label)}
                      />
                    );
                  })}
                </View>
              </View>
              <TextField
                label={t('sales.pos.lens.tint')}
                placeholder={t('sales.pos.lens.tintPlaceholder')}
                maxLength={80}
                value={line.lensDetail.tint ?? ''}
                onChangeText={(tint) => patchLens({ tint })}
              />
              <TextField
                label={t('sales.pos.lens.notes')}
                maxLength={500}
                value={line.lensDetail.notes ?? ''}
                onChangeText={(notes) => patchLens({ notes })}
              />
            </View>
          ) : null}
        </>
      ) : null}
    </View>
  );
}

const styles = themed(() =>
  StyleSheet.create({
    line: {
      gap: 12,
      borderRadius: radius.md,
      borderWidth: 1,
      borderColor: colors.border,
      padding: 14,
    },
    top: { flexDirection: 'row', alignItems: 'flex-start', gap: 8 },
    titles: { flex: 1, gap: 2 },
    remove: { padding: 4 },
    muted: { color: colors.muted },
    danger: { color: colors.dangerText },
    stepper: { flexDirection: 'row', alignItems: 'center', gap: 8 },
    step: {
      width: 44,
      height: 48,
      alignItems: 'center',
      justifyContent: 'center',
      borderRadius: radius.md,
      borderWidth: 1,
      borderColor: colors.borderStrong,
    },
    stepOff: { opacity: 0.4 },
    quantity: { width: 64 },
    total: { flex: 1, alignItems: 'flex-end' },
    figure: { fontVariant: ['tabular-nums'] },
    prices: { flexDirection: 'row', gap: 12 },
    price: { flex: 1, gap: 6 },
    fixedPrice: { minHeight: 48, textAlignVertical: 'center', paddingTop: 12 },
    toggle: { minHeight: 44, justifyContent: 'center' },
    link: { color: colors.brandText },
    lens: { gap: 14, borderRadius: radius.md, backgroundColor: colors.surface, padding: 14 },
    treatments: { gap: 8 },
    chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  })
);
