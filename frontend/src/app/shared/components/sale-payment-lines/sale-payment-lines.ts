import { ChangeDetectionStrategy, Component, computed, input, model } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { t } from '../../../core/i18n/i18n';
import { PAYMENT_METHODS, PaymentMethod } from '../../../core/models/money';
import { pesos } from '../../../core/utils/mexico';
import {
  PaymentLine,
  cashChange,
  paymentsTotal,
  remainingBalance,
} from '../../../core/utils/sales';
import { Icon } from '../icon/icon';

let nextKey = 1;

export const newPaymentLine = (method: PaymentMethod, amount: number): PaymentLine => ({
  key: `pay-${nextKey++}`,
  method,
  amount,
  reference: '',
  received: null,
});

/** Pagos de una venta: forma, monto, referencia y, en efectivo, lo recibido y el cambio. */
@Component({
  selector: 'app-sale-payment-lines',
  imports: [FormsModule, Icon],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'block' },
  templateUrl: './sale-payment-lines.html',
})
export class SalePaymentLines {
  protected readonly t = t;
  protected readonly pesos = pesos;
  protected readonly methods = PAYMENT_METHODS;

  readonly lines = model.required<PaymentLine[]>();
  readonly due = input.required<number>();
  readonly single = input(false);
  readonly idPrefix = input('pay');

  protected readonly remaining = computed(() => remainingBalance(this.due(), this.lines()));
  protected readonly change = computed(() => cashChange(this.lines()));
  protected readonly exceeds = computed(() =>
    Math.max(0, Math.round((paymentsTotal(this.lines()) - this.due()) * 100) / 100),
  );

  protected add(): void {
    const method: PaymentMethod = this.lines().some((line) => line.method === 'cash')
      ? 'card'
      : 'cash';
    this.lines.update((lines) => [...lines, newPaymentLine(method, this.remaining())]);
  }

  protected remove(key: string): void {
    this.lines.update((lines) => lines.filter((line) => line.key !== key));
  }

  protected patch(key: string, changes: Partial<PaymentLine>): void {
    this.lines.update((lines) =>
      lines.map((line) => (line.key === key ? { ...line, ...changes } : line)),
    );
  }

  protected setMethod(line: PaymentLine, method: PaymentMethod): void {
    this.patch(line.key, { method, received: method === 'cash' ? line.received : null });
  }

  protected setAmount(line: PaymentLine, value: number | null): void {
    this.patch(line.key, { amount: Math.max(0, value ?? 0) });
  }

  protected fillRest(line: PaymentLine): void {
    const others = paymentsTotal(this.lines().filter((other) => other.key !== line.key));
    this.patch(line.key, { amount: Math.max(0, Math.round((this.due() - others) * 100) / 100) });
  }

  protected receivedShort(line: PaymentLine): boolean {
    return line.method === 'cash' && line.received !== null && line.received < line.amount;
  }

  protected lineChange(line: PaymentLine): number {
    return line.method === 'cash' && line.received !== null
      ? Math.max(0, Math.round((line.received - line.amount) * 100) / 100)
      : 0;
  }
}
