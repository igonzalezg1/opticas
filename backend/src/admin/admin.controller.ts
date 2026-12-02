import {
  Body,
  Controller,
  Get,
  Param,
  ParseIntPipe,
  Patch,
  Query,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { CurrentUser, JwtAuthGuard, Roles, RolesGuard } from '../common/auth';
import type { AuthUser } from '../common/auth';
import { PageQueryDto } from '../common/pagination';
import { UserRole } from '../users/user.entity';
import { AdminService } from './admin.service';
import { UpdateBillingDto, UpdateCustomerDto } from './dto/admin.dto';

/** Consola del administrador de la plataforma. El alta y los cambios de una óptica están en `AdminOpticasController`. */
@ApiTags('admin')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles(UserRole.Admin)
@Controller('admin')
export class AdminController {
  constructor(private readonly admin: AdminService) {}

  @Get('summary')
  summary() {
    return this.admin.summary();
  }

  @Get('opticas')
  opticas(@Query() query: PageQueryDto) {
    return this.admin.listOpticas(query);
  }

  @Get('opticas/:id')
  optica(@Param('id', ParseIntPipe) id: number) {
    return this.admin.opticaDetail(id);
  }

  @Get('customers')
  customers(@Query() query: PageQueryDto) {
    return this.admin.listCustomers(query);
  }

  @Patch('customers/:id')
  updateCustomer(
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: UpdateCustomerDto,
  ) {
    return this.admin.setCustomerActive(id, dto.active);
  }

  @Get('billing')
  billing() {
    return this.admin.billing();
  }

  @Patch('billing')
  setBilling(@CurrentUser() user: AuthUser, @Body() dto: UpdateBillingDto) {
    return this.admin.setBilling(dto.enabled, user.email);
  }
}
