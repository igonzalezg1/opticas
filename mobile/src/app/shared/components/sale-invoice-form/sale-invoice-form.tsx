import { useNavigation } from '@react-navigation/native';
import { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { t } from '../../../core/i18n/i18n';
import { InvoiceCatalogs, InvoiceDetail, SaleDetail } from '../../../core/models/money';
import { moneyApi } from '../../../core/services/money-api';
import { RootStackParamList } from '../../../core/services/navigation';
import { apiErrorCode } from '../../../core/utils/format';
import { isValidPostalCode, isValidRfc } from '../../../core/utils/money';
import { moneyErrorMessage } from '../../../core/utils/money-errors';
import { colors, themed } from '../../theme';
import { AppText } from '../app-text/app-text';
import { Button } from '../button/button';
import { Checkbox } from '../checkbox/checkbox';
import { ErrorNote } from '../error-note/error-note';
import { Modal } from '../modal/modal';
import { Select } from '../select/select';
import { Skeleton } from '../skeleton/skeleton';
import { TextField } from '../text-field/text-field';

const emptyForm = () => ({
  rfc: '',
  legalName: '',
  taxRegime: '',
  cfdiUse: '',
  postalCode: '',
  paymentForm: '',
  paymentMethod: '' as '' | 'PUE' | 'PPD',
  saveReceiver: false,
});

interface Props {
  open: boolean;
  sale: SaleDetail;
  onClose: () => void;
  onCreated: (invoice: InvoiceDetail) => void;
}

const sat = (items: { key: string; description: string }[] | undefined, auto?: string) => [
  { value: '', label: auto ?? t('invoices.form.choose') },
  ...(items ?? []).map((item) => ({ value: item.key, label: `${item.key} · ${item.description}` })),
];

/** Formulario para facturar una venta: receptor, catálogos del SAT y forma de pago. */
export function SaleInvoiceForm({ open, sale, onClose, onCreated }: Props) {
  const navigation = useNavigation<NativeStackNavigationProp<RootStackParamList>>();
  const [catalogs, setCatalogs] = useState<InvoiceCatalogs | null>(null);
  const [form, setForm] = useState(emptyForm());
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [fiscalRequired, setFiscalRequired] = useState(false);
  const [touched, setTouched] = useState(false);

  const patientId = sale.patient?.id;
  const canSave = !!sale.patient;

  useEffect(() => {
    if (!open) return;
    let active = true;
    setForm(emptyForm());
    setError('');
    setFiscalRequired(false);
    setTouched(false);
    setLoading(true);
    Promise.all([
      catalogs ?? moneyApi.invoiceCatalogs(),
      patientId ? moneyApi.patient(patientId) : Promise.resolve(null),
    ])
      .then(([loadedCatalogs, patient]) => {
        if (!active) return;
        setCatalogs(loadedCatalogs);
        const fiscal = patient?.fiscal;
        if (fiscal) setForm({ ...emptyForm(), ...fiscal });
        else setForm({ ...emptyForm(), cfdiUse: 'S01', saveReceiver: !!patient });
      })
      .catch((reason: unknown) => {
        if (active) setError(moneyErrorMessage(reason));
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
    // El catálogo se pide una vez; abrir el formulario de nuevo reutiliza el que ya hay.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, patientId]);

  const rfcValid = !touched || isValidRfc(form.rfc);
  const postalValid = !touched || isValidPostalCode(form.postalCode);

  const submit = async () => {
    setTouched(true);
    if (
      saving ||
      !isValidRfc(form.rfc) ||
      !isValidPostalCode(form.postalCode) ||
      form.legalName.trim().length < 2 ||
      !form.taxRegime ||
      !form.cfdiUse
    ) {
      return;
    }
    setSaving(true);
    setError('');
    try {
      const invoice = await moneyApi.createInvoice({
        saleId: sale.id,
        receiver: {
          rfc: form.rfc.trim().toUpperCase(),
          legalName: form.legalName.trim(),
          taxRegime: form.taxRegime,
          cfdiUse: form.cfdiUse,
          postalCode: form.postalCode.trim(),
        },
        ...(form.paymentForm ? { paymentForm: form.paymentForm } : {}),
        ...(form.paymentMethod ? { paymentMethod: form.paymentMethod } : {}),
        ...(form.saveReceiver && canSave ? { saveReceiver: true } : {}),
      });
      onCreated(invoice);
    } catch (reason) {
      setFiscalRequired(apiErrorCode(reason) === 'FISCAL_REQUIRED');
      setError(moneyErrorMessage(reason));
    } finally {
      setSaving(false);
    }
  };

  const goToProfile = () => {
    onClose();
    navigation.navigate('OpticaProfile');
  };

  return (
    <Modal open={open} title={t('invoices.form.title', { folio: sale.folio })} onClose={onClose}>
      <AppText style={styles.muted}>{t('invoices.form.lead')}</AppText>
      {loading ? (
        <Skeleton style={styles.skeleton} />
      ) : (
        <View style={styles.form}>
          <View style={styles.note}>
            <AppText style={styles.noteText}>{t('invoices.simulatedShort')}</AppText>
          </View>
          {fiscalRequired ? (
            <View style={styles.danger} accessibilityRole="alert">
              <AppText weight="semibold" style={styles.dangerText}>
                {t('invoices.form.fiscalRequiredTitle')}
              </AppText>
              <AppText style={styles.dangerText}>{t('invoices.errors.FISCAL_REQUIRED')}</AppText>
              <Button
                size="sm"
                variant="secondary"
                label={t('invoices.form.fiscalRequiredAction')}
                onPress={goToProfile}
              />
            </View>
          ) : (
            <ErrorNote message={error} />
          )}
          <TextField
            label={t('invoices.form.rfc')}
            maxLength={13}
            autoCapitalize="characters"
            autoCorrect={false}
            error={!rfcValid && t('invoices.form.rfcInvalid')}
            value={form.rfc}
            onChangeText={(rfc) => setForm({ ...form, rfc: rfc.toUpperCase() })}
          />
          <TextField
            label={t('invoices.form.postalCode')}
            keyboardType="number-pad"
            maxLength={5}
            error={!postalValid && t('invoices.form.postalInvalid')}
            value={form.postalCode}
            onChangeText={(postalCode) => setForm({ ...form, postalCode })}
          />
          <TextField
            label={t('invoices.form.legalName')}
            hint={t('invoices.form.legalNameHint')}
            maxLength={200}
            autoCapitalize="characters"
            value={form.legalName}
            onChangeText={(legalName) => setForm({ ...form, legalName })}
          />
          <Select
            label={t('invoices.form.taxRegime')}
            value={form.taxRegime}
            options={sat(catalogs?.taxRegimes)}
            onChange={(taxRegime) => setForm({ ...form, taxRegime })}
          />
          <Select
            label={t('invoices.form.cfdiUse')}
            value={form.cfdiUse}
            options={sat(catalogs?.cfdiUses)}
            onChange={(cfdiUse) => setForm({ ...form, cfdiUse })}
          />
          <Select
            label={t('invoices.form.paymentForm')}
            value={form.paymentForm}
            options={sat(catalogs?.paymentForms, t('invoices.form.auto'))}
            onChange={(paymentForm) => setForm({ ...form, paymentForm })}
          />
          <Select
            label={t('invoices.form.paymentMethod')}
            value={form.paymentMethod}
            options={sat(catalogs?.paymentMethods, t('invoices.form.auto'))}
            onChange={(paymentMethod) =>
              setForm({ ...form, paymentMethod: paymentMethod as '' | 'PUE' | 'PPD' })
            }
          />
          {canSave ? (
            <Checkbox
              label={t('invoices.form.saveReceiver')}
              checked={form.saveReceiver}
              onChange={(saveReceiver) => setForm({ ...form, saveReceiver })}
            />
          ) : null}
        </View>
      )}
      <View style={styles.footer}>
        <Button variant="ghost" label={t('common.cancel')} onPress={onClose} />
        <Button
          variant="dark"
          label={t('invoices.form.submit')}
          disabled={saving || loading || fiscalRequired}
          onPress={submit}
        />
      </View>
    </Modal>
  );
}

const styles = themed(() =>
  StyleSheet.create({
    muted: { color: colors.muted, marginBottom: 12 },
    skeleton: { height: 192, borderRadius: 16 },
    form: { gap: 16 },
    note: { borderRadius: 12, backgroundColor: colors.warningSoft, padding: 12 },
    noteText: { color: colors.warningText },
    danger: { gap: 8, borderRadius: 12, backgroundColor: colors.dangerSoft, padding: 12 },
    dangerText: { color: colors.dangerText },
    footer: {
      flexDirection: 'row',
      flexWrap: 'wrap',
      justifyContent: 'flex-end',
      gap: 8,
      marginTop: 16,
    },
  })
);
