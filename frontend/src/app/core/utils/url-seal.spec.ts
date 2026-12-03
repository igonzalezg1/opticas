import { describe, expect, it } from 'vitest';
import { sealId, sealText, sealUrl, unsealId, unsealText, unsealUrl } from './url-seal';

describe('direcciones selladas', () => {
  it('un id va y regresa, y no se parece al de junto', () => {
    for (const id of [0, 1, 30, 31, 999_999, 4_294_967_295]) {
      const token = sealId(id) as string;
      expect(token).toMatch(/^[0-9A-Za-z]{9}$/);
      expect(unsealId(token)).toBe(id);
    }
    expect(sealId(30)).not.toBe(sealId(31));
    expect(sealId(-1)).toBeNull();
    expect(sealId(1.5)).toBeNull();
    expect(sealId(4_294_967_296)).toBeNull();
  });

  it('un texto cualquiera no pasa por id', () => {
    for (const word of ['inventory', 'movements', 'customers', '000000030', 'abc', '']) {
      expect(unsealId(word)).toBeNull();
    }
    const token = sealId(30) as string;
    const altered = (token[0] === 'a' ? 'b' : 'a') + token.slice(1);
    expect(unsealId(altered)).toBeNull();
  });

  it('el texto sellado es estable, va y regresa, y se rechaza si lo alteran', () => {
    const query = 'email=ana%40correo.mx&returnUrl=%2Flentes%2F9&q=arma%C3%B3n%20caf%C3%A9';
    const sealed = sealText(query);
    expect(sealed).toMatch(/^[A-Za-z0-9_-]+$/);
    expect(sealed).not.toContain('ana');
    expect(sealText(query)).toBe(sealed);
    expect(unsealText(sealed)).toBe(query);
    expect(unsealText('q=café')).toBeNull();
    const last = sealed[sealed.length - 1] === 'A' ? 'B' : 'A';
    expect(unsealText(sealed.slice(0, -1) + last)).toBeNull();
    expect(unsealText(sealText('q=café'))).toBe('q=café');
  });

  it('la dirección completa esconde ids y query params y conserva lo demás', () => {
    const sealed = sealUrl('/panel/patients/12/exams/new?patientId=12&date=2026-12-03#top');
    expect(sealed).toMatch(/^\/panel\/patients\/[0-9A-Za-z]{9}\/exams\/new\?_=[\w-]+#top$/);
    expect(sealed).not.toContain('12');
    expect(unsealUrl(sealed)).toBe('/panel/patients/12/exams/new?patientId=12&date=2026-12-03#top');
    expect(sealUrl('/opticas/optica-centro')).toBe('/opticas/optica-centro');
    expect(sealUrl('/')).toBe('/');
  });

  it('un id escrito a mano no entra; los query params de fuera sí', () => {
    expect(unsealUrl('/lentes/31')).toBe('/no-encontrado');
    expect(unsealUrl('/panel/sales/7?x=1')).toBe('/no-encontrado');
    expect(unsealUrl('/probador?f=abc&w=140')).toBe('/probador?f=abc&w=140');
    const sealed = sealUrl('/lentes?q=sol');
    expect(unsealUrl(`${sealed}&utm_source=wa`)).toBe('/lentes?q=sol&utm_source=wa');
    expect(unsealUrl('/lentes?_=basura')).toBe('/lentes');
  });
});
