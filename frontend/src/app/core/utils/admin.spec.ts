import { describe, expect, it } from 'vitest';
import { adminDate, newOpticaErrors, percent, subscriptionTone } from './admin';

describe('admin', () => {
  it('marca los campos inválidos del alta de una óptica', () => {
    expect(newOpticaErrors({ name: 'A', adminName: '', adminEmail: 'x' })).toEqual([
      'name',
      'adminName',
      'adminEmail',
    ]);
    expect(
      newOpticaErrors({ name: 'Óptica Sol', adminName: 'Ana Ruiz', adminEmail: 'ana@sol.mx' }),
    ).toEqual([]);
  });

  it('calcula porcentajes sin salirse de 0 a 100', () => {
    expect(percent(1, 4)).toBe(25);
    expect(percent(5, 0)).toBe(0);
    expect(percent(9, 3)).toBe(100);
  });

  it('da un tono a cada estado de suscripción', () => {
    expect(subscriptionTone('past_due')).toBe('badge-warning');
  });

  it('da la fecha de alta con año', () => {
    expect(adminDate('2026-12-03T18:00:00Z')).toContain('2026');
  });
});
