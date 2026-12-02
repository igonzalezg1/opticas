import { RouteProp, useNavigation, useRoute } from '@react-navigation/native';
import { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Keyboard,
  KeyboardAvoidingView,
  Platform,
  ScrollViewInstance,
  ScrollView,
  StyleSheet,
  View,
} from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { t } from '../../core/i18n/i18n';
import { Branch, StaffOption } from '../../core/models/models';
import {
  CreateSalePayload,
  PatientExam,
  PatientOption,
  Prescription,
  StaffReservation,
  StoredFileRef,
} from '../../core/models/money';
import { StockUpdatedEvent } from '../../core/models/realtime';
import { api } from '../../core/services/api';
import { useAuth } from '../../core/services/auth';
import { useRealtime, useRealtimeResync } from '../../core/services/realtime';
import { moneyApi } from '../../core/services/money-api';
import { RootStackParamList } from '../../core/services/navigation';
import { useToasts } from '../../core/services/toast';
import { apiErrorCode } from '../../core/utils/format';
import { formatPhone, pesos } from '../../core/utils/mexico';
import { can } from '../../core/utils/money';
import { moneyErrorMessage } from '../../core/utils/money-errors';
import {
  CartLine,
  PaymentLine,
  cartLineFromProduct,
  cartLineToPayload,
  cartTotals,
  cashChange,
  copyPrescription,
  emptyPrescription,
  formatDiopter,
  hasCashPayment,
  isFree,
  needsPrescriptionFile,
  paymentLinesToPayload,
  paymentsTotal,
  prescriptionHasData,
  prescriptionProblem,
  remainingBalance,
  stockShortfall,
} from '../../core/utils/sales';
import { AppText } from '../../shared/components/app-text/app-text';
import { Badge } from '../../shared/components/badge/badge';
import { Button } from '../../shared/components/button/button';
import { Checkbox } from '../../shared/components/checkbox/checkbox';
import { ErrorNote } from '../../shared/components/error-note/error-note';
import { Modal } from '../../shared/components/modal/modal';
import { MoneyAmountField } from '../../shared/components/money-amount-field/money-amount-field';
import { MoneyDayField } from '../../shared/components/money-day-field/money-day-field';
import { MoneyRow } from '../../shared/components/money-row/money-row';
import { PageHeader } from '../../shared/components/page-header/page-header';
import { RxEditor } from '../../shared/components/rx-editor/rx-editor';
import { RxFile } from '../../shared/components/rx-file/rx-file';
import { SalePatientPicker } from '../../shared/components/sale-patient-picker/sale-patient-picker';
import { SalePaymentLines } from '../../shared/components/sale-payment-lines/sale-payment-lines';
import { SaleSection } from '../../shared/components/sale-section/sale-section';
import { Screen } from '../../shared/components/screen/screen';
import { Select } from '../../shared/components/select/select';
import { Skeleton } from '../../shared/components/skeleton/skeleton';
import { TextField } from '../../shared/components/text-field/text-field';
import { colors, gutter, radius, shadow, themed } from '../../shared/theme';
import { newLineKey } from './sale-line';
import { SaleItemsSection } from './sale-items-section';

const dayLabel = (iso: string) =>
  new Intl.DateTimeFormat('es-MX', { dateStyle: 'medium' }).format(new Date(iso));

