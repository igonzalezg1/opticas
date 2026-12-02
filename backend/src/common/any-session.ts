import { applyDecorators, UseGuards } from '@nestjs/common';
import { ApiBearerAuth } from '@nestjs/swagger';
import { JwtAuthGuard } from './auth';

/** Rutas para cualquier usuario con sesión: cliente, personal o administrador. */
export function AnySession() {
  return applyDecorators(ApiBearerAuth(), UseGuards(JwtAuthGuard));
}
