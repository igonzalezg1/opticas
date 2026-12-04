import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  ParseIntPipe,
  Patch,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { CurrentUser, JwtAuthGuard, Roles, RolesGuard } from '../common/auth';
import type { AuthUser } from '../common/auth';
import { PageQueryDto } from '../common/pagination';
import { UserRole } from '../users/user.entity';
import { AdminBusinessService } from './admin-business.service';
import { AdminService } from './admin.service';
import {
  GrantDto,
  ListAccountsDto,
  ListChargesDto,
  ListOpticasDto,
  UpdateAccountDto,
  UpdateBillingDto,
  UpdateCustomerDto,
} from './dto/admin.dto';

/** Consola del administrador de la plataforma. El alta y los cambios de una óptica están en `AdminOpticasController`. */
@ApiTags('admin')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles(UserRole.Admin)
@Controller('admin')
export class AdminController {
  constructor(
    private readonly admin: AdminService,
    private readonly business: AdminBusinessService,
  ) {}

  @Get('summary')
  summary() {
    return this.admin.summary();
  }

  @Get('opticas')
  opticas(@Query() query: ListOpticasDto) {
    return this.admin.listOpticas(query);
  }

  @Get('opticas/:id')
  optica(@Param('id', ParseIntPipe) id: number) {
    return this.admin.opticaDetail(id);
  }

  /** Cortesía: mueve el fin de la prueba o el plan de una óptica que no paga. */
  @Patch('opticas/:id/subscription')
  grant(@Param('id', ParseIntPipe) id: number, @Body() dto: GrantDto) {
    return this.admin.grant(id, dto);
  }

  @HttpCode(HttpStatus.OK)
  @Post('opticas/:id/subscription/cancel')
  cancelSubscription(@Param('id', ParseIntPipe) id: number) {
    return this.admin.cancelSubscription(id);
  }

  @HttpCode(HttpStatus.OK)
  @Post('opticas/:id/subscription/refresh')
  refreshSubscription(@Param('id', ParseIntPipe) id: number) {
    return this.admin.refreshSubscription(id);
  }

  /** Las cuentas del personal y de la consola; los clientes del portal van en `customers`. */
  @Get('accounts')
  accounts(@Query() query: ListAccountsDto) {
    return this.business.accounts(query);
  }

  @Patch('accounts/:id')
  updateAccount(
    @CurrentUser() actor: AuthUser,
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: UpdateAccountDto,
  ) {
    return this.business.updateAccount(actor.id, id, dto);
  }

  @HttpCode(HttpStatus.OK)
  @Post('accounts/:id/password-reset')
  sendPasswordReset(@Param('id', ParseIntPipe) id: number) {
    return this.business.sendPasswordReset(id);
  }

  @HttpCode(HttpStatus.NO_CONTENT)
  @Post('accounts/:id/sign-out')
  signOutAccount(@Param('id', ParseIntPipe) id: number) {
    return this.business.signOutAccount(id);
  }

  @Get('charges')
  charges(@Query() query: ListChargesDto) {
    return this.business.charges(query);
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

  @HttpCode(HttpStatus.OK)
  @Post('billing/sync-plans')
  syncPlans() {
    return this.admin.syncPlans();
  }
}
