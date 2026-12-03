import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  NotFoundException,
  HttpException,
  HttpStatus,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import type { JwtSignOptions } from '@nestjs/jwt';
import { InjectRepository } from '@nestjs/typeorm';
import * as bcrypt from 'bcryptjs';
import { createHash, randomBytes } from 'node:crypto';
import { createOpticaWithBranch } from '../opticas/optica-setup';
import { DataSource, IsNull, Repository } from 'typeorm';
import { Branch } from '../branches/branch.entity';
import { Optica, normalizeJoinCode } from '../opticas/optica.entity';
import { LEGAL_VERSION } from '../common/legal';
import { InboxService } from '../inbox/inbox.service';
import { normalizePhone } from '../common/mexico';
import { BCRYPT_ROUNDS } from '../common/passwords';
import { MailQueueService } from '../mail/mail-queue.service';
import { mailGreeting } from '../mail/mail-template';
import {
  canSignIn,
  isEnabled,
  PublicUser,
  toPublicUser,
  User,
  UserRole,
} from '../users/user.entity';
import { UsersService } from '../users/users.service';
import { AccountCodePurpose } from './account-code.entity';
import { AccountCodesService } from './account-codes.service';
import { DeviceCredential } from './device-credential.entity';
import { LoginDto } from './dto/login.dto';
import { RegisterDto, RegisterMode } from './dto/register.dto';
import { JwtPayload } from './jwt.strategy';
import { assertRightPortal } from './portal-access';
import type { WebClient } from './session-cookie';

/** Contraseñas incorrectas seguidas antes de bloquear la cuenta. */
export const MAX_FAILED_LOGINS = 10;
const LOCK_MINUTES = 15;

export const ACCOUNT_DISABLED =
  'Tu cuenta está desactivada. Contacta al administrador de tu óptica.';

/**
 * Motivos por los que una contraseña correcta no abre sesión. Van en `code` para que la app
 * lleve a la persona a la pantalla que corresponde.
 */
export enum SignInBlock {
  Disabled = 'ACCOUNT_DISABLED',
  EmailNotVerified = 'EMAIL_NOT_VERIFIED',
  PendingApproval = 'PENDING_APPROVAL',
}
const BIOMETRIC_INVALID =
  'Face ID ya no está vinculado a esta cuenta. Inicia sesión con tu contraseña.';

/**
 * Hash de una contraseña al azar. Cuando el correo no existe se compara contra él
 * para que la respuesta tarde lo mismo y no delate qué correos tienen cuenta.
 */
const DUMMY_HASH = bcrypt.hashSync(
  randomBytes(16).toString('hex'),
  BCRYPT_ROUNDS,
);

const sha256 = (value: string) =>
  createHash('sha256').update(value).digest('hex');

export interface AuthResponse {
  accessToken: string;
  user: PublicUser;
}

export interface RegisterResponse {
  email: string;
  /** Se unió a una óptica: tras verificar su correo falta que el administrador lo apruebe. */
  pendingApproval: boolean;
}

export interface JoinInfo {
  optica: { name: string };
  branches: {
    id: number;
    name: string;
    city: string | null;
    state: string | null;
  }[];
}

/** Al verificar el correo: la sesión, o el aviso de que falta la aprobación. */
export type VerifyResponse = AuthResponse | { pendingApproval: true };

@Injectable()
export class AuthService {
  constructor(
    @InjectRepository(User) private readonly repo: Repository<User>,
    @InjectRepository(DeviceCredential)
    private readonly devices: Repository<DeviceCredential>,
    private readonly users: UsersService,
    private readonly codes: AccountCodesService,
    private readonly jwt: JwtService,
    private readonly config: ConfigService,
    private readonly dataSource: DataSource,
    private readonly mailQueue: MailQueueService,
    private readonly inbox: InboxService,
  ) {}

