import { BillingService } from '../billing/billing.service';
import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { InjectRepository } from '@nestjs/typeorm';
import * as bcrypt from 'bcryptjs';
import { randomBytes } from 'node:crypto';
import { DataSource, Repository } from 'typeorm';
import type { AuthUser } from '../common/auth';
import { AccountCodePurpose } from '../auth/account-code.entity';
import { AccountCodesService } from '../auth/account-codes.service';
import { BCRYPT_ROUNDS } from '../common/passwords';
import { MailQueueService } from '../mail/mail-queue.service';
import { mailGreeting } from '../mail/mail-template';
import { Branch } from '../branches/branch.entity';
import { MediaService } from '../media/media.service';
import { User, UserRole } from '../users/user.entity';
import { createOpticaWithBranch } from './optica-setup';
import { Optica, newJoinCode } from './optica.entity';
import {
  CreateOpticaDto,
  CreateStaffDto,
  UpdateOpticaDto,
  UpdateOpticaProfileDto,
  UpdateStaffDto,
} from './dto/optica.dto';

export interface StaffMember {
  id: number;
  name: string;
  email: string;
  role: UserRole;
  phone: string | null;
  branchId: number | null;
  commissionRate: number;
  active: boolean;
  /** Ya confirmó su correo (con la invitación o al registrarse). */
  emailVerified: boolean;
  /** `false`: se registró con el código de la óptica y espera aprobación. */
  approved: boolean;
  createdAt: Date;
}

const toStaff = (user: User): StaffMember => ({
  id: user.id,
  name: user.name,
  email: user.email,
  role: user.role,
  phone: user.phone,
  branchId: user.branchId,
  commissionRate: Number(user.commissionRate),
  active: user.active,
  emailVerified: !!user.emailVerifiedAt,
  approved: user.approved,
  createdAt: user.createdAt,
});

@Injectable()
export class OpticasService {
  private readonly appName: string;

  constructor(
    @InjectRepository(Optica) private readonly opticas: Repository<Optica>,
    @InjectRepository(User) private readonly users: Repository<User>,
    private readonly dataSource: DataSource,
    private readonly codes: AccountCodesService,
    private readonly mailQueue: MailQueueService,
    private readonly billing: BillingService,
    private readonly media: MediaService,
    config: ConfigService,
  ) {
    this.appName = config.get<string>('APP_NAME', 'Nítido');
  }

  // --- Administrador de la plataforma ---

  /** Crea la óptica junto con su primer administrador y le manda la invitación. */
  async create(
    dto: CreateOpticaDto,
  ): Promise<{ optica: Optica; admin: StaffMember; inviteSent: boolean }> {
    const email = await this.assertEmailFree(dto.adminEmail);
    const { optica, admin } = await this.dataSource.transaction(
      async (manager) => {
        const { optica } = await createOpticaWithBranch(manager, {
          name: dto.name,
        });
        const admin = await manager.save(
          manager.create(User, {
            name: dto.adminName.trim(),
            email,
            passwordHash: await unusablePassword(),
            role: UserRole.Owner,
            opticaId: optica.id,
          }),
        );
        return { optica, admin };
      },
    );
    const inviteSent = await this.codes.issue(admin, AccountCodePurpose.Invite);
    return { optica, admin: toStaff(admin), inviteSent };
  }

  async update(id: number, dto: UpdateOpticaDto): Promise<Optica> {
    const optica = await this.opticas.findOneBy({ id });
    if (!optica) throw new NotFoundException('Óptica no encontrada');
    if (dto.name !== undefined) optica.name = dto.name.trim();
    if (dto.active !== undefined) optica.active = dto.active;
    if (dto.published !== undefined) optica.published = dto.published;
    return this.opticas.save(optica);
  }

  // --- Administrador de la óptica ---

  info(opticaId: number): Promise<Optica> {
    return this.opticas.findOneByOrFail({ id: opticaId });
  }

