import { sectionsFor } from './sections';

describe('sectionsFor', () => {
  it('muestra a todos las secciones sin restricción de puesto', () => {
    const labels = sectionsFor('lab').map((section) => section.label);
    expect(labels).toEqual(expect.arrayContaining(['today', 'patients', 'account']));
    expect(labels).not.toContain('staff');
  });

  it('muestra al dueño la configuración de la óptica', () => {
    const labels = sectionsFor('owner').map((section) => section.label);
    expect(labels).toEqual(
      expect.arrayContaining(['opticaProfile', 'branches', 'staff', 'billing'])
    );
  });

  it('sin puesto solo deja las secciones abiertas', () => {
    expect(sectionsFor(undefined).every((section) => !section.roles)).toBe(true);
  });
});
