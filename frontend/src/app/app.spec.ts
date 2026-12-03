import { provideHttpClient } from '@angular/common/http';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { routes } from './app.routes';
import { product } from './core/product/product';
import { INVOICING_ENABLED } from './core/utils/features';
import { sectionsFor } from './core/utils/sections';

describe('App', () => {
  it('muestra la página para ópticas con el sello de Zelunko', async () => {
    TestBed.configureTestingModule({ providers: [provideRouter(routes), provideHttpClient()] });
    const harness = await RouterTestingHarness.create('/para-opticas');
    const text = harness.routeNativeElement?.textContent ?? '';
    expect(text).toContain(product.tagline);
    expect(text).toContain('Zelunko');
  });

  it('cada puesto ve solo sus secciones', () => {
    const paths = (role: Parameters<typeof sectionsFor>[0]) =>
      sectionsFor(role).map((section) => section.path);
    expect(paths('owner')).toContain('/panel/settings/staff');
    expect(paths('optometrist')).not.toContain('/panel/settings/staff');
    expect(paths('optometrist')).not.toContain('/panel/cash');
    expect(paths('cashier')).toContain('/panel/cash');
    expect(paths('cashier').includes('/panel/invoices')).toBe(INVOICING_ENABLED);
    expect(paths('lab')).toContain('/panel/lab');
  });
});