  /** Lo que el dueño cambia de su óptica: su perfil público y las reglas de sus apartados. */
  async updateProfile(
    opticaId: number,
    dto: UpdateOpticaProfileDto,
  ): Promise<Optica> {
    const optica = await this.opticas.findOneByOrFail({ id: opticaId });
    if (dto.name !== undefined) optica.name = dto.name.trim();
    for (const key of [
      'description',
      'phone',
      'whatsapp',
      'contactEmail',
      'website',
    ] as const) {
      if (dto[key] !== undefined) optica[key] = dto[key]?.trim() || null;
    }
    if (dto.logoImageId !== undefined) {
      if (dto.logoImageId) {
        await this.media.assertOwned(opticaId, [dto.logoImageId]);
      }
      optica.logoImageId = dto.logoImageId;
    }
    if (dto.fiscal !== undefined) optica.fiscal = dto.fiscal;
    if (dto.published !== undefined) optica.published = dto.published;
    if (dto.reservationHours !== undefined) {
      optica.reservationHours = dto.reservationHours;
    }
    if (dto.maxActiveReservations !== undefined) {
      optica.maxActiveReservations = dto.maxActiveReservations;
    }
    return this.opticas.save(optica);
  }

  /** Código nuevo para unirse; el anterior deja de servir. */
  async regenerateJoinCode(opticaId: number): Promise<Optica> {
    await this.opticas.update(opticaId, { joinCode: newJoinCode() });
    return this.info(opticaId);
  }

  /** Aprueba a quien se registró con el código de la óptica y le avisa por correo. */
  async approveStaff(opticaId: number, staffId: number): Promise<StaffMember> {
    const user = await this.findStaff(opticaId, staffId);
    if (user.approved) return toStaff(user);
    if (user.active) await this.billing.assertSeat(opticaId);
    user.approved = true;
    await this.users.save(user);
    const optica = await this.opticas.findOneByOrFail({ id: opticaId });
    await this.mailQueue.enqueue({
      to: user.email,
      subject: `${this.appName}: su acceso a ${optica.name} fue aprobado`,
      text: [
        mailGreeting(user.name),
        '',
        `Le informamos que el administrador de ${optica.name} aprobó su solicitud de acceso.`,
        '',
        `A partir de este momento puede iniciar sesión en ${this.appName} con su correo electrónico y su contraseña.`,
      ].join('\n'),
    });
    return toStaff(user);
  }

  /** Rechaza una solicitud pendiente: la cuenta se borra. */
  async rejectStaff(opticaId: number, staffId: number): Promise<void> {
    const user = await this.findStaff(opticaId, staffId);
    if (user.approved) {
      throw new BadRequestException(
        'Solo se pueden rechazar solicitudes pendientes. Para quitarle el acceso, desactiva la cuenta.',
      );
    }
    await this.users.delete(user.id);
  }

  async staffOptions(
    user: AuthUser,
  ): Promise<Pick<StaffMember, 'id' | 'name' | 'role' | 'branchId'>[]> {
    const opticaId = user.opticaId as number;
    const base = { opticaId, active: true, approved: true };
    const staff = await this.users.find({
      where: user.branchId
        ? [
            { ...base, branchId: user.branchId },
            { ...base, role: UserRole.Owner },
          ]
        : base,
      order: { name: 'ASC' },
    });
    return staff.map(({ id, name, role, branchId }) => ({
      id,
      name,
      role,
      branchId,
    }));
  }

  async listStaff(opticaId: number): Promise<StaffMember[]> {
    const staff = await this.users.find({
      where: { opticaId },
      // Primero las solicitudes pendientes, que esperan una respuesta.
      order: { approved: 'ASC', active: 'DESC', name: 'ASC' },
    });
    return staff.map(toStaff);
  }

