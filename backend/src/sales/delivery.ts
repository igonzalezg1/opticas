import type { EntityManager } from 'typeorm';
import { addDays, addMonths, localDate } from '../common/dates';
import type { ProspectsService } from '../crm/prospects.service';
import type { Sale, SaleItem } from './sale.entity';

const WARRANTY_REMINDER_DAYS = 30;

/** Seguimiento de garantía 30 días antes de que venza la de cada partida que la tenga. */
export async function scheduleWarrantyFollowUps(
  manager: EntityManager,
  prospects: ProspectsService,
  sale: Pick<Sale, 'id' | 'opticaId' | 'branchId' | 'patientId'>,
  items: Pick<SaleItem, 'id' | 'description' | 'warrantyMonths'>[],
  deliveredAt: Date,
  timezone: string,
): Promise<void> {
  if (!sale.patientId) return;
  const today = localDate(deliveredAt, timezone);
  for (const item of items) {
    if (!item.warrantyMonths) continue;
    const expiresOn = addMonths(today, item.warrantyMonths);
    const remindOn = addDays(expiresOn, -WARRANTY_REMINDER_DAYS);
    await prospects.scheduleFollowUp(manager, {
      opticaId: sale.opticaId,
      branchId: sale.branchId,
      patientId: sale.patientId,
      type: 'warranty',
      dueOn: remindOn > today ? remindOn : today,
      note: `La garantía de ${item.description} vence el ${expiresOn}`,
      refType: 'sale_item',
      refId: item.id,
    });
  }
}
