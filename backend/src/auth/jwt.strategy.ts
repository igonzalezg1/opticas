import { Injectable, UnauthorizedException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { PassportStrategy } from '@nestjs/passport';
import { ExtractJwt, Strategy } from 'passport-jwt';
import { DataSource } from 'typeorm';
import type { AuthUser } from '../common/auth';
import { canSignIn, User } from '../users/user.entity';
import { tokenFromCookie } from './session-cookie';

export interface JwtPayload {
  sub: number;
  /** `sessionVersion` de la cuenta al firmar. */
  ver: number;
}

@Injectable()
export class JwtStrategy extends PassportStrategy(Strategy) {
  constructor(
    config: ConfigService,
    private readonly dataSource: DataSource,
  ) {
    super({
      // La app manda el token en `Authorization`; las webs, en una cookie HttpOnly.
      jwtFromRequest: ExtractJwt.fromExtractors([
        ExtractJwt.fromAuthHeaderAsBearerToken(),
        tokenFromCookie,
      ]),
      secretOrKey: config.getOrThrow<string>('JWT_SECRET'),
      algorithms: ['HS256'],
    });
  }

  /**
   * El rol, la óptica y el estado de la cuenta se leen de la base en cada petición: el
   * token puede durar días y no debe conservar un rol que ya cambió ni abrir una cuenta
   * desactivada o borrada. Tampoco sirve si se cerraron todas las sesiones.
   */
  async validate(payload: JwtPayload): Promise<AuthUser> {
    const user = await this.dataSource
      .getRepository(User)
      .createQueryBuilder('user')
      .leftJoinAndSelect('user.optica', 'optica')
      .where('user.id = :id', { id: payload.sub })
      .getOne();
    if (!user || payload.ver !== user.sessionVersion || !canSignIn(user)) {
      throw new UnauthorizedException('Tu sesión ya no es válida');
    }
    return {
      id: user.id,
      email: user.email,
      role: user.role,
      opticaId: user.opticaId,
      branchId: user.branchId,
    };
  }
}
