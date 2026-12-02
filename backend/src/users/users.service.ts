import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import * as bcrypt from 'bcryptjs';
import { Repository } from 'typeorm';
import { normalizePhone } from '../common/mexico';
import { BCRYPT_ROUNDS } from '../common/passwords';
import { UpdateUserDto } from './dto/update-user.dto';
import { PublicUser, toPublicUser, User } from './user.entity';

@Injectable()
export class UsersService {
  constructor(
    @InjectRepository(User) private readonly users: Repository<User>,
  ) {}

  async findById(id: number): Promise<User> {
    const user = await this.users.findOne({
      where: { id },
      relations: { optica: true },
    });
    if (!user) throw new NotFoundException('Usuario no encontrado');
    return user;
  }

  findByEmailWithPassword(email: string): Promise<User | null> {
    return this.users
      .createQueryBuilder('user')
      .addSelect(['user.passwordHash', 'user.failedLogins', 'user.lockedUntil'])
      .leftJoinAndSelect('user.optica', 'optica')
      .where('user.email = :email', { email })
      .getOne();
  }

  /** Cambiar la contraseña cierra todas las sesiones, la actual incluida. */
  async update(id: number, dto: UpdateUserDto): Promise<PublicUser> {
    const user = await this.findById(id);
    if (dto.name !== undefined) user.name = dto.name.trim();
    if (dto.phone !== undefined) {
      const raw = dto.phone?.trim();
      const phone = raw ? normalizePhone(raw) : null;
      if (raw && !phone) {
        throw new BadRequestException('El teléfono debe tener 10 dígitos');
      }
      user.phone = phone;
    }
    if (dto.password !== undefined) {
      const stored = await this.users.findOne({
        where: { id },
        select: { id: true, passwordHash: true },
      });
      const valid =
        !!stored &&
        (await bcrypt.compare(dto.currentPassword ?? '', stored.passwordHash));
      if (!valid) {
        throw new BadRequestException({
          message: 'La contraseña actual no es correcta',
          code: 'WRONG_PASSWORD',
        });
      }
      user.passwordHash = await bcrypt.hash(dto.password, BCRYPT_ROUNDS);
      user.sessionVersion += 1;
    }
    await this.users.save(user);
    return toPublicUser(user);
  }
}
