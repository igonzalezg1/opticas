import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { t } from '../../core/i18n/i18n';
import { SaleDetail, StoredFileRef } from '../../core/models/money';
import { moneyApi } from '../../core/services/money-api';
import { useToasts } from '../../core/services/toast';
import { moneyErrorMessage } from '../../core/utils/money-errors';
import { needsPrescriptionFile } from '../../core/utils/sales';
import { AppText } from '../../shared/components/app-text/app-text';
import { ErrorNote } from '../../shared/components/error-note/error-note';
import { RxFile } from '../../shared/components/rx-file/rx-file';
import { colors, themed } from '../../shared/theme';

export function saleFileMissing(sale: SaleDetail): boolean {
  return needsPrescriptionFile({
    prescription: sale.prescription,
    examId: sale.examId,
    fileId: sale.prescriptionFile?.id,
  });
}

interface Props {
  sale: SaleDetail;
  readOnly?: boolean;
  hint: 'missing' | 'convertNeeds' | 'labNeeds';
  onSale: (sale: SaleDetail) => void;
}

/** Receta firmada de una venta ya guardada: la adjunta o la cambia con su propia llamada al API. */
export function SaleRxFile({ sale, readOnly = false, hint, onSale }: Props) {
  const toasts = useToasts();
  const [error, setError] = useState('');

  const attach = async (file: StoredFileRef | null) => {
    if (file?.id === sale.prescriptionFile?.id) return;
    setError('');
    try {
      onSale(await moneyApi.updateSalePrescriptionFile(sale.id, file?.id ?? null));
      if (file) toasts.success(t('sales.detail.rxFile.toast'));
    } catch (reason) {
      setError(moneyErrorMessage(reason));
      try {
        onSale(await moneyApi.sale(sale.id));
      } catch {
        onSale({ ...sale });
      }
    }
  };

  return (
    <View style={styles.root}>
      <AppText weight="semibold">{t('sales.detail.rxFile.title')}</AppText>
      {saleFileMissing(sale) ? (
        <AppText variant="small" style={styles.muted}>
          {t(`sales.detail.rxFile.${hint}`)}
        </AppText>
      ) : null}
      <RxFile
        file={sale.prescriptionFile}
        onChange={attach}
        readOnly={readOnly}
        required={!sale.examId}
      />
      <ErrorNote message={error} />
    </View>
  );
}

const styles = themed(() =>
  StyleSheet.create({
    root: { gap: 8 },
    muted: { color: colors.muted },
  })
);