  async createStaff(
    opticaId: number,
    dto: CreateStaffDto,
  ): Promise<StaffMember & { inviteSent: boolean }> {
    const email = await this.assertEmailFree(dto.email);
    const role = dto.role ?? UserRole.Seller;
    const branchId = await this.branchFor(opticaId, role, dto.branchId);
    await this.billing.assertSeat(opticaId);
    const user = await this.users.save(
      this.users.create({
        name: dto.name.trim(),
        email,
        passwordHash: await unusablePassword(),
        role,
        opticaId,
        branchId,
      }),
    );
    const inviteSent = await this.codes.issue(user, AccountCodePurpose.Invite);
    return { ...toStaff(user), inviteSent };
  }

  async updateStaff(
    opticaId: number,
    actorId: number,
    staffId: number,
    dto: UpdateStaffDto,
  ): Promise<StaffMember> {
    const user = await this.findStaff(opticaId, staffId);
    const demotesSelf =
      staffId === actorId &&
      ((dto.role !== undefined && dto.role !== user.role) ||
        dto.active === false);
    if (demotesSelf) {
      throw new BadRequestException(
        'No puedes cambiar tu propio rol ni desactivar tu cuenta',
      );
    }

    const role = dto.role ?? user.role;
    const branchId =
      dto.branchId !== undefined || role !== user.role
        ? await this.branchFor(
            opticaId,
            role,
            dto.branchId === undefined ? user.branchId : dto.branchId,
          )
        : user.branchId;
    if (dto.name !== undefined) user.name = dto.name.trim();
    // Cerrar sus sesiones evita que un socket abierto siga recibiendo avisos de su sucursal anterior.
    if (branchId !== user.branchId) user.sessionVersion += 1;
    user.role = role;
    user.branchId = branchId;
    if (dto.commissionRate !== undefined) {
      user.commissionRate = dto.commissionRate.toFixed(2);
    }
    if (dto.active !== undefined && dto.active !== user.active) {
      if (dto.active && user.approved) await this.billing.assertSeat(opticaId);
      user.active = dto.active;
      // Al desactivarla se cierran sus sesiones y se desvinculan sus Face ID.
      if (!dto.active) user.sessionVersion += 1;
    }
    return toStaff(await this.users.save(user));
  }

  /** Manda un código nuevo para que la persona ponga (o restablezca) su contraseña. */
  async resendInvite(
    opticaId: number,
    staffId: number,
  ): Promise<{ inviteSent: boolean }> {
    const user = await this.findStaff(opticaId, staffId);
    if (!user.active) {
      throw new BadRequestException('Activa la cuenta antes de invitarla');
    }
    return {
      inviteSent: await this.codes.issue(user, AccountCodePurpose.Invite),
    };
  }

  /** El dueño ve todas las sucursales (`null`); el resto trabaja en una sola, que es obligatoria. */
  private async branchFor(
    opticaId: number,
    role: UserRole,
    branchId: number | null | undefined,
  ): Promise<number | null> {
    if (role === UserRole.Owner) return null;
    if (!branchId) {
      throw new BadRequestException('Elige la sucursal de esta persona');
    }
    const exists = await this.dataSource
      .getRepository(Branch)
      .existsBy({ id: branchId, opticaId, active: true });
    if (!exists) throw new BadRequestException('Sucursal no encontrada');
    return branchId;
  }

  private async findStaff(opticaId: number, staffId: number): Promise<User> {
    const user = await this.users.findOneBy({ id: staffId, opticaId });
    if (!user) throw new NotFoundException('No encontramos a esa persona');
    return user;
  }

  private async assertEmailFree(raw: string): Promise<string> {
    const email = raw.trim().toLowerCase();
    if (await this.users.existsBy({ email })) {
      throw new ConflictException('Ya existe una cuenta con ese correo');
    }
    return email;
  }
}

/** Las cuentas nuevas no tienen contraseña utilizable hasta que la persona use su código. */
function unusablePassword(): Promise<string> {
  return bcrypt.hash(randomBytes(32).toString('hex'), BCRYPT_ROUNDS);
}
