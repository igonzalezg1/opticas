import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Post,
  Query,
  Req,
  Res,
  UseGuards,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import type { Request, Response } from 'express';
import { CurrentUser, JwtAuthGuard } from '../common/auth';
import type { AuthUser } from '../common/auth';
import { AuthService } from './auth.service';
import type { AuthResponse, VerifyResponse } from './auth.service';
import { DeviceTokenDto, EnrollDeviceDto } from './dto/biometric.dto';
import { JoinInfoQueryDto } from './dto/join-info.dto';
import { LoginDto } from './dto/login.dto';
import {
  ForgotPasswordDto,
  ResetPasswordDto,
  VerifyEmailDto,
} from './dto/password.dto';
import { RegisterDto } from './dto/register.dto';
import {
  clearSessionCookie,
  setSessionCookie,
  webClientOf,
} from './session-cookie';

/**
 * Las cuentas nacen de tres formas: registro propio (abre óptica, se une a una óptica con su
 * código o es cliente del portal), invitación del administrador de la óptica (`/optica/staff`) o
 * alta de una óptica por el administrador de la plataforma (`/admin/opticas`).
 */
@ApiTags('auth')
@Controller('auth')
export class AuthController {
  private readonly secureCookies: boolean;

  constructor(
    private readonly auth: AuthService,
    private readonly jwt: JwtService,
    config: ConfigService,
  ) {
    // En local la web corre en http://localhost y Safari descarta ahí las cookies `Secure`.
    this.secureCookies = config.get<string>('NODE_ENV') === 'production';
  }

  @Throttle({ default: { limit: 5, ttl: 60_000 } })
  @Post('register')
  register(@Body() dto: RegisterDto) {
    return this.auth.register(dto);
  }

  /** Nombre de la óptica y sus sucursales activas, para elegir una al registrarse con el código. */
  @Throttle({ default: { limit: 20, ttl: 60_000 } })
  @Get('join-info')
  joinInfo(@Query() query: JoinInfoQueryDto) {
    return this.auth.joinInfo(query.code);
  }

  /** Confirma el correo con el código; si ya puede entrar, regresa la sesión. */
  @Throttle({ default: { limit: 10, ttl: 60_000 } })
  @HttpCode(HttpStatus.OK)
  @Post('verify-email')
  async verifyEmail(
    @Body() dto: VerifyEmailDto,
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
  ) {
    const remember = dto.remember ?? false;
    return this.deliver(
      req,
      res,
      await this.auth.verifyEmail(
        dto.email,
        dto.code,
        remember,
        webClientOf(req),
      ),
      remember,
    );
  }

  @Throttle({ default: { limit: 5, ttl: 60_000 } })
  @HttpCode(HttpStatus.NO_CONTENT)
  @Post('resend-verification')
  resendVerification(@Body() dto: ForgotPasswordDto) {
    return this.auth.resendVerification(dto.email);
  }

  // Límite más estricto que el global para frenar intentos de fuerza bruta.
  @Throttle({ default: { limit: 10, ttl: 60_000 } })
  @HttpCode(HttpStatus.OK)
  @Post('login')
  async login(
    @Body() dto: LoginDto,
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
  ) {
    return this.deliver(
      req,
      res,
      await this.auth.login(dto, webClientOf(req)),
      dto.remember ?? false,
    );
  }

  /** Borra la cookie de la web que lo pide. La app solo olvida su token. */
  @HttpCode(HttpStatus.NO_CONTENT)
  @Post('logout')
  logout(@Req() req: Request, @Res({ passthrough: true }) res: Response) {
    const client = webClientOf(req);
    if (client) clearSessionCookie(res, client, this.secureCookies);
  }

  @ApiBearerAuth()
  @UseGuards(JwtAuthGuard)
  @Get('me')
  me(@CurrentUser() user: AuthUser, @Req() req: Request) {
    return this.auth.me(user.id, webClientOf(req));
  }

  /** Manda un código por correo. Responde 204 aunque el correo no tenga cuenta. */
  @Throttle({ default: { limit: 5, ttl: 60_000 } })
  @HttpCode(HttpStatus.NO_CONTENT)
  @Post('forgot-password')
  forgotPassword(@Body() dto: ForgotPasswordDto) {
    return this.auth.forgotPassword(dto.email);
  }

  /** Pone la contraseña nueva con el código (de recuperación o de invitación). */
  @Throttle({ default: { limit: 10, ttl: 60_000 } })
  @HttpCode(HttpStatus.NO_CONTENT)
  @Post('reset-password')
  resetPassword(@Body() dto: ResetPasswordDto) {
    return this.auth.resetPassword(dto.email, dto.code, dto.password);
  }

  @ApiBearerAuth()
  @UseGuards(JwtAuthGuard)
  @Throttle({ default: { limit: 10, ttl: 60_000 } })
  @Post('biometric/enroll')
  enrollDevice(@CurrentUser() user: AuthUser, @Body() dto: EnrollDeviceDto) {
    return this.auth.enrollDevice(user.id, dto.deviceName);
  }

  @Throttle({ default: { limit: 10, ttl: 60_000 } })
  @HttpCode(HttpStatus.OK)
  @Post('biometric/login')
  biometricLogin(@Body() dto: DeviceTokenDto, @Req() req: Request) {
    return this.auth.biometricLogin(dto.deviceToken, webClientOf(req));
  }

  @ApiBearerAuth()
  @UseGuards(JwtAuthGuard)
  @HttpCode(HttpStatus.NO_CONTENT)
  @Post('biometric/revoke')
  revokeDevice(@CurrentUser() user: AuthUser, @Body() dto: DeviceTokenDto) {
    return this.auth.revokeDevice(user.id, dto.deviceToken);
  }

  /**
   * A las webs la sesión les llega en una cookie HttpOnly y el token no viaja en la respuesta,
   * para que ningún script de la página pueda leerlo. La app lo recibe en el cuerpo.
   */
  private deliver(
    req: Request,
    res: Response,
    response: VerifyResponse,
    remember: boolean,
  ): VerifyResponse | Omit<AuthResponse, 'accessToken'> {
    const client = webClientOf(req);
    if (!client || !('accessToken' in response)) return response;
    const { accessToken, ...rest } = response;
    const { exp } = this.jwt.decode<{ exp: number }>(accessToken);
    setSessionCookie(
      res,
      client,
      accessToken,
      this.secureCookies,
      remember ? exp * 1000 - Date.now() : undefined,
    );
    return rest;
  }
}
