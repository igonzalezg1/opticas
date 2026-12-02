import { t } from '../../core/i18n/i18n';
import { LabOrderDetail } from '../../core/models/money';
import { formatLocalDate } from '../../core/utils/money';
import { lensDetailIsEmpty } from '../../core/utils/sales';
import { rxLines } from '../../shared/components/rx-view/rx-text';
import { textBlock } from '../../shared/components/money-print/money-print';

/** La hoja de la orden para el laboratorio como texto para compartir. */
export function labOrderText(order: LabOrderDetail, createdAt: string): string {
  const lens = order.lensDetail;
  const lensLines = lensDetailIsEmpty(lens)
    ? [t('lab.detail.noLens')]
    : [
        lens.design && `${t('lab.detail.design')}: ${lens.design}`,
        lens.material && `${t('lab.detail.material')}: ${lens.material}`,
        !!lens.treatments?.length && `${t('lab.detail.treatments')}: ${lens.treatments.join(', ')}`,
        lens.tint && `${t('lab.detail.tint')}: ${lens.tint}`,
        lens.notes && `${t('lab.detail.notes')}: ${lens.notes}`,
      ];
  return textBlock([
    t('lab.detail.sheet.title'),
    order.folio,
    order.branch.name,
    `${t('lab.detail.createdAt')}: ${createdAt}`,
    `${t('lab.detail.promisedOn')}: ${
      order.promisedOn ? formatLocalDate(order.promisedOn) : t('lab.board.noDate')
    }`,
    '',
    `${t('lab.detail.labName')}: ${order.labName ?? t('lab.board.noLab')}`,
    `${t('common.patient')}: ${order.patient?.name ?? t('lab.detail.noPatient')}`,
    `${t('lab.detail.frame')}: ${order.frameDescription ?? t('lab.detail.noFrame')}`,
    '',
    t('lab.detail.rx'),
    ...rxLines(order.prescription),
    order.prescriptionFile ? t('lab.detail.sheet.signedRx') : null,
    '',
    t('lab.detail.lens'),
    ...lensLines,
    order.notes ? '' : null,
    order.notes ? `${t('lab.detail.notes')}: ${order.notes}` : null,
  ]);
}
