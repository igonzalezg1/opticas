import { RouteProp, useNavigation, useRoute } from '@react-navigation/native';
import { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { useCallback, useEffect, useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { t } from '../../core/i18n/i18n';
import { LensDetail, SaleDetail, SalePaymentView } from '../../core/models/money';
import { useAuth } from '../../core/services/auth';
import { useLiveRefresh } from '../../core/services/live-refresh';
import { moneyApi } from '../../core/services/money-api';
import { RootStackParamList } from '../../core/services/navigation';
import { INVOICING_ENABLED } from '../../core/utils/features';
import { formatPhone, pesos } from '../../core/utils/mexico';
import { can, formatDateTime, saleActions } from '../../core/utils/money';
import { moneyErrorMessage } from '../../core/utils/money-errors';
import { prescriptionHasData } from '../../core/utils/sales';
import { AppText } from '../../shared/components/app-text/app-text';
import { Badge } from '../../shared/components/badge/badge';
import { Button } from '../../shared/components/button/button';
import { ErrorNote } from '../../shared/components/error-note/error-note';
import { LabStatusBadge, SaleStatusBadge } from '../../shared/components/sale-status/sale-status';
import { MoneyRow } from '../../shared/components/money-row/money-row';
import { MoneySection } from '../../shared/components/money-section/money-section';
import { shareText } from '../../shared/components/money-print/money-print';
import { PageHeader } from '../../shared/components/page-header/page-header';
import { RxView } from '../../shared/components/rx-view/rx-view';
import { SaleInvoiceForm } from '../../shared/components/sale-invoice-form/sale-invoice-form';
import { ticketText } from '../../shared/components/sale-ticket/sale-ticket';
import { Screen } from '../../shared/components/screen/screen';
import { Skeleton } from '../../shared/components/skeleton/skeleton';
import { colors, gutter, radius, themed } from '../../shared/theme';
import {
  CancelModal,
  ConvertModal,
  DeliverModal,
  LabModal,
  NotesModal,
  PayModal,
  VoidModal,
} from './sale-modals';
import { SaleRxFile } from './sale-rx-file';

type SaleModalName = 'pay' | 'void' | 'deliver' | 'cancel' | 'convert' | 'lab' | 'notes';

const lensText = (detail: LensDetail | null) =>
  detail
    ? [detail.design, detail.material, ...(detail.treatments ?? []), detail.tint, detail.notes]
        .filter(Boolean)
        .join(' · ')
    : '';

/** Detalle de una venta: partidas, receta, pagos y las acciones que permite su estado. */
export function SalePage() {
  const { user } = useAuth();
  const navigation = useNavigation<NativeStackNavigationProp<RootStackParamList>>();
  const { id } = useRoute<RouteProp<RootStackParamList, 'Sale'>>().params;
  const role = user?.role;
  const canSell = can(role, 'sell');
  const canVoid = can(role, 'voidPayment');
  const canCancelSale = can(role, 'cancelSale');
  const canManageLab = can(role, 'manageLab');
  const canInvoice = can(role, 'invoices');

  const [sale, setSale] = useState<SaleDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [actionError, setActionError] = useState('');
  const [modal, setModal] = useState<SaleModalName | null>(null);
  const [voidTarget, setVoidTarget] = useState<SalePaymentView | null>(null);
  const [invoiceOpen, setInvoiceOpen] = useState(false);
  const [ticketLoading, setTicketLoading] = useState(false);

  const load = useCallback(() => {
    setLoading(true);
    setError('');
    moneyApi
      .sale(id)
      .then(setSale)
      .catch((reason: unknown) => setError(moneyErrorMessage(reason)))
      .finally(() => setLoading(false));
  }, [id]);

  useEffect(load, [load]);

  useLiveRefresh(
    ['sale.updated'],
    async () => {
      if (modal !== null) return;
      try {
        setSale(await moneyApi.sale(id));
      } catch {
        // Se conserva lo que ya se ve.
      }
    },
    (event) => event.saleId === id
  );

  const zone = sale?.branch.timezone ?? 'America/Mexico_City';
  const when = (iso: string) => formatDateTime(iso, zone);
  const closeModal = () => setModal(null);

  const shareTicket = async () => {
    if (!sale || ticketLoading) return;
    setTicketLoading(true);
    setActionError('');
    try {
      await shareText(
        ticketText(await moneyApi.saleTicket(sale.id), !!sale.prescriptionFile),
        sale.folio
      );
    } catch (reason) {
      setActionError(moneyErrorMessage(reason));
    } finally {
      setTicketLoading(false);
    }
  };

  const renderSale = (current: SaleDetail) => {
    const actions = saleActions({
      status: current.status,
      balance: current.balance,
      deliveredAt: current.deliveredAt,
      hasInvoice: current.invoice?.status === 'stamped',
    });
    const hasRx = prescriptionHasData(current.prescription);
    const canCreateLab =
      canManageLab && hasRx && current.status !== 'cancelled' && current.status !== 'quote';
    const isOwner = role === 'owner';

    return (
      <View style={styles.stack}>
        <View style={styles.titleBlock}>
          <View style={styles.titleRow}>
            <AppText variant="h1" style={styles.figure}>
              {current.folio}
            </AppText>
            <SaleStatusBadge status={current.status} />
          </View>
          <AppText style={styles.muted}>
            {when(current.createdAt)} · {current.branch.name} · {current.seller.name}
          </AppText>
        </View>

        <View style={styles.primary}>
          {actions.canConvert && canSell ? (
            <Button label={t('sales.detail.actions.convert')} onPress={() => setModal('convert')} />
          ) : null}
          {actions.canPay && canSell ? (
            <Button label={t('sales.detail.actions.pay')} onPress={() => setModal('pay')} />
          ) : null}
          {actions.canDeliver && canSell ? (
            <Button
              variant="dark"
              label={t('sales.detail.actions.deliver')}
              onPress={() => setModal('deliver')}
            />
          ) : null}
          <Button
            variant="secondary"
            icon="share"
            label={t('sales.detail.actions.shareTicket')}
            disabled={ticketLoading}
            onPress={() => shareTicket()}
          />
        </View>
        {ticketLoading ? (
          <AppText variant="small" accessibilityLiveRegion="polite" style={styles.muted}>
            {t('sales.detail.ticket.loading')}
          </AppText>
        ) : null}
        <ErrorNote message={actionError} />

        {current.status === 'cancelled' ? (
          <View style={styles.danger}>
            <AppText style={styles.dangerText}>
              {t('sales.detail.cancelledInfo', {
                date: current.cancelledAt ? when(current.cancelledAt) : '',
                reason: current.cancelReason ?? '',
              })}
            </AppText>
          </View>
        ) : null}

        <MoneySection title={t('sales.detail.items')}>
          {current.items.map((item) => (
            <View key={item.id} style={styles.item}>
              <View style={styles.itemText}>
                <AppText weight="semibold">{item.description}</AppText>
                <AppText variant="small" style={styles.muted}>
                  {t(`sales.kinds.${item.kind}`)}
                  {item.warrantyMonths
                    ? ` · ${t('sales.detail.warranty', { months: item.warrantyMonths })}`
                    : ''}
                </AppText>
                {lensText(item.lensDetail) ? (
                  <AppText variant="small" style={styles.muted}>
                    {lensText(item.lensDetail)}
                  </AppText>
                ) : null}
              </View>
              <View style={styles.itemFigures}>
                <AppText weight="semibold">{pesos(item.total)}</AppText>
                <AppText variant="small" style={styles.muted}>
                  {item.quantity} × {pesos(item.unitPrice)}
                  {item.discount > 0 ? ` · -${pesos(item.discount)}` : ''}
                </AppText>
              </View>
            </View>
          ))}
          <View style={styles.totals}>
            {current.discount > 0 ? (
              <>
                <MoneyRow label={t('sales.detail.subtotal')} value={pesos(current.subtotal)} />
                <MoneyRow
                  label={t('sales.detail.generalDiscount')}
                  value={`-${pesos(current.discount)}`}
                />
              </>
            ) : null}
            <MoneyRow strong large label={t('sales.detail.total')} value={pesos(current.total)} />
          </View>
        </MoneySection>

        {hasRx ? (
          <MoneySection title={t('sales.detail.rx')}>
            <RxView rx={current.prescription} />
            <SaleRxFile
              sale={current}
              hint="missing"
              readOnly={current.status === 'cancelled' || !canSell}
              onSale={setSale}
            />
          </MoneySection>
        ) : null}

        {current.notes ? (
          <MoneySection title={t('sales.detail.notes')}>
            <AppText style={styles.muted}>{current.notes}</AppText>
          </MoneySection>
        ) : null}

        <MoneySection title={t('sales.detail.payments')}>
          {!current.payments.length ? (
            <AppText style={styles.muted}>{t('sales.detail.noPayments')}</AppText>
          ) : (
            current.payments.map((payment) => (
              <View key={payment.id} style={[styles.payment, payment.voidedAt && styles.voided]}>
                <View style={styles.paymentTop}>
                  <View style={styles.itemText}>
                    <View style={styles.inline}>
                      <AppText weight="semibold">{t(`sales.methods.${payment.method}`)}</AppText>
                      {payment.voidedAt ? (
                        <Badge tone="neutral" label={t('sales.detail.voided')} />
                      ) : null}
                    </View>
                    <AppText variant="small" style={styles.muted}>
                      {when(payment.createdAt)}
                      {payment.receivedBy.name
                        ? ` · ${t('sales.detail.receivedBy', { name: payment.receivedBy.name })}`
                        : ''}
                    </AppText>
                    {payment.reference ? (
                      <AppText variant="small" style={styles.muted}>
                        {payment.reference}
                      </AppText>
                    ) : null}
                  </View>
                  <AppText weight="semibold" style={payment.voidedAt ? styles.struck : undefined}>
                    {pesos(payment.amount)}
                  </AppText>
                </View>
                {!payment.voidedAt && canVoid && current.status !== 'cancelled' ? (
                  <Button
                    size="sm"
                    variant="ghost"
                    label={t('sales.detail.voidPayment')}
                    onPress={() => {
                      setVoidTarget(payment);
                      setModal('void');
                    }}
                  />
                ) : null}
              </View>
            ))
          )}
          <View style={styles.totals}>
            <MoneyRow label={t('sales.detail.paid')} value={pesos(current.paid)} />
            <MoneyRow
              strong
              large
              label={t('sales.detail.balance')}
              value={pesos(current.balance)}
            />
          </View>
        </MoneySection>

        <MoneySection title={t('sales.detail.patient')}>
          <View>
            <AppText weight="semibold">{current.patient?.name ?? t('sales.publicSale')}</AppText>
            {current.patient?.phone ? (
              <AppText variant="small" style={styles.muted}>
                {formatPhone(current.patient.phone)}
              </AppText>
            ) : null}
          </View>
          <AppText variant="small" style={styles.muted}>
            {current.deliveredAt
              ? t('sales.detail.deliveredAt', { date: when(current.deliveredAt) })
              : t('sales.detail.notDelivered')}
          </AppText>
          {current.reservation ? (
            <AppText variant="small" style={styles.muted}>
              {t('sales.detail.reservation', { code: current.reservation.code })}
            </AppText>
          ) : null}
          {current.labOrders.length ? (
            <View style={styles.links}>
              <AppText variant="overline" style={styles.muted}>
                {t('sales.detail.labOrders')}
              </AppText>
              {current.labOrders.map((order) => (
                <View key={order.id} style={styles.linkRow}>
                  <Button
                    size="sm"
                    variant="secondary"
                    label={t('sales.detail.labOrderOpen', { folio: order.folio })}
                    onPress={() => navigation.navigate('LabOrder', { id: order.id })}
                  />
                  <LabStatusBadge status={order.status} />
                </View>
              ))}
            </View>
          ) : null}
          {INVOICING_ENABLED && current.invoice ? (
            <View style={styles.links}>
              <AppText variant="overline" style={styles.muted}>
                {t('sales.detail.invoice')}
              </AppText>
              <View style={styles.linkRow}>
                <Button
                  size="sm"
                  variant="secondary"
                  label={t('sales.detail.invoiceOpen', { folio: current.invoice.folio })}
                  onPress={() => {
                    if (current.invoice) navigation.navigate('Invoice', { id: current.invoice.id });
                  }}
                />
                {current.invoice.status === 'cancelled' ? (
                  <Badge tone="danger" label={t('sales.detail.invoiceCancelled')} />
                ) : null}
              </View>
            </View>
          ) : null}
        </MoneySection>

        <MoneySection title={t('sales.detail.actions.title')}>
          {canCreateLab && !current.labOrders.length ? (
            <Button
              variant="secondary"
              icon="beaker"
              label={t('sales.detail.actions.lab')}
              onPress={() => setModal('lab')}
            />
          ) : null}
          {actions.canInvoice && canInvoice ? (
            <Button
              variant="secondary"
              icon="document-text"
              label={t('sales.detail.actions.invoice')}
              onPress={() => setInvoiceOpen(true)}
            />
          ) : null}
          {canSell ? (
            <Button
              variant="secondary"
              icon="pencil-square"
              label={t('sales.detail.actions.notes')}
              onPress={() => setModal('notes')}
            />
          ) : null}
          {actions.canCancel && canCancelSale ? (
            <Button
              variant="danger"
              icon="x-circle"
              label={t('sales.detail.actions.cancel')}
              onPress={() => setModal('cancel')}
            />
          ) : null}
        </MoneySection>

        <PayModal sale={current} open={modal === 'pay'} onClose={closeModal} onSale={setSale} />
        <VoidModal
          sale={current}
          payment={voidTarget}
          open={modal === 'void'}
          onClose={closeModal}
          onSale={setSale}
        />
        <DeliverModal
          sale={current}
          open={modal === 'deliver'}
          isOwner={isOwner}
          onClose={closeModal}
          onSale={setSale}
        />
        <CancelModal
          sale={current}
          open={modal === 'cancel'}
          onClose={closeModal}
          onSale={setSale}
        />
        <ConvertModal
          sale={current}
          open={modal === 'convert'}
          canManageLab={canManageLab}
          onClose={closeModal}
          onSale={setSale}
        />
        <LabModal sale={current} open={modal === 'lab'} onClose={closeModal} onSale={setSale} />
        <NotesModal sale={current} open={modal === 'notes'} onClose={closeModal} onSale={setSale} />
        <SaleInvoiceForm
          open={invoiceOpen}
          sale={current}
          onClose={() => setInvoiceOpen(false)}
          onCreated={(invoice) => {
            setInvoiceOpen(false);
            navigation.navigate('Invoice', { id: invoice.id });
          }}
        />
      </View>
    );
  };

  return (
    <Screen tone="surface">
      <SafeAreaView style={styles.screen} edges={['top']}>
        <PageHeader title={sale?.folio ?? t('sales.detail.back')} />
        <ScrollView contentContainerStyle={styles.scroll} keyboardShouldPersistTaps="handled">
          {loading && !sale ? (
            <View style={styles.stack}>
              <Skeleton style={styles.skeleton} />
              <Skeleton style={styles.skeleton} />
            </View>
          ) : error ? (
            <ErrorNote message={error} />
          ) : sale ? (
            renderSale(sale)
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
    skeleton: { height: 180, borderRadius: radius.lg },
    titleBlock: { gap: 4 },
    titleRow: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: 10 },
    primary: { gap: 10 },
    figure: { fontVariant: ['tabular-nums'] },
    muted: { color: colors.muted },
    danger: { borderRadius: radius.md, backgroundColor: colors.dangerSoft, padding: 14 },
    dangerText: { color: colors.dangerText },
    item: { flexDirection: 'row', alignItems: 'flex-start', gap: 12 },
    itemText: { flex: 1, gap: 2 },
    itemFigures: { alignItems: 'flex-end' },
    totals: {
      gap: 8,
      borderTopWidth: StyleSheet.hairlineWidth,
      borderTopColor: colors.border,
      paddingTop: 12,
    },
    payment: { gap: 6 },
    paymentTop: { flexDirection: 'row', alignItems: 'flex-start', gap: 12 },
    voided: { opacity: 0.6 },
    struck: { textDecorationLine: 'line-through' },
    inline: { flexDirection: 'row', alignItems: 'center', gap: 8 },
    links: { gap: 8 },
    linkRow: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: 8 },
  })
);
