import { UserRole } from '../../../core/models/models';
import { sectionsFor } from '../../../core/utils/sections';

interface LooseNavigation {
  navigate: (name: string, params?: object) => void;
}

/** Abre una pantalla de otra área por su nombre, sin importar sus tipos de parámetros. */
export const openScreen = (navigation: unknown, name: string, params?: object) =>
  (navigation as LooseNavigation).navigate(name, params);

export interface NewSaleParams {
  patientId?: number;
  examId?: number;
  reservationId?: number;
}

export const openNewSale = (navigation: unknown, params: NewSaleParams = {}) =>
  openScreen(navigation, 'NewSale', params);

/** El puesto puede ver esa sección (por su `label` en `SECTIONS`). */
export const canOpenSection = (role: UserRole | undefined, label: string): boolean =>
  sectionsFor(role).some((section) => section.label === label);
