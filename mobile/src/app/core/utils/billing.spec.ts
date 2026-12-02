import { BillingStatus } from '../models/models';
import { billingNotice, cardBrand, isFree, money, yearlySaving } from './billing';

const base: BillingStatus = {
  billingEnabled: true,
  plan: 'basico',
  interval: 'month',
  nextPlan: 'basico',
  nextInterval: 'month',
  status: 'trialing',
  access: 'full',
  trialEndsAt: '2026-11-26T00:00:00Z',
  paidUntil: null,
  daysLeft: 10,
  autoRenew: false,
  seats: { used: 1, max: 5 },
  card: null,
  charges: [],
};

describe('billing utils', () => {
  it('formatea pesos', () => {
    expect(money(1199)).toMatch(/\$1,199/);
  });

  it('el anual ahorra dos meses', () => {
    expect(
      yearlySaving({
        key: 'basico',
        name: 'Básico',
        tagline: '',
        prices: { month: 299, year: 2990 },
        maxSeats: 5,
        features: [],
      })
    ).toBe(598);
  });

  it('avisa según el estado', () => {
    expect(billingNotice(base)?.tone).toBe('info');
    expect(billingNotice({ ...base, daysLeft: 1 })?.title).toBe('Tu prueba termina mañana');
    expect(billingNotice({ ...base, autoRenew: true })).toBeNull();
    expect(billingNotice({ ...base, status: 'active', autoRenew: true })).toBeNull();
    expect(billingNotice({ ...base, status: 'expired', daysLeft: 0 })?.tone).toBe('danger');
  });

  it('con el cobro apagado no avisa nada y la óptica sin tarjeta es gratis', () => {
    const off = { ...base, billingEnabled: false, daysLeft: null };
    expect(billingNotice(off)).toBeNull();
    expect(isFree(off)).toBe(true);
    expect(isFree({ ...off, card: { brand: 'visa', last4: '4242' } })).toBe(false);
    expect(isFree(base)).toBe(false);
  });

  it('nombra la marca de la tarjeta', () => {
    expect(cardBrand('VISA')).toBe('Visa');
    expect(cardBrand('carnet')).toBe('carnet');
  });
});