/** Punto de venta: arma la venta, la receta y el cobro por secciones, con el total siempre a la vista. */
export function NewSalePage() {
  const { user } = useAuth();
  const toasts = useToasts();
  const insets = useSafeAreaInsets();
  const navigation = useNavigation<NativeStackNavigationProp<RootStackParamList>>();
  const params = useRoute<RouteProp<RootStackParamList, 'NewSale'>>().params;
  const canSell = can(user?.role, 'sell');
  const canPickSeller = can(user?.role, 'sellAsOther');

  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [branches, setBranches] = useState<Branch[]>([]);
  const [branchId, setBranchId] = useState<number | null>(null);
  const [staff, setStaff] = useState<StaffOption[]>([]);
  const [sellerId, setSellerId] = useState<number | null>(null);
  const [patient, setPatient] = useState<PatientOption | null>(null);
  const [reservation, setReservation] = useState<StaffReservation | null>(null);
  const [lines, setLines] = useState<CartLine[]>([]);
  const [generalDiscount, setGeneralDiscount] = useState<number | null>(null);
  const [rx, setRx] = useState<Prescription>(emptyPrescription());
  const [rxOpen, setRxOpen] = useState(false);
  const [exams, setExams] = useState<PatientExam[]>([]);
  const [examId, setExamId] = useState<number | null>(null);
  const [examNote, setExamNote] = useState('');
  const [labOn, setLabOn] = useState(false);
  const [labDraft, setLabDraft] = useState({
    labName: '',
    promisedOn: '',
    frameDescription: '',
    notes: '',
  });
  const [rxFile, setRxFile] = useState<StoredFileRef | null>(null);
  const [rxFileError, setRxFileError] = useState('');
  const [rxSignal, setRxSignal] = useState(0);
  const [notes, setNotes] = useState('');
  const [payments, setPayments] = useState<PaymentLine[]>([]);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [cashPrompt, setCashPrompt] = useState(false);
  const [openingAmount, setOpeningAmount] = useState<number | null>(0);
  const [cashError, setCashError] = useState('');
  const [keyboard, setKeyboard] = useState(false);
  const examToApply = useRef(params?.examId ?? null);
  const scrollRef = useRef<ScrollViewInstance>(null);
  const rxTop = useRef(0);

  useEffect(() => {
    const show = Keyboard.addListener('keyboardDidShow', () => setKeyboard(true));
    const hide = Keyboard.addListener('keyboardDidHide', () => setKeyboard(false));
    return () => {
      show.remove();
      hide.remove();
    };
  }, []);

  useEffect(() => {
    let active = true;
    const load = async () => {
      try {
        const [loadedBranches, loadedStaff] = await Promise.all([
          api.branches(),
          api.staffOptions(),
        ]);
        if (!active) return;
        const activeBranches = loadedBranches.filter((branch) => branch.active);
        setBranches(activeBranches);
        setStaff(
          loadedStaff.filter((member) => ['owner', 'seller', 'cashier'].includes(member.role))
        );
        setSellerId(user?.id ?? null);
        setBranchId(user?.branchId ?? activeBranches[0]?.id ?? null);

        if (params?.reservationId) await loadReservation(params.reservationId);
        else if (params?.patientId) setPatient(await moneyApi.patient(params.patientId));
      } catch (reason) {
        if (active) setLoadError(moneyErrorMessage(reason));
      } finally {
        if (active) setLoading(false);
      }
    };

    const loadReservation = async (id: number) => {
      try {
        const booking = await moneyApi.reservation(id);
        if (!['pending', 'confirmed'].includes(booking.status)) {
          setError(t('sales.errors.RESERVATION_INACTIVE'));
          return;
        }
        setReservation(booking);
        setBranchId(booking.branch.id);
        const [product, bookingPatient] = await Promise.all([
          moneyApi.product(booking.product.id, booking.branch.id),
          booking.patientId ? moneyApi.patient(booking.patientId) : Promise.resolve(null),
        ]);
        const line = cartLineFromProduct(product, newLineKey());
        setLines([
          {
            ...line,
            quantity: booking.quantity,
            available: line.available === null ? null : line.available + booking.quantity,
          },
        ]);
        setPatient(bookingPatient);
      } catch (reason) {
        setError(`${t('sales.pos.reservation.loadError')} ${moneyErrorMessage(reason)}`);
      }
    };

    load();
    return () => {
      active = false;
    };
    // Los parámetros de la ruta solo precargan la venta al abrir la pantalla.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const pickExam = (exam: PatientExam) => {
    setRx(copyPrescription(exam.prescription));
    setExamId(exam.id);
    setExamNote(t('sales.pos.rx.examLoaded', { date: dayLabel(exam.examinedAt) }));
  };

  useEffect(() => {
    setExams([]);
    setExamNote('');
    if (!patient) {
      setExamId(null);
      return;
    }
    let active = true;
    moneyApi
      .patientExams(patient.id)
      .then((loaded) => {
        if (!active) return;
        setExams(loaded);
        const wanted = loaded.find((exam) => exam.id === examToApply.current);
        if (wanted) {
          examToApply.current = null;
          pickExam(wanted);
        }
      })
      .catch(() => active && setExams([]));
    return () => {
      active = false;
    };
  }, [patient]);

  const totals = useMemo(() => cartTotals(lines, generalDiscount ?? 0), [lines, generalDiscount]);
  const paid = paymentsTotal(payments);
  const balance = remainingBalance(totals.total, payments);
  const change = cashChange(payments);
  const hasRx = prescriptionHasData(rx);
  const rxProblem = prescriptionProblem(rx);
  const rxVisible = rxOpen || hasRx;
  const fileMissing = needsPrescriptionFile({
    prescription: rx,
    examId,
    fileId: rxFile?.id,
  });

  const itemsProblem = (() => {
    if (!lines.length) return 'noItems';
    if (lines.some((line) => isFree(line) && (!line.description.trim() || line.unitPrice <= 0)))
      return 'itemIncomplete';
    if (lines.some((line) => stockShortfall(lines, line) > 0)) return 'stock';
    if (rxProblem) return 'rx';
    return '';
  })();

  const saleProblem = (() => {
    if (itemsProblem) return itemsProblem;
    if (fileMissing) return 'rxFile';
    if (labOn && !hasRx) return 'labRx';
    if (paid > totals.total) return 'exceeds';
    if (
      payments.some(
        (line) => line.method === 'cash' && line.received !== null && line.received < line.amount
      )
    )
      return 'cashReceived';
    return '';
  })();

  const chargeLabel =
    paid <= 0
      ? t('sales.pos.actions.saveOpen')
      : paid >= totals.total
      ? t('sales.pos.actions.charge', { amount: pesos(paid) })
      : t('sales.pos.actions.chargeAdvance', { amount: pesos(paid) });

  const buildPayload = (mode: 'quote' | 'sale'): CreateSalePayload => {
    const payload: CreateSalePayload = { status: mode, items: lines.map(cartLineToPayload) };
    if (branchId) payload.branchId = branchId;
    if (patient) payload.patientId = patient.id;
    if (canPickSeller && sellerId && sellerId !== user?.id) payload.sellerId = sellerId;
    if (hasRx) {
      payload.prescription = rx;
      if (examId) payload.examId = examId;
      if (rxFile) payload.prescriptionFileId = rxFile.id;
    }
    if (totals.discount > 0) payload.discount = totals.discount;
    if (notes.trim()) payload.notes = notes.trim();
    if (mode === 'sale') {
      if (reservation) payload.reservationId = reservation.id;
      const paymentPayload = paymentLinesToPayload(payments);
      if (paymentPayload.length) payload.payments = paymentPayload;
      if (labOn && hasRx) {
        payload.labOrder = {
          ...(labDraft.labName.trim() ? { labName: labDraft.labName.trim() } : {}),
          ...(labDraft.promisedOn ? { promisedOn: labDraft.promisedOn } : {}),
          ...(labDraft.frameDescription.trim()
            ? { frameDescription: labDraft.frameDescription.trim() }
            : {}),
          ...(labDraft.notes.trim() ? { notes: labDraft.notes.trim() } : {}),
        };
      }
    }
    return payload;
  };

  const goToRx = () => {
    setRxSignal((value) => value + 1);
    scrollRef.current?.scrollTo({ y: Math.max(0, rxTop.current - 12), animated: true });
  };

  useEffect(() => {
    if (!rxFile) return;
    setRxFileError('');
    setError((current) => (current === t('sales.pos.problems.rxFile') ? '' : current));
  }, [rxFile]);

  const refreshStock = useCallback(async () => {
    const ids = [...new Set(lines.flatMap((line) => (line.productId ? [line.productId] : [])))];
    const held = reservation;
    await Promise.all(
      ids.map(async (id) => {
        try {
          const product = await moneyApi.product(id, branchId ?? undefined);
          if (!product.tracksStock) return;
          const extra = held && held.product.id === id ? held.quantity : 0;
          setLines((current) =>
            current.map((line) =>
              line.productId === id ? { ...line, available: product.stock.available + extra } : line
            )
          );
        } catch {
          // Se conserva la existencia que ya se tenía.
        }
      })
    );
  }, [lines, reservation, branchId]);

  useRealtime('stock.updated', (event: StockUpdatedEvent) => {
    if (event.branchId !== branchId) return;
    const held =
      reservation && reservation.product.id === event.productId ? reservation.quantity : 0;
    const touched = lines.filter(
      (line) => line.productId === event.productId && line.available !== null
    );
    if (!touched.length) return;
    const next = lines.map((line) =>
      line.productId === event.productId && line.available !== null
        ? { ...line, available: event.available + held }
        : line
    );
    setLines(next);
    if (next.some((line) => line.productId === event.productId && stockShortfall(next, line) > 0)) {
      toasts.error(t('sales.pos.items.stockChanged', { name: touched[0].description }));
    }
  });

  useRealtimeResync(() => refreshStock());

  const submit = async (mode: 'quote' | 'sale') => {
    if (saving) return;
    setError('');
    const problem = mode === 'quote' ? itemsProblem : saleProblem;
    if (problem) {
      setError(t(`sales.pos.problems.${problem}`));
      if (problem === 'rxFile') {
        setRxFileError(t('sales.pos.rx.fileMissing'));
        goToRx();
      }
      return;
    }
    setSaving(true);
    try {
      if (mode === 'sale' && hasCashPayment(payments)) {
        const cash = await moneyApi.currentCash(branchId ?? undefined);
        if (!cash) {
          setCashPrompt(true);
          return;
        }
      }
      const sale = await moneyApi.createSale(buildPayload(mode));
      if (mode === 'quote') toasts.success(t('sales.pos.toasts.quote', { folio: sale.folio }));
      else if (change > 0)
        toasts.success(
          t('sales.pos.toasts.saleChange', { folio: sale.folio, change: pesos(change) })
        );
      else toasts.success(t('sales.pos.toasts.sale', { folio: sale.folio }));
      navigation.replace('Sale', { id: sale.id });
    } catch (reason) {
      const code = apiErrorCode(reason);
      if (code === 'CASH_CLOSED') setCashPrompt(true);
      else if (code === 'PRESCRIPTION_FILE_REQUIRED' || code === 'FILE_NOT_FOUND') {
        setRxFileError(moneyErrorMessage(reason));
        goToRx();
      } else setError(moneyErrorMessage(reason));
    } finally {
      setSaving(false);
    }
  };

  const openCashAndCharge = async () => {
    if (saving) return;
    setSaving(true);
    setCashError('');
    try {
      await moneyApi.openCash({
        branchId: branchId ?? undefined,
        openingAmount: Math.max(0, openingAmount ?? 0),
      });
      setCashPrompt(false);
    } catch (reason) {
      if (apiErrorCode(reason) !== 'CASH_ALREADY_OPEN') {
        setCashError(moneyErrorMessage(reason));
        setSaving(false);
        return;
      }
      setCashPrompt(false);
    }
    setSaving(false);
    await submit('sale');
  };

  const removeRx = () => {
    setRx(emptyPrescription());
    setExamId(null);
    setExamNote('');
    setRxFile(null);
    setRxFileError('');
    setRxOpen(false);
    setLabOn(false);
  };

  const toggleLab = (on: boolean) => {
    setLabOn(on);
    if (on && !labDraft.frameDescription) {
      const frame = lines.find((line) => line.kind === 'frame' || line.kind === 'sunglasses');
      if (frame) setLabDraft({ ...labDraft, frameDescription: frame.description });
    }
  };

  const branchName = branches.find((branch) => branch.id === branchId)?.name ?? '';
  const branchLocked = user?.branchId != null || reservation !== null;
  const patientSummary = patient?.fullName ?? t('sales.pos.patient.none');
  const prefill = reservation
    ? { name: reservation.customerName, phone: reservation.customerPhone }
    : null;

  const examOptions = [
    { value: 0, label: t('sales.pos.rx.pickExam') },
    ...exams.map((exam) => ({
      value: exam.id,
      label: t('sales.pos.rx.examOption', {
        date: dayLabel(exam.examinedAt),
        summary: `${formatDiopter(exam.prescription.od.sphere)} / ${formatDiopter(
          exam.prescription.os.sphere
        )}`,
      }),
    })),
  ];

  let body;
  if (loading) {
    body = (
      <View style={styles.stack}>
        <Skeleton style={styles.skeleton} />
        <Skeleton style={styles.skeleton} />
      </View>
    );
  } else if (loadError) {
    body = <ErrorNote message={loadError} />;
  } else if (!canSell) {
    body = (
      <View style={styles.info}>
        <AppText>{t('sales.errors.SALE_LOCKED')}</AppText>
      </View>
    );
  } else {
    body = (
      <View style={styles.stack}>
        {reservation ? (
          <View style={styles.info}>
            <AppText weight="semibold">
              {t('sales.pos.reservation.title', { code: reservation.code })}
            </AppText>
            <AppText>
              {t('sales.pos.reservation.detail', {
                name: reservation.customerName,
                phone: formatPhone(reservation.customerPhone),
              })}
            </AppText>
          </View>
        ) : null}

        {branchLocked || branches.length > 1 ? (
          branchLocked || lines.length > 0 ? (
            <View>
              <AppText variant="overline" style={styles.muted}>
                {t('sales.pos.branch')}
              </AppText>
              <AppText weight="semibold">{branchName}</AppText>
              {reservation ? (
                <AppText variant="small" style={styles.muted}>
                  {t('sales.pos.branchLocked')}
                </AppText>
              ) : null}
            </View>
          ) : (
            <Select
              label={t('sales.pos.branch')}
              value={branchId}
              options={branches.map((branch) => ({ value: branch.id, label: branch.name }))}
              onChange={(id) => {
                setBranchId(id);
                setLines([]);
              }}
            />
          )
        ) : null}

        <SaleSection title={t('sales.pos.patient.title')} summary={patientSummary} defaultOpen>
          <SalePatientPicker patient={patient} onChange={setPatient} prefill={prefill} />
        </SaleSection>

        <SaleSection
          title={t('sales.pos.items.title')}
          summary={lines.length ? `${lines.length} · ${pesos(totals.total)}` : undefined}
          defaultOpen
        >
          <SaleItemsSection branchId={branchId} lines={lines} onChange={setLines} />
        </SaleSection>

        <View onLayout={(event) => (rxTop.current = event.nativeEvent.layout.y)}>
          <SaleSection
            title={t('sales.pos.rx.title')}
            openSignal={rxSignal}
            summary={
              hasRx
                ? `${formatDiopter(rx.od.sphere)} / ${formatDiopter(rx.os.sphere)}`
                : t('sales.pos.rx.hint')
            }
          >
            <AppText style={styles.muted}>{t('sales.pos.rx.hint')}</AppText>
            {patient && exams.length ? (
              <View style={styles.gap}>
                <Select
                  label={t('sales.pos.rx.exam')}
                  value={examId ?? 0}
                  options={examOptions}
                  onChange={(id) => {
                    const exam = exams.find((candidate) => candidate.id === id);
                    if (exam) pickExam(exam);
                  }}
                />
                {examNote ? (
                  <AppText variant="small" style={styles.muted}>
                    {examNote}
                  </AppText>
                ) : null}
              </View>
            ) : patient ? (
              <AppText style={styles.muted}>{t('sales.pos.rx.noExams')}</AppText>
            ) : (
              <AppText style={styles.muted}>{t('sales.pos.rx.needPatient')}</AppText>
            )}
            {rxVisible ? (
              <>
                <RxEditor rx={rx} onChange={setRx} />
                <View style={styles.fileBlock}>
                  <View style={styles.fileHead}>
                    <AppText variant="h3">{t('sales.pos.rx.fileTitle')}</AppText>
                    <Badge
                      tone={examId ? 'neutral' : 'warning'}
                      label={t(examId ? 'sales.pos.rx.fileOptional' : 'sales.pos.rx.fileRequired')}
                    />
                  </View>
                  <AppText variant="small" style={styles.muted}>
                    {t(examId ? 'sales.pos.rx.fileWhyOptional' : 'sales.pos.rx.fileWhyRequired')}
                  </AppText>
                  <RxFile file={rxFile} onChange={setRxFile} />
                  <ErrorNote message={rxFileError} />
                </View>
                <Button
                  size="sm"
                  variant="ghost"
                  label={t('sales.pos.rx.remove')}
                  onPress={removeRx}
                />
              </>
            ) : (
              <Button
                size="sm"
                variant="secondary"
                icon="plus"
                label={t('sales.pos.rx.add')}
                onPress={() => setRxOpen(true)}
              />
            )}
          </SaleSection>
        </View>

        <SaleSection
          title={t('sales.pos.lab.title')}
          summary={labOn ? t('sales.pos.lab.enable') : undefined}
        >
          {hasRx ? (
            <Checkbox
              label={t('sales.pos.lab.enable')}
              hint={t('sales.pos.lab.enableHint')}
              checked={labOn}
              onChange={toggleLab}
            />
          ) : (
            <AppText style={styles.muted}>{t('sales.pos.lab.needRx')}</AppText>
          )}
          {labOn ? (
            <View style={styles.gap}>
              <TextField
                label={t('sales.pos.lab.labName')}
                placeholder={t('sales.pos.lab.labNamePlaceholder')}
                maxLength={80}
                value={labDraft.labName}
                onChangeText={(labName) => setLabDraft({ ...labDraft, labName })}
              />
              <MoneyDayField
                label={t('sales.pos.lab.promisedOn')}
                value={labDraft.promisedOn}
                onChange={(promisedOn) => setLabDraft({ ...labDraft, promisedOn })}
              />
              <TextField
                label={t('sales.pos.lab.frame')}
                placeholder={t('sales.pos.lab.framePlaceholder')}
                maxLength={200}
                value={labDraft.frameDescription}
                onChangeText={(frameDescription) => setLabDraft({ ...labDraft, frameDescription })}
              />
              <TextField
                label={t('sales.pos.lab.notes')}
                multiline
                maxLength={500}
                value={labDraft.notes}
                onChangeText={(labNotes) => setLabDraft({ ...labDraft, notes: labNotes })}
              />
              <AppText variant="small" style={styles.muted}>
                {t('sales.pos.lab.quoteNote')}
              </AppText>
            </View>
          ) : null}
        </SaleSection>

        <SaleSection title={t('sales.pos.notes')} summary={notes.trim() || undefined}>
          <TextField
            accessibilityLabel={t('sales.pos.notes')}
            placeholder={t('sales.pos.notesPlaceholder')}
            multiline
            maxLength={500}
            value={notes}
            onChangeText={setNotes}
          />
          {canPickSeller && staff.length > 1 ? (
            <Select
              label={t('sales.pos.seller')}
              value={sellerId}
              options={staff.map((member) => ({ value: member.id, label: member.name }))}
              onChange={setSellerId}
            />
          ) : null}
        </SaleSection>

        <SaleSection
          title={t('sales.pos.summary.title')}
          summary={`${t('sales.pos.summary.total')} ${pesos(totals.total)}`}
          defaultOpen
        >
          <View style={styles.gap}>
            <MoneyRow label={t('sales.pos.summary.subtotal')} value={pesos(totals.subtotal)} />
            <MoneyAmountField
              label={t('sales.pos.summary.generalDiscount')}
              value={generalDiscount}
              onChange={setGeneralDiscount}
            />
            <View style={styles.totalRow}>
              <MoneyRow
                strong
                large
                label={t('sales.pos.summary.total')}
                value={pesos(totals.total)}
              />
            </View>
            <MoneyRow muted label={t('sales.pos.summary.taxBase')} value={pesos(totals.taxBase)} />
            <MoneyRow muted label={t('sales.pos.summary.tax')} value={pesos(totals.tax)} />
            <AppText variant="small" style={styles.muted}>
              {t('sales.pos.summary.taxIncluded')}
            </AppText>
          </View>
          {fileMissing ? (
            <View style={styles.warning} accessibilityRole="alert">
              <AppText>{t('sales.pos.rx.fileMissing')}</AppText>
              <AppText
                weight="semibold"
                accessibilityRole="link"
                style={styles.link}
                onPress={goToRx}
              >
                {t('sales.pos.rx.fileGo')}
              </AppText>
              <AppText variant="small" style={styles.muted}>
                {t('sales.pos.rx.fileQuoteNote')}
              </AppText>
            </View>
          ) : null}
          <View style={styles.pay}>
            <AppText variant="h3">{t('sales.pos.pay.title')}</AppText>
            <AppText variant="small" style={styles.muted}>
              {t('sales.pos.pay.lead')}
            </AppText>
            <SalePaymentLines lines={payments} onChange={setPayments} due={totals.total} />
            <MoneyRow label={t('sales.pos.summary.paid')} value={pesos(paid)} />
            <MoneyRow strong label={t('sales.pos.summary.balance')} value={pesos(balance)} />
            {change > 0 ? (
              <MoneyRow
                strong
                tone="success"
                label={t('sales.pos.summary.change')}
                value={pesos(change)}
              />
            ) : null}
          </View>
          <Button
            variant="secondary"
            label={t('sales.pos.actions.saveQuote')}
            disabled={saving || !lines.length}
            onPress={() => submit('quote')}
          />
        </SaleSection>
      </View>
    );
  }

  const showBar = !loading && !loadError && canSell && !keyboard;

  return (
    <Screen tone="surface">
      <SafeAreaView style={styles.screen} edges={['top']}>
        <PageHeader title={t('sales.pos.title')} />
        <KeyboardAvoidingView
          style={styles.screen}
          behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        >
          <ScrollView
            ref={scrollRef}
            contentContainerStyle={styles.scroll}
            keyboardShouldPersistTaps="handled"
            keyboardDismissMode="on-drag"
          >
            {body}
          </ScrollView>
          {showBar ? (
            <View style={[styles.bar, { paddingBottom: Math.max(insets.bottom, 12) }]}>
              <ErrorNote message={error} />
              <View style={styles.barRow}>
                <View style={styles.barTotal}>
                  <AppText variant="overline" style={styles.muted}>
                    {t('sales.pos.actions.total')}
                  </AppText>
                  <AppText variant="h2" style={styles.figure}>
                    {pesos(totals.total)}
                  </AppText>
                </View>
                <Button
                  style={styles.barButton}
                  label={saving ? t('sales.pos.actions.saving') : chargeLabel}
                  disabled={saving || !lines.length}
                  onPress={() => submit('sale')}
                />
              </View>
            </View>
          ) : null}
        </KeyboardAvoidingView>

        <Modal
          open={cashPrompt}
          title={t('sales.pos.cashClosed.title')}
          onClose={() => setCashPrompt(false)}
        >
          <View style={styles.gap}>
            <AppText style={styles.muted}>{t('sales.pos.cashClosed.text')}</AppText>
            <MoneyAmountField
              label={t('sales.pos.cashClosed.amount')}
              value={openingAmount}
              onChange={setOpeningAmount}
            />
            <ErrorNote message={cashError} />
            <View style={styles.footer}>
              <Button
                variant="ghost"
                label={t('sales.pos.cashClosed.cancel')}
                onPress={() => setCashPrompt(false)}
              />
              <Button
                variant="dark"
                label={t('sales.pos.cashClosed.open')}
                disabled={saving}
                onPress={() => openCashAndCharge()}
              />
            </View>
          </View>
        </Modal>
      </SafeAreaView>
    </Screen>
  );
}

const styles = themed(() =>
  StyleSheet.create({
    screen: { flex: 1 },
    scroll: { paddingHorizontal: gutter, paddingBottom: 24 },
    stack: { gap: 14 },
    gap: { gap: 14 },
    skeleton: { height: 160, borderRadius: radius.lg },
    muted: { color: colors.muted },
    link: { color: colors.brandText },
    fileBlock: {
      gap: 8,
      borderTopWidth: StyleSheet.hairlineWidth,
      borderTopColor: colors.border,
      paddingTop: 14,
    },
    fileHead: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: 8 },
    warning: { borderRadius: radius.md, backgroundColor: colors.warningSoft, padding: 14, gap: 4 },
    info: { borderRadius: radius.md, backgroundColor: colors.infoSoft, padding: 14, gap: 2 },
    totalRow: {
      borderTopWidth: StyleSheet.hairlineWidth,
      borderTopColor: colors.border,
      paddingTop: 12,
    },
    pay: {
      gap: 12,
      borderTopWidth: StyleSheet.hairlineWidth,
      borderTopColor: colors.border,
      paddingTop: 16,
    },
    bar: {
      gap: 8,
      borderTopWidth: 1,
      borderTopColor: colors.border,
      backgroundColor: colors.card,
      paddingHorizontal: gutter,
      paddingTop: 12,
      ...shadow.raised,
    },
    barRow: { flexDirection: 'row', alignItems: 'center', gap: 12 },
    barTotal: { flexShrink: 1 },
    barButton: { flex: 1 },
    figure: { fontVariant: ['tabular-nums'] },
    footer: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'flex-end', gap: 8 },
  })
);
