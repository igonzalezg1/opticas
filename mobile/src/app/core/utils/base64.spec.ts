import { base64ByteLength, bytesToBase64 } from './base64';

describe('base64', () => {
  it('codifica bytes con y sin relleno', () => {
    const encode = (text: string) => bytesToBase64(Uint8Array.from(text, (c) => c.charCodeAt(0)));
    expect(encode('Man')).toBe('TWFu');
    expect(encode('Ma')).toBe('TWE=');
    expect(encode('M')).toBe('TQ==');
    expect(encode('')).toBe('');
  });

  it('calcula el tamaño de los bytes desde el base64', () => {
    expect(base64ByteLength('TWFu')).toBe(3);
    expect(base64ByteLength('TWE=')).toBe(2);
    expect(base64ByteLength('TQ==')).toBe(1);
  });
});
