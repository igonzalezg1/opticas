import { RouteProp, useNavigation, useRoute } from '@react-navigation/native';
import { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { useEffect, useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { t } from '../../core/i18n/i18n';
import { InvoiceDetail } from '../../core/models/money';
import { useAuth } from '../../core/services/auth';
import { moneyApi } from '../../core/services/money-api';
import { RootStackParamList } from '../../core/services/navigation';
import { useToasts } from '../../core/services/toast';
import { pesos } from '../../core/utils/mexico';
import { can, formatDateTime } from '../../core/utils/money';
import { moneyErrorMessage } from '../../core/utils/money-errors';
import { AppText } from '../../shared/components/app-text/app-text';
import { Badge } from '../../shared/components/badge/badge';
import { Button } from '../../shared/components/button/button';
import { ErrorNote } from '../../shared/components/error-note/error-note';
import { Modal } from '../../shared/components/modal/modal';
import { MoneyRow } from '../../shared/components/money-row/money-row';
import { MoneySection } from '../../shared/components/money-section/money-section';
import { shareText } from '../../shared/components/money-print/money-print';
import { PageHeader } from '../../shared/components/page-header/page-header';
import { Screen } from '../../shared/components/screen/screen';
import { Skeleton } from '../../shared/components/skeleton/skeleton';
import { TextField } from '../../shared/components/text-field/text-field';
import { colors, gutter, radius, themed } from '../../shared/theme';
import { invoiceText } from './invoice-text';

const withName = (key: string, name: string | null) => (name ? `${key} · ${name}` : key);

/** Factura con emisor, receptor, conceptos, desglose y folio fiscal. */
export function InvoicePage() {
  const { user } = useAuth();
  const toasts = useToasts();
  const navigation = useNavigation<NativeStackNavigationProp<RootStackParamList>>();
  const { id } = useRoute<RouteProp<RootStackParamList, 'Invoice'>>().params;
  const [invoice, setInvoice] = useState<InvoiceDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [actionError, setActionError] = useState('');
  const [saving, setSaving] = useState(false);
  const [cancelOpen, setCancelOpen] = useState(false);
  const [reason, setReason] = useState('');

  useEffect(() => {
    setLoading(true);
    setError('');
    moneyApi
      .invoice(id)
      .then(setInvoice)
      .catch((failure: unknown) => setError(moneyErrorMessage(failure)))
      .finally(() => setLoading(false));
  }, [id]);

  const canCancel = can(user?.role, 'invoices') && invoice?.status === 'stamped';
  const cancelledOn = (current: InvoiceDetail) =>
    current.cancelledAt ? formatDateTime(current.cancelledAt, 'America/Mexico_City') : '';

  const cancel = async () => {
    if (!invoice || saving || reason.trim().length < 3) return;
    setSaving(true);
    setActionError('');
    try {
      setInvoice(await moneyApi.cancelInvoice(invoice.id, reason.trim()));
      toasts.success(t('invoices.cancel.toast'));
      setCancelOpen(false);
    } catch (failure) {
      setActionError(moneyErrorMessage(failure));
    } finally {
      setSaving(false);
    }
  };

  const renderInvoice = (data: InvoiceDetail) => (
    <View style={styles.stack}>
      <View style={styles.titleRow}>
        <AppText variant="h1" style={styles.figure}>
          {t('invoices.detail.title', { folio: data.folio })}
        </AppText>
        <Badge
          tone={data.status === 'stamped' ? 'success' : 'danger'}
          label={t(`invoices.status.${data.status}`)}
        />
      </View>
      <View style={styles.actions}>
        <Button
          variant="secondary"
          icon="share"
          label={t('invoices.detail.share')}
          onPress={() => shareText(invoiceText(data, cancelledOn(data)), data.folio)}
        />
        {canCancel ? (
          <Button
            variant="danger"
            label={t('invoices.detail.cancel')}
            onPress={() => {
              setReason('');
              setActionError('');
              setCancelOpen(true);
            }}
          />
        ) : null}
      </View>

      {data.simulated ? (
        <View style={styles.warning} accessibilityRole="summary">
          <AppText weight="semibold" style={styles.warningText}>
            {data.legend ?? t('invoices.simulatedBanner')}
          </AppText>
        </View>
      ) : null}
      {data.status === 'cancelled' ? (
        <View style={styles.danger}>
          <AppText style={styles.dangerText}>
            {t('invoices.detail.cancelledInfo', {
              date: cancelledOn(data),
              reason: data.cancelReason ?? '',
            })}
          </AppText>
        </View>
      ) : null}

      <MoneySection title="CFDI 4.0">
        <View style={styles.rows}>
          <MoneyRow label={t('invoices.detail.stampedAt')} value={data.stampedLocal} />
          <MoneyRow
            label={t('invoices.detail.expeditionPlace')}
            value={data.branch.postalCode ?? data.issuer.postalCode}
          />
        </View>
        <Button
          size="sm"
          variant="secondary"
          label={`${t('invoices.detail.sale')} ${data.sale.folio}`}
          onPress={() => navigation.navigate('Sale', { id: data.sale.id })}
        />
      </MoneySection>

      <MoneySection title={t('invoices.detail.issuer')}>
        <AppText weight="semibold">{data.issuer.legalName}</AppText>
        <AppText>
          {t('invoices.detail.rfc')}: {data.issuer.rfc}
        </AppText>
        <AppText style={styles.muted}>
          {t('invoices.detail.taxRegime')}:{' '}
          {withName(data.issuer.taxRegime, data.issuer.taxRegimeName)}
        </AppText>
        <AppText style={styles.muted}>
          {t('invoices.detail.postalCode')}: {data.issuer.postalCode}
        </AppText>
      </MoneySection>

      <MoneySection title={t('invoices.detail.receiver')}>
        <AppText weight="semibold">{data.receiver.legalName}</AppText>
        <AppText>
          {t('invoices.detail.rfc')}: {data.receiver.rfc}
        </AppText>
        <AppText style={styles.muted}>
          {t('invoices.detail.taxRegime')}:{' '}
          {withName(data.receiver.taxRegime, data.receiver.taxRegimeName)}
        </AppText>
        <AppText style={styles.muted}>
          {t('invoices.detail.cfdiUse')}:{' '}
          {withName(data.receiver.cfdiUse, data.receiver.cfdiUseName)}
        </AppText>
        <AppText style={styles.muted}>
          {t('invoices.detail.postalCode')}: {data.receiver.postalCode}
        </AppText>
      </MoneySection>

      <MoneySection title={t('invoices.detail.concepts')}>
        {data.concepts.map((concept, index) => (
          <View key={index} style={styles.concept}>
            <View style={styles.conceptText}>
              <AppText weight="semibold">{concept.description}</AppText>
              <AppText variant="small" style={styles.muted}>
                {concept.quantity} × {pesos(concept.unitPrice)}
                {concept.discount
                  ? ` · ${t('invoices.detail.discount')} -${pesos(concept.discount)}`
                  : ''}
              </AppText>
            </View>
            <AppText weight="semibold">{pesos(concept.amount)}</AppText>
          </View>
        ))}
        <View style={styles.totals}>
          {data.saleDiscount > 0 ? (
            <MoneyRow
              label={t('invoices.detail.saleDiscount')}
              value={`-${pesos(data.saleDiscount)}`}
            />
          ) : null}
          <MoneyRow label={t('invoices.detail.subtotal')} value={pesos(data.subtotal)} />
          <MoneyRow label={t('invoices.detail.tax')} value={pesos(data.tax)} />
          <MoneyRow strong large label={t('invoices.detail.total')} value={pesos(data.total)} />
        </View>
        <AppText variant="small" style={styles.muted}>
          {t('invoices.detail.pricesNote')}
        </AppText>
      </MoneySection>

      <MoneySection>
        <View>
          <AppText variant="overline" style={styles.muted}>
            {t('invoices.detail.paymentForm')}
          </AppText>
          <AppText>{withName(data.paymentForm, data.paymentFormName)}</AppText>
        </View>
        <View>
          <AppText variant="overline" style={styles.muted}>
            {t('invoices.detail.paymentMethod')}
          </AppText>
          <AppText>{withName(data.paymentMethod, data.paymentMethodName)}</AppText>
        </View>
        <View>
          <AppText variant="overline" style={styles.muted}>
            {t('invoices.detail.fiscalFolio')}
          </AppText>
          <AppText selectable style={styles.uuid}>
            {data.uuid}
          </AppText>
        </View>
      </MoneySection>

      {data.simulated ? (
        <AppText weight="semibold" style={styles.banner}>
          {t('invoices.simulatedBanner')}
        </AppText>
      ) : null}

      <Modal
        open={cancelOpen}
        title={t('invoices.cancel.title')}
        onClose={() => setCancelOpen(false)}
      >
        <View style={styles.stack}>
          <AppText style={styles.muted}>{t('invoices.cancel.text')}</AppText>
          <TextField
            label={t('invoices.cancel.reason')}
            placeholder={t('invoices.cancel.reasonPlaceholder')}
            multiline
            maxLength={200}
            value={reason}
            onChangeText={setReason}
          />
          <ErrorNote message={actionError} />
          <View style={styles.footer}>
            <Button
              variant="ghost"
              label={t('invoices.cancel.keep')}
              onPress={() => setCancelOpen(false)}
            />
            <Button
              variant="danger"
              label={t('invoices.cancel.confirm')}
              disabled={saving || reason.trim().length < 3}
              onPress={() => cancel()}
            />
          </View>
        </View>
      </Modal>
    </View>
  );

  return (
    <Screen tone="surface">
      <SafeAreaView style={styles.screen} edges={['top']}>
        <PageHeader title={invoice ? invoice.folio : t('invoices.detail.back')} />
        <ScrollView contentContainerStyle={styles.scroll} keyboardShouldPersistTaps="handled">
          {loading ? (
            <Skeleton style={styles.skeleton} />
          ) : error ? (
            <ErrorNote message={error} />
          ) : invoice ? (
            renderInvoice(invoice)
          ) : null}
        </ScrollView>
      </SafeAreaView>
    </Screen>
  );
}

const styles = themed(() =>
  StyleSheet.create({
    screen: { flex: 1 },
    scroll: { paddingHorizontal: gutter, paddingBottom: 40 },
    stack: { gap: 16 },
    skeleton: { height: 280, borderRadius: radius.lg },
    titleRow: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: 10 },
    figure: { fontVariant: ['tabular-nums'] },
    muted: { color: colors.muted },
    actions: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
    warning: { borderRadius: radius.md, backgroundColor: colors.warningSoft, padding: 14 },
    warningText: { color: colors.warningText },
    danger: { borderRadius: radius.md, backgroundColor: colors.dangerSoft, padding: 14 },
    dangerText: { color: colors.dangerText },
    rows: { gap: 8 },
    concept: { flexDirection: 'row', alignItems: 'flex-start', gap: 12 },
    conceptText: { flex: 1, gap: 2 },
    totals: {
      gap: 8,
      borderTopWidth: StyleSheet.hairlineWidth,
      borderTopColor: colors.border,
      paddingTop: 12,
    },
    uuid: { fontSize: 13, fontVariant: ['tabular-nums'] },
    banner: { textAlign: 'center', textTransform: 'uppercase', fontSize: 13 },
    footer: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'flex-end', gap: 8 },
  })
);
