import { BillingInterval, PlanKey } from '../models/models';

const KEY = 'pendingPlan';

export interface PendingPlan {
  plan: PlanKey;
  interval: BillingInterval;
}

/** El plan elegido en la landing sobrevive al registro y a la verificación del correo. */
export function rememberPlan(choice: PendingPlan): void {
  try {
    sessionStorage.setItem(KEY, JSON.stringify(choice));
  } catch {
    return;
  }
}

export function hasPendingPlan(): boolean {
  try {
    return sessionStorage.getItem(KEY) !== null;
  } catch {
    return false;
  }
}

export function takePendingPlan(): PendingPlan | null {
  try {
    const raw = sessionStorage.getItem(KEY);
    sessionStorage.removeItem(KEY);
    return raw ? (JSON.parse(raw) as PendingPlan) : null;
  } catch {
    return null;
  }
}
