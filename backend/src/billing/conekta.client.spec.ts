import { customerName } from './conekta.client';
import { upgradeCharge } from './plans';
import { accessOf } from './billing.service';

const DAY = 86_400_000;

describe('cobro', () => {
  it('limpia el nombre del cliente para Conekta', () => {
    expect(customerName('Óptica 24 horas #2')).toBe('Óptica horas');
    expect(customerName('123')).toBe('Optica Nítido');
  });

  it('al subir de plan cobra la diferencia de los días que faltan', () => {
    expect(upgradeCharge('basico', 'optica', 'month', 15 * DAY, 30 * DAY)).toBe(
      200,
    );
    expect(upgradeCharge('optica', 'basico', 'month', 15 * DAY, 30 * DAY)).toBe(
      0,
    );
    expect(upgradeCharge('basico', 'red', 'year', 0, 365 * DAY)).toBe(0);
  });

  it('decide el acceso según el estado y las fechas', () => {
    const now = new Date('2026-11-12T12:00:00Z');
    const past = new Date(now.getTime() - DAY);
    const future = new Date(now.getTime() + DAY);
    expect(
      accessOf(
        { status: 'trialing', trialEndsAt: future, paidUntil: null },
        now,
      ).access,
    ).toBe('full');
    expect(
      accessOf({ status: 'trialing', trialEndsAt: past, paidUntil: null }, now)
        .access,
    ).toBe('read_only');
    expect(
      accessOf({ status: 'active', trialEndsAt: past, paidUntil: past }, now)
        .access,
    ).toBe('full');
    // Cobro fallido: 3 días de gracia.
    expect(
      accessOf({ status: 'past_due', trialEndsAt: past, paidUntil: past }, now)
        .access,
    ).toBe('full');
    expect(
      accessOf(
        {
          status: 'past_due',
          trialEndsAt: past,
          paidUntil: new Date(now.getTime() - 4 * DAY),
        },
        now,
      ).access,
    ).toBe('read_only');
    expect(
      accessOf(
        { status: 'canceled', trialEndsAt: past, paidUntil: future },
        now,
      ).access,
    ).toBe('full');
  });
});
