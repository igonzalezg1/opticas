import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import type { AuthUser } from '../common/auth';
import { timezoneOfState } from '../common/mexico';
import { User } from '../users/user.entity';
import { Branch } from './branch.entity';
import { CreateBranchDto, UpdateBranchDto } from './dto/branch.dto';
import { parseSchedule, scheduleSummary } from './schedule';

const blank = (value: string | undefined) => value?.trim() || null;

@Injectable()
export class BranchesService {
  constructor(
    @InjectRepository(Branch) private readonly branches: Repository<Branch>,
  ) {}

  /** El dueño ve todas las sucursales; el demás personal, solo la suya. */
  list(user: AuthUser): Promise<Branch[]> {
    return this.branches.find({
      where: {
        opticaId: user.opticaId as number,
        ...(user.branchId ? { id: user.branchId } : {}),
      },
      order: { active: 'DESC', id: 'ASC' },
    });
  }

  /** Todas las sucursales de la óptica, para uso interno (zonas horarias, nombres). */
  ofOptica(opticaId: number): Promise<Branch[]> {
    return this.branches.find({
      where: { opticaId },
      order: { active: 'DESC', id: 'ASC' },
    });
  }

  async find(opticaId: number, id: number): Promise<Branch> {
    const branch = await this.branches.findOneBy({ id, opticaId });
    if (!branch) throw new NotFoundException('Sucursal no encontrada');
    return branch;
  }

  /**
   * La sucursal sobre la que trabaja una petición: la que se pide, si el usuario puede verla;
   * si no se pide, la suya; y si no tiene (el dueño), la primera activa.
   */
  async resolve(user: AuthUser, requested?: number | null): Promise<Branch> {
    const opticaId = user.opticaId as number;
    if (requested) {
      if (user.branchId && user.branchId !== requested) {
        throw new BadRequestException('No trabajas en esa sucursal');
      }
      const branch = await this.find(opticaId, requested);
      if (!branch.active) {
        throw new BadRequestException('Esa sucursal está desactivada');
      }
      return branch;
    }
    if (user.branchId) return this.find(opticaId, user.branchId);
    const first = await this.branches.findOne({
      where: { opticaId, active: true },
      order: { id: 'ASC' },
    });
    if (!first) throw new BadRequestException('Tu óptica no tiene sucursales');
    return first;
  }

  create(opticaId: number, dto: CreateBranchDto): Promise<Branch> {
    const schedule = dto.schedule ? parseSchedule(dto.schedule) : null;
    return this.branches.save(
      this.branches.create({
        opticaId,
        name: dto.name.trim(),
        street: blank(dto.street),
        neighborhood: blank(dto.neighborhood),
        city: blank(dto.city),
        state: dto.state ?? null,
        postalCode: dto.postalCode ?? null,
        phone: blank(dto.phone),
        whatsapp: blank(dto.whatsapp),
        hours: schedule ? scheduleSummary(schedule) : blank(dto.hours),
        schedule,
        latitude: dto.latitude ?? null,
        longitude: dto.longitude ?? null,
        timezone: dto.timezone ?? timezoneOfState(dto.state),
      }),
    );
  }

  async update(
    opticaId: number,
    id: number,
    dto: UpdateBranchDto,
  ): Promise<Branch> {
    const branch = await this.find(opticaId, id);
    if (dto.active === false) {
      const others = await this.branches.countBy({ opticaId, active: true });
      if (branch.active && others <= 1) {
        throw new BadRequestException(
          'Tu óptica necesita al menos una sucursal activa',
        );
      }
      const staffed = await this.branches.manager.existsBy(User, {
        opticaId,
        branchId: id,
        active: true,
      });
      if (branch.active && staffed) {
        throw new BadRequestException(
          'Esta sucursal tiene personal activo. Cámbialo de sucursal o desactívalo antes.',
        );
      }
    }
    if (dto.name !== undefined) branch.name = dto.name.trim();
    for (const key of [
      'street',
      'neighborhood',
      'city',
      'phone',
      'whatsapp',
      'hours',
    ] as const) {
      if (dto[key] !== undefined) branch[key] = blank(dto[key]);
    }
    if (dto.schedule !== undefined) {
      branch.schedule = dto.schedule ? parseSchedule(dto.schedule) : null;
    }
    if (branch.schedule) branch.hours = scheduleSummary(branch.schedule);
    if (dto.state !== undefined) {
      branch.state = dto.state;
      if (dto.timezone === undefined) {
        branch.timezone = timezoneOfState(dto.state);
      }
    }
    if (dto.postalCode !== undefined) branch.postalCode = dto.postalCode;
    if (dto.latitude !== undefined) branch.latitude = dto.latitude;
    if (dto.longitude !== undefined) branch.longitude = dto.longitude;
    if (dto.timezone !== undefined) branch.timezone = dto.timezone;
    if (dto.active !== undefined) branch.active = dto.active;
    return this.branches.save(branch);
  }
}
