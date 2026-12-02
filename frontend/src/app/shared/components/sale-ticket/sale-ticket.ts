import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { t } from '../../../core/i18n/i18n';
import { Ticket } from '../../../core/models/money';
import { addressLine, formatPhone, pesos } from '../../../core/utils/mexico';
import { ZelunkoSeal } from '../zelunko-seal/zelunko-seal';

/** Ticket angosto (80 mm) de una venta, pensado para impresora térmica o para la hoja. */
@Component({
  selector: 'app-sale-ticket',
  imports: [ZelunkoSeal],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'block w-[80mm] max-w-full bg-white p-3 text-[12px] leading-snug text-black' },
  templateUrl: './sale-ticket.html',
})
export class SaleTicket {
  protected readonly t = t;
  protected readonly pesos = pesos;
  protected readonly formatPhone = formatPhone;

  readonly ticket = input.required<Ticket>();
  readonly signedRx = input(false);

  protected readonly address = computed(() => addressLine(this.ticket().branch));
}
