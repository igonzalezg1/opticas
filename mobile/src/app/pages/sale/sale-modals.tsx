import { useNavigation } from '@react-navigation/native';
import { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { ReactNode, useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { t } from '../../core/i18n/i18n';
import { SaleDetail, SalePaymentView } from '../../core/models/money';
import { moneyApi } from '../../core/services/money-api';
import { RootStackParamList } from '../../core/services/navigation';
import { useToasts } from '../../core/services/toast';
import { apiErrorCode } from '../../core/utils/format';
import { pesos } from '../../core/utils/mexico';
import { moneyErrorMessage } from '../../core/utils/money-errors';
import {
  PaymentLine,
  cashChange,
  hasCashPayment,
  paymentLinesToPayload,
  prescriptionHasData,
} from '../../core/utils/sales';
import { AppText } from '../../shared/components/app-text/app-text';
import { Button } from '../../shared/components/button/button';
import { Checkbox } from '../../shared/components/checkbox/checkbox';
import { ErrorNote } from '../../shared/components/error-note/error-note';
import { Modal } from '../../shared/components/modal/modal';
import { MoneyDayField } from '../../shared/components/money-day-field/money-day-field';
import {
  SalePaymentLines,
  newPaymentLine,
} from '../../shared/components/sale-payment-lines/sale-payment-lines';
import { TextField } from '../../shared/components/text-field/text-field';
import { SaleRxFile, saleFileMissing } from './sale-rx-file';
import { colors, themed } from '../../shared/theme';

interface BaseProps {
  sale: SaleDetail;
  open: boolean;
  onClose: () => void;
  onSale: (sale: SaleDetail) => void;
}

/** Estado común de una acción: guardando, error y si la causa fue la caja cerrada. */
function useAction(onClose: () => void) {
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [cashClosed, setCashClosed] = useState(false);

  const reset = () => {
    setError('');
    setCashClosed(false);
  };

  const run = async (action: () => Promise<void>) => {
    if (saving) return;
    setSaving(true);
    reset();
    try {
      await action();
    } catch (reason) {
      setCashClosed(apiErrorCode(reason) === 'CASH_CLOSED');
      setError(moneyErrorMessage(reason));
    } finally {
      setSaving(false);
    }
  };

  return { saving, error, cashClosed, setError, setCashClosed, reset, run, close: onClose };
}

async function cashIsOpen(sale: SaleDetail, lines: PaymentLine[]): Promise<boolean> {
  if (!hasCashPayment(lines)) return true;
  return !!(await moneyApi.currentCash(sale.branch.id));
}

function Footer({ children }: { children: ReactNode }) {
  return <View style={styles.footer}>{children}</View>;
}

function CashClosedLink({ onClose }: { onClose: () => void }) {
  const navigation = useNavigation<NativeStackNavigationProp<RootStackParamList>>();
  return (
    <Button
      size="sm"
      variant="secondary"
      label={t('sales.detail.pay.openCash')}
      onPress={() => {
        onClose();
        navigation.navigate('Cash');
      }}
    />
  );
}

export function PayModal({ sale, open, onClose, onSale }: BaseProps) {
  const toasts = useToasts();
  const action = useAction(onClose);
  const [lines, setLines] = useState<PaymentLine[]>([]);

  useEffect(() => {
    if (!open) return;
    action.reset();
    setLines([newPaymentLine('cash', sale.balance)]);
    // Al abrir se reinicia el cobro con el saldo actual.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  const [line] = lines;
  const valid = !!line && line.amount > 0 && line.amount <= sale.balance + 0.001;

  const pay = () =>
    action.run(async () => {
      if (!(await cashIsOpen(sale, [line]))) {
        action.setCashClosed(true);
        action.setError(t('sales.errors.CASH_CLOSED'));
        return;
      }
      const [payload] = paymentLinesToPayload([line]);
      const change = cashChange([line]);
      onSale(await moneyApi.addPayment(sale.id, payload));
      toasts.success(
        change > 0
          ? `${t('sales.detail.pay.toast')} ${t('sales.pos.summary.change')}: ${pesos(change)}`
          : t('sales.detail.pay.toast')
      );
      onClose();
    });

  return (
    <Modal open={open} title={t('sales.detail.pay.title')} onClose={onClose}>
      <View style={styles.body}>
        <AppText style={styles.muted}>
          {t('sales.detail.pay.balance', { amount: pesos(sale.balance) })}
        </AppText>
        <SalePaymentLines lines={lines} onChange={setLines} due={sale.balance} single />
        <ErrorNote message={action.error} />
        {action.cashClosed ? <CashClosedLink onClose={onClose} /> : null}
        <Footer>
          <Button variant="ghost" label={t('common.cancel')} onPress={onClose} />
          <Button
            label={t('sales.detail.pay.submit')}
            disabled={action.saving || !valid}
            onPress={() => pay()}
          />
        </Footer>
      </View>
    </Modal>
  );
}

export function VoidModal({ payment, ...base }: BaseProps & { payment: SalePaymentView | null }) {
  const action = useAction(base.onClose);
  useEffect(() => {
    if (base.open) action.reset();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [base.open]);

  return (
    <Modal open={base.open} title={t('sales.detail.voidTitle')} onClose={base.onClose}>
      <View style={styles.body}>
        {payment ? (
          <AppText style={styles.muted}>
            {t('sales.detail.voidText', { amount: pesos(payment.amount) })}
          </AppText>
        ) : null}
        <ErrorNote message={action.error} />
        <Footer>
          <Button variant="ghost" label={t('common.cancel')} onPress={base.onClose} />
          <Button
            variant="danger"
            label={t('sales.detail.voidConfirm')}
            disabled={action.saving || !payment}
            onPress={() =>
              action.run(async () => {
                if (!payment) return;
                base.onSale(await moneyApi.voidPayment(base.sale.id, payment.id));
                base.onClose();
              })
            }
          />
        </Footer>
      </View>
    </Modal>
  );
}

export function DeliverModal({
  sale,
  open,
  onClose,
  onSale,
  isOwner,
}: BaseProps & { isOwner: boolean }) {
  const toasts = useToasts();
  const action = useAction(onClose);
  useEffect(() => {
    if (open) action.reset();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  return (
    <Modal open={open} title={t('sales.detail.deliver.title')} onClose={onClose}>
      <View style={styles.body}>
        <AppText style={styles.muted}>{t('sales.detail.deliver.text')}</AppText>
        {sale.balance > 0 ? (
          <View style={styles.warning}>
            <AppText style={styles.warningText}>
              {t('sales.detail.deliver.pending', { amount: pesos(sale.balance) })}
              {!isOwner ? ` ${t('sales.detail.deliver.forceHint')}` : ''}
            </AppText>
          </View>
        ) : null}
        <ErrorNote message={action.error} />
        <Footer>
          <Button variant="ghost" label={t('common.cancel')} onPress={onClose} />
          <Button
            variant="dark"
            label={
              sale.balance > 0
                ? t('sales.detail.deliver.ownerForce')
                : t('sales.detail.deliver.confirm')
            }
            disabled={action.saving || (sale.balance > 0 && !isOwner)}
            onPress={() =>
              action.run(async () => {
                onSale(await moneyApi.deliverSale(sale.id, sale.balance > 0 && isOwner));
                toasts.success(t('sales.detail.deliver.toast'));
                onClose();
              })
            }
          />
        </Footer>
      </View>
    </Modal>
  );
}

export function CancelModal({ sale, open, onClose, onSale }: BaseProps) {
  const toasts = useToasts();
  const action = useAction(onClose);
  const [reason, setReason] = useState('');
  useEffect(() => {
    if (!open) return;
    action.reset();
    setReason('');
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  return (
    <Modal open={open} title={t('sales.detail.cancel.title')} onClose={onClose}>
      <View style={styles.body}>
        <AppText style={styles.muted}>{t('sales.detail.cancel.text')}</AppText>
        <TextField
          label={t('sales.detail.cancel.reason')}
          placeholder={t('sales.detail.cancel.reasonPlaceholder')}
          multiline
          maxLength={200}
          value={reason}
          onChangeText={setReason}
        />
        <ErrorNote message={action.error} />
        <Footer>
          <Button variant="ghost" label={t('sales.detail.cancel.keep')} onPress={onClose} />
          <Button
            variant="danger"
            label={t('sales.detail.cancel.confirm')}
            disabled={action.saving || reason.trim().length < 3}
            onPress={() =>
              action.run(async () => {
                onSale(await moneyApi.cancelSale(sale.id, reason.trim()));
                toasts.success(t('sales.detail.cancel.toast'));
                onClose();
              })
            }
          />
        </Footer>
      </View>
    </Modal>
  );
}

export function ConvertModal({
  sale,
  open,
  onClose,
  onSale,
  canManageLab,
}: BaseProps & { canManageLab: boolean }) {
  const toasts = useToasts();
  const action = useAction(onClose);
  const [lines, setLines] = useState<PaymentLine[]>([]);
  const [lab, setLab] = useState(false);
  const [draft, setDraft] = useState({ labName: '', promisedOn: '' });
  const hasRx = prescriptionHasData(sale.prescription);

  useEffect(() => {
    if (!open) return;
    action.reset();
    setLines([]);
    setLab(false);
    setDraft({ labName: '', promisedOn: '' });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  const handwritten = hasRx && !sale.examId;

  const convert = () =>
    action.run(async () => {
      if (saleFileMissing(sale)) {
        action.setError(t('sales.detail.rxFile.missing'));
        return;
      }
      if (!(await cashIsOpen(sale, lines))) {
        action.setCashClosed(true);
        action.setError(t('sales.errors.CASH_CLOSED'));
        return;
      }
      const payments = paymentLinesToPayload(lines);
      const converted = await moneyApi.convertSale(sale.id, {
        ...(payments.length ? { payments } : {}),
        ...(lab && hasRx
          ? {
              labOrder: {
                ...(draft.labName.trim() ? { labName: draft.labName.trim() } : {}),
                ...(draft.promisedOn ? { promisedOn: draft.promisedOn } : {}),
              },
            }
          : {}),
      });
      onSale(converted);
      toasts.success(t('sales.detail.convert.toast', { folio: converted.folio }));
      onClose();
    });

  return (
    <Modal open={open} title={t('sales.detail.convert.title')} onClose={onClose}>
      <View style={styles.body}>
        <AppText style={styles.muted}>{t('sales.detail.convert.text')}</AppText>
        {handwritten ? <SaleRxFile sale={sale} hint="convertNeeds" onSale={onSale} /> : null}
        <View>
          <AppText weight="semibold">{t('sales.pos.pay.title')}</AppText>
          <AppText variant="small" style={styles.muted}>
            {t('sales.pos.pay.lead')}
          </AppText>
        </View>
        <SalePaymentLines lines={lines} onChange={setLines} due={sale.total} />
        {hasRx && canManageLab ? (
          <>
            <Checkbox label={t('sales.detail.convert.lab')} checked={lab} onChange={setLab} />
            {lab ? (
              <View style={styles.body}>
                <TextField
                  label={t('sales.pos.lab.labName')}
                  maxLength={80}
                  value={draft.labName}
                  onChangeText={(labName) => setDraft({ ...draft, labName })}
                />
                <MoneyDayField
                  label={t('sales.pos.lab.promisedOn')}
                  value={draft.promisedOn}
                  onChange={(promisedOn) => setDraft({ ...draft, promisedOn })}
                />
              </View>
            ) : null}
          </>
        ) : canManageLab ? (
          <AppText variant="small" style={styles.muted}>
            {t('sales.detail.convert.labNeedsRx')}
          </AppText>
        ) : null}
        <ErrorNote message={action.error} />
        {action.cashClosed ? <CashClosedLink onClose={onClose} /> : null}
        <Footer>
          <Button variant="ghost" label={t('common.cancel')} onPress={onClose} />
          <Button
            label={t('sales.detail.convert.confirm')}
            disabled={action.saving}
            onPress={() => convert()}
          />
        </Footer>
      </View>
    </Modal>
  );
}

export function LabModal({ sale, open, onClose, onSale }: BaseProps) {
  const toasts = useToasts();
  const navigation = useNavigation<NativeStackNavigationProp<RootStackParamList>>();
  const action = useAction(onClose);
  const [draft, setDraft] = useState({
    labName: '',
    promisedOn: '',
    frameDescription: '',
    notes: '',
  });

  useEffect(() => {
    if (!open) return;
    action.reset();
    const frame = sale.items.find((item) => item.kind === 'frame' || item.kind === 'sunglasses');
    setDraft({
      labName: '',
      promisedOn: '',
      frameDescription: frame?.description ?? '',
      notes: '',
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  return (
    <Modal open={open} title={t('sales.detail.lab.title')} onClose={onClose}>
      <View style={styles.body}>
        <AppText style={styles.muted}>{t('sales.detail.lab.text')}</AppText>
        {prescriptionHasData(sale.prescription) && !sale.examId ? (
          <SaleRxFile sale={sale} hint="labNeeds" onSale={onSale} />
        ) : null}
        <TextField
          label={t('sales.pos.lab.labName')}
          maxLength={80}
          value={draft.labName}
          onChangeText={(labName) => setDraft({ ...draft, labName })}
        />
        <MoneyDayField
          label={t('sales.pos.lab.promisedOn')}
          value={draft.promisedOn}
          onChange={(promisedOn) => setDraft({ ...draft, promisedOn })}
        />
        <TextField
          label={t('sales.pos.lab.frame')}
          maxLength={200}
          value={draft.frameDescription}
          onChangeText={(frameDescription) => setDraft({ ...draft, frameDescription })}
        />
        <TextField
          label={t('sales.pos.lab.notes')}
          multiline
          maxLength={500}
          value={draft.notes}
          onChangeText={(notes) => setDraft({ ...draft, notes })}
        />
        <ErrorNote message={action.error} />
        <Footer>
          <Button variant="ghost" label={t('common.cancel')} onPress={onClose} />
          <Button
            variant="dark"
            label={t('sales.detail.lab.create')}
            disabled={action.saving}
            onPress={() =>
              action.run(async () => {
                if (saleFileMissing(sale)) {
                  action.setError(t('sales.detail.rxFile.missing'));
                  return;
                }
                const order = await moneyApi.createLabOrder({
                  saleId: sale.id,
                  ...(draft.labName.trim() ? { labName: draft.labName.trim() } : {}),
                  ...(draft.promisedOn ? { promisedOn: draft.promisedOn } : {}),
                  ...(draft.frameDescription.trim()
                    ? { frameDescription: draft.frameDescription.trim() }
                    : {}),
                  ...(draft.notes.trim() ? { notes: draft.notes.trim() } : {}),
                });
                toasts.success(t('sales.detail.lab.toast', { folio: order.folio }));
                onClose();
                navigation.navigate('LabOrder', { id: order.id });
              })
            }
          />
        </Footer>
      </View>
    </Modal>
  );
}

export function NotesModal({ sale, open, onClose, onSale }: BaseProps) {
  const toasts = useToasts();
  const action = useAction(onClose);
  const [text, setText] = useState('');
  useEffect(() => {
    if (!open) return;
    action.reset();
    setText(sale.notes ?? '');
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  return (
    <Modal open={open} title={t('sales.detail.notesModal.title')} onClose={onClose}>
      <View style={styles.body}>
        <TextField
          accessibilityLabel={t('sales.detail.notes')}
          multiline
          maxLength={500}
          value={text}
          onChangeText={setText}
        />
        <ErrorNote message={action.error} />
        <Footer>
          <Button variant="ghost" label={t('common.cancel')} onPress={onClose} />
          <Button
            variant="dark"
            label={t('sales.detail.notesModal.save')}
            disabled={action.saving}
            onPress={() =>
              action.run(async () => {
                onSale(await moneyApi.updateSaleNotes(sale.id, text.trim()));
                toasts.success(t('sales.detail.notesModal.toast'));
                onClose();
              })
            }
          />
        </Footer>
      </View>
    </Modal>
  );
}

const styles = themed(() =>
  StyleSheet.create({
    body: { gap: 14 },
    muted: { color: colors.muted },
    warning: { borderRadius: 12, backgroundColor: colors.warningSoft, padding: 12 },
    warningText: { color: colors.warningText },
    footer: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'flex-end', gap: 8 },
  })
);
