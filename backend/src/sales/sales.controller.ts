import {
  Body,
  Controller,
  Get,
  Param,
  ParseIntPipe,
  Patch,
  Post,
  Query,
} from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import type { AuthUser } from '../common/auth';
import { CurrentUser } from '../common/auth';
import { OpticaStaff } from '../common/optica-staff';
import { UserRole } from '../users/user.entity';
import {
  CancelDto,
  ConvertSaleDto,
  CreateSaleDto,
  DeliverSaleDto,
  ListSalesQueryDto,
  PaymentDto,
  UpdateSaleDto,
} from './dto/sale.dto';
import { SalesService } from './sales.service';

const SELLERS = [UserRole.Seller, UserRole.Cashier] as const;

@ApiTags('sales')
@Controller('sales')
export class SalesController {
  constructor(private readonly sales: SalesService) {}

  @OpticaStaff(...SELLERS)
  @Post()
  create(@CurrentUser() user: AuthUser, @Body() dto: CreateSaleDto) {
    return this.sales.create(user, dto);
  }

  @OpticaStaff()
  @Get()
  list(@CurrentUser() user: AuthUser, @Query() query: ListSalesQueryDto) {
    return this.sales.list(user, query);
  }

  @OpticaStaff()
  @Get(':id')
  get(@CurrentUser() user: AuthUser, @Param('id', ParseIntPipe) id: number) {
    return this.sales.detail(user, id);
  }

  @OpticaStaff()
  @Get(':id/ticket')
  ticket(@CurrentUser() user: AuthUser, @Param('id', ParseIntPipe) id: number) {
    return this.sales.ticket(user, id);
  }

  @OpticaStaff(...SELLERS)
  @Patch(':id')
  update(
    @CurrentUser() user: AuthUser,
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: UpdateSaleDto,
  ) {
    return this.sales.update(user, id, dto);
  }

  @OpticaStaff(...SELLERS)
  @Post(':id/convert')
  convert(
    @CurrentUser() user: AuthUser,
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: ConvertSaleDto,
  ) {
    return this.sales.convert(user, id, dto);
  }

  @OpticaStaff(...SELLERS)
  @Post(':id/payments')
  addPayment(
    @CurrentUser() user: AuthUser,
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: PaymentDto,
  ) {
    return this.sales.addPayment(user, id, dto);
  }

  @OpticaStaff(UserRole.Cashier)
  @Post(':id/payments/:paymentId/void')
  voidPayment(
    @CurrentUser() user: AuthUser,
    @Param('id', ParseIntPipe) id: number,
    @Param('paymentId', ParseIntPipe) paymentId: number,
  ) {
    return this.sales.voidPayment(user, id, paymentId);
  }

  @OpticaStaff(...SELLERS)
  @Post(':id/deliver')
  deliver(
    @CurrentUser() user: AuthUser,
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: DeliverSaleDto,
  ) {
    return this.sales.deliver(user, id, dto);
  }

  @OpticaStaff(UserRole.Owner)
  @Post(':id/cancel')
  cancel(
    @CurrentUser() user: AuthUser,
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: CancelDto,
  ) {
    return this.sales.cancel(user, id, dto.reason);
  }
}