  /**
   * Registro propio: abre un óptica nuevo (queda como su administrador), se une a una óptica con
   * su código (queda pendiente de aprobación) o crea una cuenta de cliente del portal. En todos
   * los casos no entra hasta confirmar su correo con el código que se le manda.
   */
  async register(dto: RegisterDto): Promise<RegisterResponse> {
    const email = dto.email.trim().toLowerCase();
    if (dto.mode === RegisterMode.Customer) {
      return this.registerCustomer(dto, email);
    }
    if (await this.repo.existsBy({ email })) {
      throw new ConflictException(
        'Ya existe una cuenta con ese correo. Inicia sesión o recupera tu contraseña.',
      );
    }
    const joining = dto.mode === RegisterMode.JoinOptica;
    const joined = joining ? await this.findJoinable(dto.opticaCode) : null;
    if (joined && !(await this.hasActiveBranch(joined.id, dto.branchId))) {
      throw new BadRequestException('Elige tu sucursal');
    }

    const passwordHash = await bcrypt.hash(dto.password, BCRYPT_ROUNDS);
    const user = await this.dataSource.transaction(async (manager) => {
      const optica =
        joined ??
        (
          await createOpticaWithBranch(manager, {
            name: dto.opticaName ?? '',
            state: dto.state,
            city: dto.city,
          })
        ).optica;
      return manager.save(
        manager.create(User, {
          name: dto.name.trim(),
          email,
          passwordHash,
          role: joining ? UserRole.Seller : UserRole.Owner,
          opticaId: optica.id,
          branchId: joining ? (dto.branchId as number) : null,
          approved: !joining,
          termsAcceptedAt: new Date(),
          termsVersion: LEGAL_VERSION,
        }),
      );
    });
    await this.codes.issue(user, AccountCodePurpose.Verify);
    return { email, pendingApproval: joining };
  }

  /** Lo que se necesita para elegir sucursal al unirse con el código de una óptica. */
  async joinInfo(code: string): Promise<JoinInfo> {
    const optica = await this.findJoinable(code);
    const branches = await this.dataSource.getRepository(Branch).find({
      where: { opticaId: optica.id, active: true },
      order: { id: 'ASC' },
    });
    return {
      optica: { name: optica.name },
      branches: branches.map(({ id, name, city, state }) => ({
        id,
        name,
        city,
        state,
      })),
    };
  }

  private async findJoinable(code: string | undefined): Promise<Optica> {
    const optica = await this.dataSource.getRepository(Optica).findOneBy({
      joinCode: normalizeJoinCode(code ?? ''),
      active: true,
    });
    if (!optica) {
      throw new NotFoundException(
        'No encontramos una óptica con ese código. Pídeselo de nuevo a tu administrador.',
      );
    }
    return optica;
  }

  private async hasActiveBranch(
    opticaId: number,
    branchId: number | undefined,
  ): Promise<boolean> {
    if (!branchId) return false;
    return this.dataSource
      .getRepository(Branch)
      .existsBy({ id: branchId, opticaId, active: true });
  }

  private async registerCustomer(
    dto: RegisterDto,
    email: string,
  ): Promise<RegisterResponse> {
    const phone = normalizePhone(dto.phone);
    if (!phone)
      throw new BadRequestException('El teléfono debe tener 10 dígitos');
    if (await this.repo.existsBy({ email })) {
      throw new ConflictException(
        'Ya existe una cuenta con ese correo. Inicia sesión o recupera tu contraseña.',
      );
    }
    const user = await this.repo.save(
      this.repo.create({
        name: dto.name.trim(),
        email,
        passwordHash: await bcrypt.hash(dto.password, BCRYPT_ROUNDS),
        role: UserRole.Customer,
        phone,
        termsAcceptedAt: new Date(),
        termsVersion: LEGAL_VERSION,
      }),
    );
    await this.codes.issue(user, AccountCodePurpose.Verify);
    return { email, pendingApproval: false };
  }

  /** Confirma el correo con el código. Si ya puede entrar, regresa su sesión. */
  async verifyEmail(
    email: string,
    code: string,
    remember: boolean,
    client: WebClient | null,
  ): Promise<VerifyResponse> {
    const wasVerified = !!(
      await this.repo.findOneBy({ email: email.trim().toLowerCase() })
    )?.emailVerifiedAt;
    const user = await this.codes.verifyEmail(email, code);
    if (!isEnabled(user)) {
      throw new ForbiddenException({
        message: ACCOUNT_DISABLED,
        code: SignInBlock.Disabled,
      });
    }
    assertRightPortal(user.role, client);
    if (!user.approved) {
      if (!wasVerified) await this.notifyOwners(user);
      return { pendingApproval: true };
    }
    if (!wasVerified && user.role === UserRole.Owner) {
      await this.notifyAdmins(user);
    }
    return this.buildResponse(user, remember);
  }

