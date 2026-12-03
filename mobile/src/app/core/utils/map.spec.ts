import { addressFromPostalCode, cleanPostalCode } from './postal';
import { fromWorld, pointOf, tileUrl, toWorld } from './map';

describe('mapa', () => {
  it('proyecta un punto y lo recupera', () => {
    const point = { latitude: 20.6752, longitude: -103.3473 };
    const back = fromWorld(toWorld(point, 15), 15);
    expect(back.latitude).toBeCloseTo(point.latitude, 6);
    expect(back.longitude).toBeCloseTo(point.longitude, 6);
  });

  it('arma la dirección de un mosaico', () => {
    expect(tileUrl('https://t/{z}/{x}/{y}.png', 5, 7, 13)).toBe('https://t/5/7/13.png');
  });

  it('solo hay punto con las dos coordenadas', () => {
    expect(pointOf({ latitude: 20, longitude: null })).toBeNull();
    expect(pointOf({ latitude: 20, longitude: -103 })).toEqual({ latitude: 20, longitude: -103 });
  });
});

describe('código postal', () => {
  const info = {
    postalCode: '44100',
    state: 'JAL',
    city: 'Guadalajara',
    neighborhoods: ['Americana', 'Centro'],
    latitude: 20.67,
    longitude: -103.35,
  };

  it('deja solo cinco dígitos', () => {
    expect(cleanPostalCode('44-100 9')).toBe('44100');
  });

  it('llena estado y municipio y conserva la colonia si es de ese código', () => {
    expect(addressFromPostalCode({ state: '', city: '', neighborhood: 'Centro' }, info)).toEqual({
      state: 'JAL',
      city: 'Guadalajara',
      neighborhood: 'Centro',
    });
    expect(
      addressFromPostalCode({ state: 'NLE', city: 'Monterrey', neighborhood: 'Obispado' }, info)
        .neighborhood
    ).toBe('');
  });

  it('elige la colonia cuando solo hay una', () => {
    expect(
      addressFromPostalCode(
        { state: '', city: '', neighborhood: '' },
        { ...info, neighborhoods: ['Centro'] }
      ).neighborhood
    ).toBe('Centro');
  });
});
