import { useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { useT } from '../../../core/i18n/use-t';
import { StockResult, StockView } from '../../../core/models/catalog';
import { Branch } from '../../../core/models/models';
import { catalogApi } from '../../../core/services/catalog-api';
import { isWholeNumber } from '../../../core/utils/catalog';
import { apiErrorMessage } from '../../../core/utils/format';
import { colors, themed } from '../../theme';
import { AppText } from '../app-text/app-text';
import { Button } from '../button/button';
import { ErrorNote } from '../error-note/error-note';
import { Modal } from '../modal/modal';
import { Select } from '../select/select';
import { TextField } from '../text-field/text-field';

export type StockMode = 'in' | 'out' | 'count' | 'transfer';

export interface StockChange {
  mode: StockMode;
  results: StockResult[];
}

interface Props {
  mode: StockMode | null;
  productId: number;
  productName: string;
  branches: Branch[];
  branchId: number | null;
  lockedBranch?: boolean;
  stocks: StockView[];
  onSaved: (change: StockChange) => void;
  onClose: () => void;
}

/** Entrada, salida, conteo o traspaso de un producto en una sucursal. */
export function ProductStockDialog({
  mode,
  productId,
  productName,
  branches,
  branchId: initialBranchId,
  lockedBranch = false,
  stocks,
  onSaved,
  onClose,
}: Props) {
  const t = useT();
  const [branchId, setBranchId] = useState(0);
  const [fromBranchId, setFromBranchId] = useState(0);
  const [toBranchId, setToBranchId] = useState(0);
  const [quantity, setQuantity] = useState('');
  const [minimum, setMinimum] = useState('');
  const [note, setNote] = useState('');
  const [submitted, setSubmitted] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (mode === null) return;
    const initial = initialBranchId ?? branches[0]?.id ?? 0;
    const stock = stocks.find((item) => item.branchId === initial);
    setBranchId(initial);
    setFromBranchId(initial);
    setToBranchId(branches.find((branch) => branch.id !== initial)?.id ?? initial);
    setQuantity(mode === 'count' && stock ? String(stock.quantity) : '');
    setMinimum(stock ? String(stock.minQuantity) : '');
    setNote('');
    setSubmitted(false);
    setError('');
    // Solo al abrir: los cambios de existencia mientras está abierto no deben borrar lo escrito.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mode]);

  const current = stocks.find((stock) => stock.branchId === branchId) ?? null;
  const quantityOk =
    isWholeNumber(quantity) && (mode === 'count' ? true : Number(quantity.trim()) >= 1);
  const noteOk = mode !== 'out' || note.trim().length >= 3;
  const branchOptions = branches.map((branch) => ({ value: branch.id, label: branch.name }));

  const save = async () => {
    setSubmitted(true);
    if (!mode || saving || !quantityOk || !noteOk) return;
    if (mode === 'transfer' && fromBranchId === toBranchId) {
      setError(t('inventory.dialog.sameBranch'));
      return;
    }
    setSaving(true);
    setError('');
    const amount = Number(quantity);
    const trimmed = note.trim();
    try {
      let results: StockResult[];
      if (mode === 'in') {
        results = [
          await catalogApi.enterStock({
            productId,
            branchId,
            quantity: amount,
            note: trimmed || undefined,
          }),
        ];
      } else if (mode === 'out') {
        results = [
          await catalogApi.exitStock({ productId, branchId, quantity: amount, note: trimmed }),
        ];
      } else if (mode === 'count') {
        results = [
          await catalogApi.countStock({
            productId,
            branchId,
            quantity: amount,
            minQuantity: isWholeNumber(minimum) ? Number(minimum) : undefined,
            note: trimmed || undefined,
          }),
        ];
      } else {
        const transfer = await catalogApi.transferStock({
          productId,
          fromBranchId,
          toBranchId,
          quantity: amount,
          note: trimmed || undefined,
        });
        results = [transfer.from, transfer.to];
      }
      onSaved({ mode, results });
    } catch (reason) {
      setError(apiErrorMessage(reason));
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal
      open={mode !== null}
      title={mode ? t(`inventory.dialog.titles.${mode}`) : ''}
      onClose={onClose}
    >
      <View style={styles.form}>
        <AppText variant="small" style={styles.muted}>
          {productName}
        </AppText>
        {mode === 'transfer' ? (
          <>
            <Select
              label={t('inventory.dialog.from')}
              value={fromBranchId}
              options={branchOptions}
              onChange={setFromBranchId}
            />
            <Select
              label={t('inventory.dialog.to')}
              value={toBranchId}
              options={branchOptions}
              onChange={setToBranchId}
            />
          </>
        ) : branches.length > 1 && !lockedBranch ? (
          <Select
            label={t('inventory.dialog.branch')}
            value={branchId}
            options={branchOptions}
            onChange={setBranchId}
          />
        ) : null}

        {current && mode !== 'transfer' ? (
          <AppText variant="small" style={styles.muted}>
            {t('inventory.dialog.currentStock', {
              quantity: current.quantity,
              available: current.available,
            })}
          </AppText>
        ) : null}

        <TextField
          label={t(
            mode === 'count' ? 'inventory.dialog.quantityCount' : 'inventory.dialog.quantity'
          )}
          keyboardType="number-pad"
          maxLength={6}
          value={quantity}
          onChangeText={setQuantity}
          error={submitted && !quantityOk ? t('inventory.dialog.quantityError') : undefined}
        />
        {mode === 'count' && !(submitted && !quantityOk) ? (
          <AppText variant="small" style={styles.hint}>
            {t('inventory.dialog.countHint')}
          </AppText>
        ) : null}

        {mode === 'count' ? (
          <View>
            <TextField
              label={t('inventory.dialog.minimum')}
              keyboardType="number-pad"
              maxLength={6}
              value={minimum}
              onChangeText={setMinimum}
            />
            <AppText variant="small" style={styles.hintBelow}>
              {t('inventory.dialog.minimumHint')}
            </AppText>
          </View>
        ) : null}

        <TextField
          label={t(mode === 'out' ? 'inventory.dialog.noteRequired' : 'inventory.dialog.note')}
          hint={mode === 'out' ? undefined : `(${t('common.optional')})`}
          maxLength={200}
          placeholder={mode === 'out' ? t('inventory.dialog.notePlaceholder') : undefined}
          value={note}
          onChangeText={setNote}
          error={submitted && !noteOk ? t('inventory.dialog.noteError') : undefined}
        />

        <ErrorNote message={error} />
        <View style={styles.footer}>
          <Button variant="ghost" label={t('common.cancel')} onPress={onClose} />
          <Button
            variant="dark"
            label={t('inventory.dialog.save')}
            disabled={saving}
            onPress={save}
          />
        </View>
      </View>
    </Modal>
  );
}

const styles = themed(() =>
  StyleSheet.create({
    form: { gap: 16 },
    muted: { color: colors.muted },
    hint: { marginTop: -8, color: colors.muted },
    hintBelow: { marginTop: 6, color: colors.muted },
    footer: { flexDirection: 'row', justifyContent: 'flex-end', gap: 8 },
  })
);