  /** Reenvía el código de verificación. Responde igual exista o no la cuenta. */
  async resendVerification(email: string): Promise<void> {
    const user = await this.repo.findOne({
      where: { email: email.trim().toLowerCase() },
      relations: { optica: true },
    });
    if (user && isEnabled(user) && !user.emailVerifiedAt) {
      await this.codes.issue(user, AccountCodePurpose.Verify);
    }
  }

  /**
   * El límite por IP no frena a quien reparte los intentos entre muchas IP: por eso
   * también se cuenta por cuenta, y tras `MAX_FAILED_LOGINS` fallos seguidos se
   * bloquea `LOCK_MINUTES` minutos.
   */
  async login(dto: LoginDto, client: WebClient | null): Promise<AuthResponse> {
    const user = await this.users.findByEmailWithPassword(
      dto.email.trim().toLowerCase(),
    );
    if (user?.lockedUntil && user.lockedUntil > new Date()) {
      throw new HttpException(
        `Demasiados intentos fallidos. Espera ${LOCK_MINUTES} minutos e inténtalo de nuevo.`,
        HttpStatus.TOO_MANY_REQUESTS,
      );
    }
    const valid = await bcrypt.compare(
      dto.password,
      user?.passwordHash ?? DUMMY_HASH,
    );
    if (!user || !valid) {
      if (user) await this.recordFailure(user);
      throw new UnauthorizedException('Correo o contraseña incorrectos');
    }
    // Después de validar la contraseña, para no revelar el estado de cuentas ajenas.
    assertRightPortal(user.role, client);
    await this.assertCanSignIn(user);
    if (user.failedLogins || user.lockedUntil) {
      await this.repo.update(user.id, { failedLogins: 0, lockedUntil: null });
    }
    return this.buildResponse(user, dto.remember ?? false);
  }

  async me(userId: number, client: WebClient | null): Promise<PublicUser> {
    const user = await this.users.findById(userId);
    if (client) assertRightPortal(user.role, client);
    return toPublicUser(user);
  }

  /** Siempre responde igual, exista o no la cuenta. */
  async forgotPassword(email: string): Promise<void> {
    const user = await this.repo.findOne({
      where: { email: email.trim().toLowerCase() },
      relations: { optica: true },
    });
    // Sin exigir el correo verificado: usar el código también lo verifica.
    if (user && isEnabled(user)) {
      await this.codes.issue(user, AccountCodePurpose.Reset);
    }
  }

  resetPassword(email: string, code: string, password: string): Promise<void> {
    return this.codes.resetPassword(email, code, password);
  }

  /** Vincula este teléfono para entrar con Face ID / huella. */
  async enrollDevice(
    userId: number,
    deviceName: string,
  ): Promise<{ deviceToken: string }> {
    const user = await this.users.findById(userId);
    const deviceToken = randomBytes(32).toString('base64url');
    await this.devices.save(
      this.devices.create({
        userId,
        tokenHash: sha256(deviceToken),
        deviceName: deviceName.trim(),
        sessionVersion: user.sessionVersion,
      }),
    );
    return { deviceToken };
  }

  async biometricLogin(
    deviceToken: string,
    client: WebClient | null,
  ): Promise<AuthResponse> {
    const device = await this.devices.findOne({
      where: { tokenHash: sha256(deviceToken), revokedAt: IsNull() },
      relations: { user: { optica: true } },
    });
    const user = device?.user;
    if (!device || !user || device.sessionVersion !== user.sessionVersion) {
      throw new UnauthorizedException(BIOMETRIC_INVALID);
    }
    assertRightPortal(user.role, client);
    if (!canSignIn(user)) throw new ForbiddenException(ACCOUNT_DISABLED);
    await this.devices.update(device.id, { lastUsedAt: new Date() });
    return this.buildResponse(user, true);
  }

  /** Desvincula el Face ID de este teléfono (p. ej. al cerrar sesión). */
  async revokeDevice(userId: number, deviceToken: string): Promise<void> {
    await this.devices.update(
      { userId, tokenHash: sha256(deviceToken), revokedAt: IsNull() },
      { revokedAt: new Date() },
    );
  }

