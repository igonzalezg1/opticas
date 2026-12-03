import { findPostalCode } from './postal-codes';

describe('códigos postales', () => {
  it('da estado, municipio, colonias y un punto para el mapa', () => {
    const found = findPostalCode('44100');
    expect(found).toMatchObject({ state: 'JAL', city: 'Guadalajara' });
    expect(found?.neighborhoods.length).toBeGreaterThan(0);
    expect(found?.latitude).toBeGreaterThan(20);
    expect(found?.longitude).toBeLessThan(-103);
  });

  it('traduce los estados con nombre oficial largo', () => {
    expect(findPostalCode('50000')?.state).toBe('MEX');
    expect(findPostalCode('91000')?.state).toBe('VER');
    expect(findPostalCode('58000')?.state).toBe('MIC');
    expect(findPostalCode('25000')?.state).toBe('COA');
  });

  it('no encuentra un código que no existe', () => {
    expect(findPostalCode('00000')).toBeNull();
  });
});
