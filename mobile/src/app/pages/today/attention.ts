import { t, tCount } from '../../core/i18n/i18n';
import { Dashboard } from '../../core/models/clinic';

export type AttentionTone = 'danger' | 'warning' | 'neutral';

export interface Attention {
  key: string;
  tone: AttentionTone;
  count: number | null;
  title: string;
  hint: string;
  /** `label` de la sección en `SECTIONS`. */
  section: string;
}

/** Lo que pide acción, de lo más urgente a lo menos, solo de las secciones que el puesto ve. */
export function attentionItems(
  data: Dashboard,
  allowed: (section: string) => boolean
): Attention[] {
  const items: Attention[] = [];
  const add = (item: Attention) => {
    if (allowed(item.section)) items.push(item);
  };
  if (data.lab.overdue) {
    add({
      key: 'lab-overdue',
      tone: 'danger',
      count: data.lab.overdue,
      title: tCount('today.attention.labOverdue', data.lab.overdue),
      hint: t('today.attention.labOverdueHint'),
      section: 'lab',
    });
  }
  if (data.followUps.overdue) {
    add({
      key: 'follow-overdue',
      tone: 'danger',
      count: data.followUps.overdue,
      title: tCount('today.attention.followUpsOverdue', data.followUps.overdue),
      hint: t('today.attention.followUpsOverdueHint'),
      section: 'followUps',
    });
  }
  if (data.reservationsToConfirm) {
    add({
      key: 'reservations',
      tone: 'warning',
      count: data.reservationsToConfirm,
      title: tCount('today.attention.reservations', data.reservationsToConfirm),
      hint: t('today.attention.reservationsHint'),
      section: 'reservations',
    });
  }
  if (data.lab.ready) {
    add({
      key: 'lab-ready',
      tone: 'warning',
      count: data.lab.ready,
      title: tCount('today.attention.labReady', data.lab.ready),
      hint: t('today.attention.labReadyHint'),
      section: 'lab',
    });
  }
  if (data.followUps.today) {
    add({
      key: 'follow-today',
      tone: 'neutral',
      count: data.followUps.today,
      title: tCount('today.attention.followUpsToday', data.followUps.today),
      hint: t('today.attention.followUpsTodayHint'),
      section: 'followUps',
    });
  }
  if (data.restock.count) {
    add({
      key: 'restock',
      tone: 'neutral',
      count: data.restock.count,
      title: tCount('today.attention.restock', data.restock.count),
      hint: data.restock.items
        .slice(0, 3)
        .map((item) =>
          t('today.attention.restockItem', {
            name: item.name,
            available: item.available,
            min: item.minQuantity,
          })
        )
        .join(', '),
      section: 'inventory',
    });
  }
  if (!data.cash.open) {
    add({
      key: 'cash',
      tone: 'warning',
      count: null,
      title: t('today.attention.cashClosed'),
      hint: t('today.attention.cashClosedHint'),
      section: 'cash',
    });
  }
  return items;
}

/** La cita que sigue: la primera que aún no termina y sigue abierta. */
export function nextAppointmentId(data: Dashboard, now: number): number | null {
  const next = data.appointments.items.find(
    (item) =>
      new Date(item.endsAt).getTime() > now &&
      (item.status === 'scheduled' || item.status === 'confirmed' || item.status === 'arrived')
  );
  return next?.id ?? null;
}