  private async assertCanSignIn(user: User): Promise<void> {
    if (!isEnabled(user)) {
      throw new ForbiddenException({
        message: ACCOUNT_DISABLED,
        code: SignInBlock.Disabled,
      });
    }
    if (!user.emailVerifiedAt) {
      // Se le manda un código nuevo (respeta la espera entre códigos).
      await this.codes.issue(user, AccountCodePurpose.Verify);
      throw new ForbiddenException({
        message: 'Confirma tu correo para entrar. Te mandamos un código.',
        code: SignInBlock.EmailNotVerified,
      });
    }
    if (!user.approved) {
      throw new ForbiddenException({
        message: `Tu solicitud para unirte a ${user.optica?.name ?? 'la óptica'} está pendiente. El administrador de la óptica debe aprobarla.`,
        code: SignInBlock.PendingApproval,
      });
    }
  }

  private notifyAdmins(user: User): Promise<void> {
    const opticaName = user.optica?.name ?? 'una óptica nueva';
    return this.dataSource.transaction((manager) =>
      this.inbox.notifyAdmins(manager, {
        type: 'optica.new',
        mail: true,
        title: 'Óptica nueva registrada',
        body: `${user.name} (${user.email}) registró ${opticaName}.`,
        refType: 'optica',
        refId: user.opticaId,
      }),
    );
  }

  /** Avisa a los administradores de la óptica que alguien pidió unirse. */
  private async notifyOwners(user: User): Promise<void> {
    const branch = user.branchId
      ? await this.dataSource
          .getRepository(Branch)
          .findOneBy({ id: user.branchId })
      : null;
    const atBranch = branch ? ` en la sucursal ${branch.name}` : '';
    if (user.opticaId) {
      const opticaId = user.opticaId;
      await this.dataSource.transaction((manager) =>
        this.inbox.notifyStaff(
          manager,
          { opticaId, roles: [UserRole.Owner] },
          {
            type: 'staff.join_request',
            title: 'Solicitud para unirse',
            body: `${user.name} (${user.email}) pidió unirse a tu equipo${atBranch} con el código de la óptica.`,
            refType: 'staff',
            refId: user.id,
          },
        ),
      );
    }
    const admins = await this.repo.findBy({
      opticaId: user.opticaId ?? -1,
      role: UserRole.Owner,
      active: true,
    });
    const appName = this.config.get<string>('APP_NAME', 'Nítido');
    await Promise.all(
      admins.map((admin) =>
        this.mailQueue.enqueue({
          to: admin.email,
          subject: `${appName}: solicitud de acceso a ${user.optica?.name ?? 'su óptica'}`,
          text: [
            mailGreeting(admin.name),
            '',
            `Le informamos que ${user.name} (${user.email}) se registró en ${appName} con el código de ${user.optica?.name ?? 'su óptica'} y solicita unirse a su equipo${atBranch}.`,
            '',
            'La cuenta permanecerá sin acceso hasta que usted la apruebe. Para aprobar o rechazar la solicitud, ingrese a la aplicación con su cuenta de administrador.',
          ].join('\n'),
        }),
      ),
    );
  }

  private async recordFailure(user: User): Promise<void> {
    const failedLogins = user.failedLogins + 1;
    await this.repo.update(user.id, {
      failedLogins: failedLogins >= MAX_FAILED_LOGINS ? 0 : failedLogins,
      lockedUntil:
        failedLogins >= MAX_FAILED_LOGINS
          ? new Date(Date.now() + LOCK_MINUTES * 60_000)
          : null,
    });
  }

  private buildResponse(user: User, remember: boolean): AuthResponse {
    const payload: JwtPayload = { sub: user.id, ver: user.sessionVersion };
    // `validateEnv` revisa que ambas duraciones tengan el formato de `ms` ("12h", "30d"…).
    const expiresIn = (
      remember
        ? this.config.get<string>('JWT_REMEMBER_EXPIRES_IN', '30d')
        : this.config.get<string>('JWT_EXPIRES_IN', '12h')
    ) as JwtSignOptions['expiresIn'];
    return {
      accessToken: this.jwt.sign(payload, { expiresIn }),
      user: toPublicUser(user),
    };
  }
}
