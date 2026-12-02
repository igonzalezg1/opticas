import { t } from '../i18n/i18n';

/**
 * Cuando el API responde 402 `SUBSCRIPTION_REQUIRED` (terminó la prueba o el plan), la app avisa
 * una vez y lleva a elegir plan. El aviso vive fuera de React; `SubscriptionGate` lo escucha.
 */
let listener: ((message: string) => void) | null = null;
let lastAt = 0;

export function onSubscriptionRequired(fn: ((message: string) => void) | null): void {
  listener = fn;
}

export function notifySubscriptionRequired(body: unknown): void {
  const { code, message } = (body ?? {}) as { code?: unknown; message?: unknown };
  if (code !== 'SUBSCRIPTION_REQUIRED' || Date.now() - lastAt < 5000) return;
  lastAt = Date.now();
  listener?.(typeof message === 'string' ? message : t('core.session.choosePlan'));
}
