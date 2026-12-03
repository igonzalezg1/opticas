import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  ParseIntPipe,
  Patch,
  Post,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { CurrentUser, JwtAuthGuard, Roles, RolesGuard } from '../common/auth';
import type { AuthUser } from '../common/auth';
import { OpticaStaff } from '../common/optica-staff';
import { UserRole } from '../users/user.entity';
import { OpticasService } from './opticas.service';
import {
  CreateOpticaDto,
  CreateStaffDto,
  UpdateOpticaDto,
  UpdateOpticaProfileDto,
  UpdateStaffDto,
} from './dto/optica.dto';

/**
 * Alta y baja de ópticas: solo el administrador de la plataforma. El listado y el detalle están
 * en `AdminController` (`src/admin`).
 */
@ApiTags('admin')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles(UserRole.Admin)
@Controller('admin/opticas')
export class AdminOpticasController {
  constructor(private readonly opticas: OpticasService) {}

  @Post()
  create(@Body() dto: CreateOpticaDto) {
    return this.opticas.create(dto);
  }

  @Patch(':id')
  update(@Param('id', ParseIntPipe) id: number, @Body() dto: UpdateOpticaDto) {
    return this.opticas.update(id, dto);
  }
}

/** La óptica de quien hace la petición y su código para unirse: solo su administrador. */
@ApiTags('optica')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles(UserRole.Owner)
@Controller('optica')
export class OpticaController {
  constructor(private readonly opticas: OpticasService) {}

  @Get()
  info(@CurrentUser() user: AuthUser) {
    return this.opticas.info(opticaOf(user));
  }

  @Patch()
  update(@CurrentUser() user: AuthUser, @Body() dto: UpdateOpticaProfileDto) {
    return this.opticas.updateProfile(opticaOf(user), dto);
  }

  @HttpCode(HttpStatus.OK)
  @Post('join-code')
  regenerateJoinCode(@CurrentUser() user: AuthUser) {
    return this.opticas.regenerateJoinCode(opticaOf(user));
  }
}

/** Nombres del personal para los selectores (vendedor, optometrista): cada quien ve a su sucursal y al dueño. */
@ApiTags('optica')
@Controller('staff-options')
export class StaffOptionsController {
  constructor(private readonly opticas: OpticasService) {}

  @OpticaStaff()
  @Get()
  list(@CurrentUser() user: AuthUser) {
    return this.opticas.staffOptions(user);
  }
}

/** El personal de la óptica de quien hace la petición: solo su administrador. */
@ApiTags('optica')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles(UserRole.Owner)
@Controller('optica/staff')
export class StaffController {
  constructor(private readonly opticas: OpticasService) {}

  @Get()
  list(@CurrentUser() user: AuthUser) {
    return this.opticas.listStaff(opticaOf(user));
  }

  @Post()
  create(@CurrentUser() user: AuthUser, @Body() dto: CreateStaffDto) {
    return this.opticas.createStaff(opticaOf(user), dto);
  }

  @Patch(':id')
  update(
    @CurrentUser() user: AuthUser,
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: UpdateStaffDto,
  ) {
    return this.opticas.updateStaff(opticaOf(user), user.id, id, dto);
  }

  @HttpCode(HttpStatus.OK)
  @Post(':id/approve')
  approve(
    @CurrentUser() user: AuthUser,
    @Param('id', ParseIntPipe) id: number,
  ) {
    return this.opticas.approveStaff(opticaOf(user), id);
  }

  /** Rechaza una solicitud pendiente. */
  @HttpCode(HttpStatus.NO_CONTENT)
  @Delete(':id')
  reject(@CurrentUser() user: AuthUser, @Param('id', ParseIntPipe) id: number) {
    return this.opticas.rejectStaff(opticaOf(user), id);
  }

  @HttpCode(HttpStatus.OK)
  @Post(':id/invite')
  resendInvite(
    @CurrentUser() user: AuthUser,
    @Param('id', ParseIntPipe) id: number,
  ) {
    return this.opticas.resendInvite(opticaOf(user), id);
  }
}

/** Un administrador de óptica siempre tiene óptica (lo garantiza `canSignIn`). */
function opticaOf(user: AuthUser): number {
  return user.opticaId as number;
}
