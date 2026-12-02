import { RouteProp, useNavigation, useRoute } from '@react-navigation/native';
import { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { useCallback, useEffect, useState } from 'react';
import { Linking, ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { t } from '../../core/i18n/i18n';
import { Branch } from '../../core/models/models';
import { LAB_BOARD_STATUSES, LabOrderDetail, LabOrderStatus } from '../../core/models/money';
import { api } from '../../core/services/api';
import { useAuth } from '../../core/services/auth';
import { useLiveRefresh } from '../../core/services/live-refresh';
import { moneyApi } from '../../core/services/money-api';
import { RootStackParamList } from '../../core/services/navigation';
import { useToasts } from '../../core/services/toast';
import { formatPhone, pesos } from '../../core/utils/mexico';
import {
  can,
  formatDateTime,
  formatLocalDate,
  labStatusIsClosed,
  nextLabStatus,
} from '../../core/utils/money';
import { moneyErrorMessage } from '../../core/utils/money-errors';
import { lensDetailIsEmpty } from '../../core/utils/sales';
import { AppText } from '../../shared/components/app-text/app-text';
import { Badge } from '../../shared/components/badge/badge';
import { Button } from '../../shared/components/button/button';
import { ErrorNote } from '../../shared/components/error-note/error-note';
import { Modal } from '../../shared/components/modal/modal';
import { MoneyChips } from '../../shared/components/money-chips/money-chips';
import { MoneyDayField } from '../../shared/components/money-day-field/money-day-field';
import { MoneyRow } from '../../shared/components/money-row/money-row';
import { MoneySection } from '../../shared/components/money-section/money-section';
import { shareText } from '../../shared/components/money-print/money-print';
import { PageHeader } from '../../shared/components/page-header/page-header';
import { RxFile } from '../../shared/components/rx-file/rx-file';
import { RxView } from '../../shared/components/rx-view/rx-view';
import { LabStatusBadge } from '../../shared/components/sale-status/sale-status';
import { Screen } from '../../shared/components/screen/screen';
import { Skeleton } from '../../shared/components/skeleton/skeleton';
import { TextField } from '../../shared/components/text-field/text-field';
import { colors, gutter, radius, themed } from '../../shared/theme';
import { labOrderText } from './lab-order-text';

type LabModalName = 'edit' | 'cancel';

const emptyForm = () => ({
  labName: '',
  promisedOn: '',
  frameDescription: '',
  notes: '',
  design: '',
  material: '',
  treatments: '',
  tint: '',
  lensNotes: '',
});

/** Una orden de laboratorio: la receta y las micas como las necesita el laboratorio. */
export function LabOrderPage() {
  const { user } = useAuth();
  const toasts = useToasts();
  const navigation = useNavigation<NativeStackNavigationProp<RootStackParamList>>();
  const { id } = useRoute<RouteProp<RootStackParamList, 'LabOrder'>>().params;
  const canManage = can(user?.role, 'manageLab');
  const isOwner = user?.role === 'owner';

  const [order, setOrder] = useState<LabOrderDetail | null>(null);
  const [branches, setBranches] = useState<Branch[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [actionError, setActionError] = useState('');
  const [saving, setSaving] = useState(false);
  const [modal, setModal] = useState<LabModalName | null>(null);
  const [statusChoice, setStatusChoice] = useState<LabOrderStatus | null>(null);
  const [statusNote, setStatusNote] = useState('');
  const [form, setForm] = useState(emptyForm());

  const applyOrder = (next: LabOrderDetail) => {
    setOrder(next);
    setStatusChoice(nextLabStatus(next.status));
    setStatusNote('');
  };

  const load = useCallback(() => {
    setLoading(true);
    setError('');
    moneyApi
      .labOrder(id)
      .then(applyOrder)
      .catch((reason: unknown) => setError(moneyErrorMessage(reason)))
      .finally(() => setLoading(false));
  }, [id]);

  useEffect(load, [load]);

  useLiveRefresh(
    ['lab.updated'],
    async () => {
      if (saving) return;
      try {
        setOrder(await moneyApi.labOrder(id));
      } catch {
        // Se conserva lo que ya se ve.
      }
    },
    (event) => event.labOrderId === id
  );

  useEffect(() => {
    api
      .branches()
      .then(setBranches)
      .catch(() => undefined);
  }, []);

  const zone =
    branches.find((branch) => branch.id === order?.branchId)?.timezone ?? 'America/Mexico_City';
  const when = (iso: string) => formatDateTime(iso, zone);
  const closed = !order || labStatusIsClosed(order.status);

  const choices = (() => {
    if (!order || closed) return [];
    const index = LAB_BOARD_STATUSES.indexOf(order.status as (typeof LAB_BOARD_STATUSES)[number]);
    return LAB_BOARD_STATUSES.filter((_, position) =>
      isOwner ? position !== index : position > index
    );
  })();

  const run = async (action: () => Promise<void>) => {
    if (saving) return;
    setSaving(true);
    setActionError('');
    try {
      await action();
    } catch (reason) {
      setActionError(moneyErrorMessage(reason));
    } finally {
      setSaving(false);
    }
  };

  const changeStatus = (status: LabOrderStatus, note: string) =>
    run(async () => {
      if (!order) return;
      applyOrder(await moneyApi.changeLabStatus(order.id, status, note.trim() || undefined));
      toasts.success(t('lab.detail.status.toast', { status: t(`lab.status.${status}`) }));
      setModal(null);
    });

  const openEdit = () => {
    if (!order) return;
    setActionError('');
    setForm({
      labName: order.labName ?? '',
      promisedOn: order.promisedOn ?? '',
      frameDescription: order.frameDescription ?? '',
      notes: order.notes ?? '',
      design: order.lensDetail.design ?? '',
      material: order.lensDetail.material ?? '',
      treatments: (order.lensDetail.treatments ?? []).join(', '),
      tint: order.lensDetail.tint ?? '',
      lensNotes: order.lensDetail.notes ?? '',
    });
    setModal('edit');
  };

  const saveEdit = () =>
    run(async () => {
      if (!order) return;
      const treatments = form.treatments
        .split(',')
        .map((item) => item.trim())
        .filter(Boolean);
      applyOrder(
        await moneyApi.updateLabOrder(order.id, {
          labName: form.labName.trim() || null,
          promisedOn: form.promisedOn || null,
          frameDescription: form.frameDescription.trim() || null,
          notes: form.notes.trim() || null,
          lensDetail: {
            design: form.design.trim() || null,
            material: form.material.trim() || null,
            treatments,
            tint: form.tint.trim() || null,
            notes: form.lensNotes.trim() || null,
          },
        })
      );
      toasts.success(t('lab.detail.editModal.toast'));
      setModal(null);
    });

  const field = (key: keyof ReturnType<typeof emptyForm>) => ({
    value: form[key],
    onChangeText: (value: string) => setForm((current) => ({ ...current, [key]: value })),
  });

  const renderOrder = (current: LabOrderDetail) => {
    const lens = current.lensDetail;
    const lensRows: [string, string | undefined][] = [
      [t('lab.detail.design'), lens.design ?? undefined],
      [t('lab.detail.material'), lens.material ?? undefined],
      [
        t('lab.detail.treatments'),
        lens.treatments?.length ? lens.treatments.join(', ') : undefined,
      ],
      [t('lab.detail.tint'), lens.tint ?? undefined],
      [t('lab.detail.notes'), lens.notes ?? undefined],
    ];
    const stepIndex = LAB_BOARD_STATUSES.indexOf(
      current.status as (typeof LAB_BOARD_STATUSES)[number]
    );

    return (
      <View style={styles.stack}>
        <View style={styles.titleBlock}>
          <View style={styles.titleRow}>
            <AppText variant="h1" style={styles.figure}>
              {current.folio}
            </AppText>
            <LabStatusBadge status={current.status} />
            {current.late ? <Badge tone="danger" label={t('lab.board.late')} /> : null}
          </View>
          <AppText style={styles.muted}>
            {current.patient?.name ?? t('lab.detail.noPatient')} · {current.branch.name}
          </AppText>
        </View>

        <View style={styles.actions}>
          {current.whatsappLink ? (
            <Button
              variant="secondary"
              icon="chat-bubble-left-right"
              label={t('lab.detail.whatsapp')}
              accessibilityLabel={t('lab.detail.whatsappHint')}
              onPress={() => {
                if (current.whatsappLink) Linking.openURL(current.whatsappLink);
              }}
            />
          ) : null}
          <Button
            variant="secondary"
            icon="share"
            label={t('lab.detail.share')}
            onPress={() => shareText(labOrderText(current, when(current.createdAt)), current.folio)}
          />
          {canManage && !closed ? (
            <Button
              variant="secondary"
              icon="pencil-square"
              label={t('lab.detail.edit')}
              onPress={openEdit}
            />
          ) : null}
        </View>

        {current.late ? (
          <View style={styles.danger}>
            <AppText style={styles.dangerText}>{t('lab.detail.lateInfo')}</AppText>
          </View>
        ) : null}

        <View style={styles.steps} accessibilityLabel={t('lab.board.tabs')}>
          {LAB_BOARD_STATUSES.map((step, index) => (
            <View key={step} style={styles.step}>
              <View
                style={[
                  styles.stepBar,
                  current.status !== 'cancelled' && stepIndex >= index && styles.stepDone,
                ]}
              />
              <AppText
                variant="small"
                numberOfLines={1}
                weight={current.status === step ? 'bold' : undefined}
                style={current.status === step ? undefined : styles.muted}
              >
                {t(`lab.status.${step}`)}
              </AppText>
            </View>
          ))}
        </View>

        <MoneySection title={t('lab.detail.rx')}>
          <RxView rx={current.prescription} />
          <View style={styles.signedRx}>
            <AppText weight="semibold">{t('lab.detail.signedRx')}</AppText>
            <RxFile file={current.prescriptionFile} onChange={() => undefined} readOnly />
          </View>
        </MoneySection>

        <MoneySection title={t('lab.detail.lens')}>
          {lensDetailIsEmpty(lens) ? (
            <AppText style={styles.muted}>{t('lab.detail.noLens')}</AppText>
          ) : (
            lensRows
              .filter(([, value]) => !!value)
              .map(([label, value]) => (
                <View key={label}>
                  <AppText variant="overline" style={styles.muted}>
                    {label}
                  </AppText>
                  <AppText weight="semibold">{value}</AppText>
                </View>
              ))
          )}
        </MoneySection>

        <MoneySection title={t('lab.detail.frame')}>
          <AppText style={current.frameDescription ? undefined : styles.muted}>
            {current.frameDescription ?? t('lab.detail.noFrame')}
          </AppText>
          {current.notes ? (
            <View>
              <AppText variant="overline" style={styles.muted}>
                {t('lab.detail.notes')}
              </AppText>
              <AppText>{current.notes}</AppText>
            </View>
          ) : null}
        </MoneySection>

        {canManage && !closed ? (
          <MoneySection title={t('lab.detail.status.title')}>
            <AppText weight="medium">{t('lab.detail.status.label')}</AppText>
            <MoneyChips
              options={choices.map((status) => ({
                value: status,
                label: t(`lab.status.${status}`),
              }))}
              value={statusChoice}
              onChange={setStatusChoice}
            />
            {statusChoice === 'ready' ? (
              <AppText variant="small" style={styles.muted}>
                {t('lab.detail.status.readyHint')}
              </AppText>
            ) : null}
            <TextField
              label={t('lab.detail.status.note')}
              placeholder={t('lab.detail.status.notePlaceholder')}
              multiline
              maxLength={300}
              value={statusNote}
              onChangeText={setStatusNote}
            />
            <ErrorNote message={modal ? '' : actionError} />
            <View style={styles.actions}>
              <Button
                variant="dark"
                label={t('lab.detail.status.submit')}
                disabled={saving || !statusChoice}
                onPress={() => statusChoice && changeStatus(statusChoice, statusNote)}
              />
              <Button
                variant="danger"
                label={t('lab.detail.status.cancelOrder')}
                onPress={() => {
                  setActionError('');
                  setModal('cancel');
                }}
              />
            </View>
          </MoneySection>
        ) : null}

        <MoneySection title={t('lab.detail.sale')}>
          <Button
            size="sm"
            variant="secondary"
            label={t('lab.detail.saleOpen', { folio: current.sale.folio ?? '' })}
            onPress={() => navigation.navigate('Sale', { id: current.saleId })}
          />
          {current.sale.balance > 0 ? (
            <AppText variant="small" style={styles.warning}>
              {t('lab.detail.saleBalance', { amount: pesos(current.sale.balance) })}
            </AppText>
          ) : null}
          <View style={styles.rows}>
            <MoneyRow
              label={t('lab.detail.labName')}
              value={current.labName ?? t('lab.board.noLab')}
              strong
            />
            <MoneyRow
              label={t('lab.detail.promisedOn')}
              value={
                current.promisedOn ? formatLocalDate(current.promisedOn) : t('lab.board.noDate')
              }
              strong
            />
            <MoneyRow label={t('lab.detail.createdAt')} value={when(current.createdAt)} />
            {current.patient?.phone ? (
              <MoneyRow label={t('common.phone')} value={formatPhone(current.patient.phone)} />
            ) : null}
          </View>
          {current.notifiedAt ? (
            <AppText variant="small" style={styles.success}>
              {t('lab.detail.notified', { date: when(current.notifiedAt) })}
            </AppText>
          ) : null}
        </MoneySection>

        <MoneySection title={t('lab.detail.history')}>
          {current.history
            .slice()
            .reverse()
            .map((entry, index) => (
              <View key={index} style={styles.entry}>
                <View style={styles.dot} />
                <View style={styles.entryText}>
                  <AppText weight="semibold">{t(`lab.status.${entry.status}`)}</AppText>
                  <AppText variant="small" style={styles.muted}>
                    {when(entry.at)}
                    {entry.userName
                      ? ` · ${t('lab.detail.historyBy', { name: entry.userName })}`
                      : ''}
                  </AppText>
                  {entry.note ? <AppText>{entry.note}</AppText> : null}
                </View>
              </View>
            ))}
        </MoneySection>

        <Modal
          open={modal === 'edit'}
          title={t('lab.detail.editModal.title')}
          onClose={() => setModal(null)}
        >
          <View style={styles.stack}>
            <TextField label={t('lab.detail.labName')} maxLength={80} {...field('labName')} />
            <MoneyDayField
              label={t('lab.detail.promisedOn')}
              value={form.promisedOn}
              onChange={(promisedOn) => setForm({ ...form, promisedOn })}
            />
            <TextField
              label={t('lab.detail.frame')}
              maxLength={200}
              {...field('frameDescription')}
            />
            <TextField label={t('lab.detail.design')} maxLength={40} {...field('design')} />
            <TextField label={t('lab.detail.material')} maxLength={80} {...field('material')} />
            <TextField
              label={t('lab.detail.treatments')}
              hint={t('lab.detail.editModal.treatmentsHint')}
              {...field('treatments')}
            />
            <TextField label={t('lab.detail.tint')} maxLength={80} {...field('tint')} />
            <TextField
              label={t('lab.detail.notes')}
              multiline
              maxLength={500}
              {...field('lensNotes')}
            />
            <TextField label={t('common.notes')} multiline maxLength={500} {...field('notes')} />
            <ErrorNote message={actionError} />
            <View style={styles.footer}>
              <Button variant="ghost" label={t('common.cancel')} onPress={() => setModal(null)} />
              <Button
                variant="dark"
                label={t('lab.detail.editModal.save')}
                disabled={saving}
                onPress={() => saveEdit()}
              />
            </View>
          </View>
        </Modal>

        <Modal
          open={modal === 'cancel'}
          title={t('lab.detail.status.cancelTitle')}
          onClose={() => setModal(null)}
        >
          <View style={styles.stack}>
            <AppText style={styles.muted}>{t('lab.detail.status.cancelText')}</AppText>
            <TextField
              label={t('lab.detail.status.note')}
              multiline
              maxLength={300}
              value={statusNote}
              onChangeText={setStatusNote}
            />
            <ErrorNote message={actionError} />
            <View style={styles.footer}>
              <Button
                variant="ghost"
                label={t('lab.detail.status.keep')}
                onPress={() => setModal(null)}
              />
              <Button
                variant="danger"
                label={t('lab.detail.status.cancelConfirm')}
                disabled={saving}
                onPress={() => changeStatus('cancelled', statusNote)}
              />
            </View>
          </View>
        </Modal>
      </View>
    );
  };

  return (
    <Screen tone="surface">
      <SafeAreaView style={styles.screen} edges={['top']}>
        <PageHeader title={order?.folio ?? t('lab.detail.back')} />
        <ScrollView contentContainerStyle={styles.scroll} keyboardShouldPersistTaps="handled">
          {loading && !order ? (
            <View style={styles.stack}>
              <Skeleton style={styles.skeleton} />
              <Skeleton style={styles.skeleton} />
            </View>
          ) : error ? (
            <ErrorNote message={error} />
          ) : order ? (
            renderOrder(order)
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
    figure: { fontVariant: ['tabular-nums'] },
    muted: { color: colors.muted },
    signedRx: { gap: 8, marginTop: 8 },
    warning: { color: colors.warningText },
    success: { color: colors.successText },
    actions: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
    danger: { borderRadius: radius.md, backgroundColor: colors.dangerSoft, padding: 14 },
    dangerText: { color: colors.dangerText },
    steps: { flexDirection: 'row', gap: 4 },
    step: { flex: 1, gap: 6 },
    stepBar: { height: 6, borderRadius: radius.pill, backgroundColor: colors.border },
    stepDone: { backgroundColor: colors.brand },
    rows: { gap: 8 },
    entry: { flexDirection: 'row', gap: 12 },
    dot: { width: 10, height: 10, marginTop: 7, borderRadius: 5, backgroundColor: colors.brand },
    entryText: { flex: 1, gap: 2 },
    footer: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'flex-end', gap: 8 },
  })
);
