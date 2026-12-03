import { DefaultUrlSerializer, Route } from '@angular/router';
import { describe, expect, it } from 'vitest';
import { routes } from '../../app.routes';
import { unsealId } from '../utils/url-seal';
import { SealedUrlSerializer } from './sealed-url-serializer';

const staticWords = (list: Route[]): string[] =>
  list.flatMap((route) => [
    ...(route.path ?? '').split('/').filter((word) => word && !word.startsWith(':')),
    ...staticWords(route.children ?? []),
  ]);

describe('SealedUrlSerializer', () => {
  const serializer = new SealedUrlSerializer();

  it('muestra la dirección sellada y la lee de vuelta con los valores reales', () => {
    const tree = serializer.parse(serializer.serialize(serializer.parse('/lentes?q=sol')));
    expect(tree.queryParams).toEqual({ q: 'sol' });

    const shown = serializer.serialize(new DefaultUrlSerializer().parse('/lentes/30?apartar=1'));
    expect(shown).not.toContain('30');
    expect(shown).not.toContain('apartar');
    const back = serializer.parse(shown);
    expect(back.root.children['primary'].segments.map((segment) => segment.path)).toEqual([
      'lentes',
      '30',
    ]);
    expect(back.queryParams).toEqual({ apartar: '1' });
  });

  it('un id a la vista cae en no encontrado', () => {
    const tree = serializer.parse('/lentes/31');
    expect(tree.root.children['primary'].segments.map((segment) => segment.path)).toEqual([
      'no-encontrado',
    ]);
  });

  it('ninguna palabra de las rutas se confunde con un id sellado', () => {
    const words = staticWords(routes);
    expect(words.length).toBeGreaterThan(20);
    for (const word of words) expect(unsealId(word), word).toBeNull();
  });
});
