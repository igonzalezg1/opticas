import type { AuthUser } from './auth';

/** El dueño ve todas las sucursales; el demás personal, solo la suya. */
export const canSeeBranch = (
  user: Pick<AuthUser, 'branchId'>,
  branchId: number | null,
): boolean => !user.branchId || user.branchId === branchId;

/** Filtro `branchId` para consultas de TypeORM; vacío para quien ve todas las sucursales. */
export const branchFilter = (
  user: Pick<AuthUser, 'branchId'>,
): { branchId?: number } => (user.branchId ? { branchId: user.branchId } : {});
