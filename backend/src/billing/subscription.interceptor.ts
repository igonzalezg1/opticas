import {
  CallHandler,
  ExecutionContext,
  HttpException,
  HttpStatus,
  Injectable,
  NestInterceptor,
} from '@nestjs/common';
import type { Request } from 'express';
import { from, Observable, switchMap } from 'rxjs';
import type { AuthUser } from '../common/auth';
import { UserRole } from '../users/user.entity';
import { BillingService } from './billing.service';

const READS = new Set(['GET', 'HEAD', 'OPTIONS']);
/** Lo que se puede hacer sin plan vigente: pagar, entrar, la propia cuenta y llevarse sus datos. */
const ALWAYS = [
  '/api/billing',
  '/api/export',
  '/api/auth',
  '/api/webhooks',
  '/api/users/me',
  '/api/health',
];

/**
 * Sin prueba ni plan vigente la óptica queda en solo lectura: puede ver sus expedientes, pero no
 * registrar nada nuevo hasta elegir un plan. Corre después de los guards, cuando ya hay usuario.
 */
@Injectable()
export class SubscriptionInterceptor implements NestInterceptor {
  constructor(private readonly billing: BillingService) {}

  intercept(context: ExecutionContext, next: CallHandler): Observable<unknown> {
    const request = context
      .switchToHttp()
      .getRequest<Request & { user?: AuthUser }>();
    const user = request.user;
    if (
      !user?.opticaId ||
      user.role === UserRole.Admin ||
      READS.has(request.method) ||
      ALWAYS.some((path) => request.path.startsWith(path))
    ) {
      return next.handle();
    }
    return from(this.billing.access(user.opticaId)).pipe(
      switchMap((access) => {
        if (access === 'read_only') {
          throw new HttpException(
            {
              message:
                'Tu periodo de prueba o tu plan terminó. Elige un plan para seguir registrando.',
              code: 'SUBSCRIPTION_REQUIRED',
            },
            HttpStatus.PAYMENT_REQUIRED,
          );
        }
        return next.handle();
      }),
    );
  }
}
