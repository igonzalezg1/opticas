import { t } from '../../../core/i18n/i18n';
import { Prescription } from '../../../core/models/money';
import {
  formatAxis,
  formatDiopter,
  formatMillimeters,
  prescriptionHasData,
} from '../../../core/utils/sales';

/** Receta en líneas de texto para compartirla (ticket, orden de laboratorio). */
export function rxLines(rx: Prescription | null | undefined): string[] {
  if (!rx || !prescriptionHasData(rx)) return [t('sales.rx.empty')];
  const lines = (['od', 'os'] as const).map((key) => {
    const eye = rx[key];
    return [
      `${t(`sales.rx.${key}`)}:`,
      `${t('sales.rx.sphere')} ${formatDiopter(eye.sphere)}`,
      `${t('sales.rx.cylinder')} ${formatDiopter(eye.cylinder)}`,
      `${t('sales.rx.axis')} ${formatAxis(eye.axis)}`,
      `${t('sales.rx.add')} ${formatDiopter(eye.add)}`,
    ].join('  ');
  });
  for (const key of ['pdFar', 'pdNear', 'pdRight', 'pdLeft', 'fittingHeight'] as const) {
    const value = rx[key];
    if (value !== null && value !== undefined) {
      lines.push(`${t(`sales.rx.${key}`)}: ${formatMillimeters(value)}`);
    }
  }
  return lines;
}
