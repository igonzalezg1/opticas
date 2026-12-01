import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { routes } from './app.routes';
import { product } from './core/product/product';

describe('App', () => {
  it('muestra la landing de Nítido en /', async () => {
    TestBed.configureTestingModule({ providers: [provideRouter(routes)] });
    const harness = await RouterTestingHarness.create('/');
    const text = harness.routeNativeElement?.textContent ?? '';
    expect(text).toContain(product.tagline);
    expect(text).toContain('Zelunko');
  });
});
