import { csvHeader, csvLine } from './csv';

describe('csv', () => {
  it('escapa comas, comillas y saltos de línea', () => {
    expect(csvLine(['Ana', 'a, b', 'dijo "hola"', 'uno\ndos'])).toBe(
      'Ana,"a, b","dijo ""hola""","uno\ndos"\r\n',
    );
  });

  it('escribe vacíos, fechas, números y objetos', () => {
    expect(
      csvLine([
        null,
        undefined,
        new Date('2026-12-04T10:00:00Z'),
        5,
        true,
        { a: 1 },
      ]),
    ).toBe(',,2026-12-04T10:00:00.000Z,5,true,"{""a"":1}"\r\n');
  });

  it('no deja que un texto se ejecute como fórmula y respeta los negativos', () => {
    expect(csvLine(['=SUMA(A1)', '+52 33', '@cmd', '-1.50', '-x'])).toBe(
      "'=SUMA(A1),'+52 33,'@cmd,-1.50,'-x\r\n",
    );
  });

  it('pone la marca de UTF-8 en el encabezado', () => {
    expect(csvHeader(['id', 'nombre'])).toBe('﻿id,nombre\r\n');
  });
});
