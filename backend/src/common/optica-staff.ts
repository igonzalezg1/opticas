import { applyDecorators, UseGuards } from '@nestjs/common';
import { ApiBearerAuth } from '@nestjs/swagger';
import { OPTICA_ROLES, UserRole } from '../users/user.entity';
import type { AuthUser } from './auth';
import { JwtAuthGuard, Roles, RolesGuard } from './auth';

/**
 * Rutas del trabajo diario de una óptica. Sin argumentos entra todo su personal; con roles,
 * solo esos (el dueño entra siempre).
 */
export function OpticaStaff(...roles: UserRole[]) {
  return applyDecorators(
    ApiBearerAuth(),
    UseGuards(JwtAuthGuard, RolesGuard),
    Roles(...(roles.length ? [UserRole.Owner, ...roles] : OPTICA_ROLES)),
  );
}

/** El personal de una óptica siempre tiene óptica (lo garantiza `canSignIn`). */
export function opticaOf(user: AuthUser): number {
  return user.opticaId as number;
}
