import { t } from '../i18n/i18n';
import { apiErrorCode, apiErrorMessage } from './format';

const AREAS = ['sales', 'lab', 'cash', 'invoices', 'reports'];

/** Mensaje claro para un código de error del API; si no hay uno propio, el del servidor. */
export function moneyErrorMessage(reason: unknown): string {
  const code = apiErrorCode(reason);
  if (code) {
    for (const area of AREAS) {
      const key = `${area}.errors.${code}`;
      const text = t(key);
      if (text !== key) return text;
    }
  }
  return apiErrorMessage(reason);
}
