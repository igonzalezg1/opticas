import {
  Body,
  Controller,
  Get,
  Param,
  ParseIntPipe,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import type { AuthUser } from '../common/auth';
import { CurrentUser } from '../common/auth';
import { OpticaStaff } from '../common/optica-staff';
import { UserRole } from '../users/user.entity';
import {
  CancelInvoiceDto,
  CreateInvoiceDto,
  ListInvoicesQueryDto,
} from './dto/invoice.dto';
import { InvoicesService } from './invoices.service';
import { InvoicingEnabledGuard } from './invoicing-enabled.guard';

@ApiTags('invoices')
@UseGuards(InvoicingEnabledGuard)
@OpticaStaff(UserRole.Cashier)
@Controller('invoices')
export class InvoicesController {
  constructor(private readonly invoices: InvoicesService) {}

  @Get('catalogs')
  catalogs() {
    return this.invoices.catalogs();
  }

  @Post()
  create(@CurrentUser() user: AuthUser, @Body() dto: CreateInvoiceDto) {
    return this.invoices.create(user, dto);
  }

  @Get()
  list(@CurrentUser() user: AuthUser, @Query() query: ListInvoicesQueryDto) {
    return this.invoices.list(user, query);
  }

  @Get(':id')
  get(@CurrentUser() user: AuthUser, @Param('id', ParseIntPipe) id: number) {
    return this.invoices.get(user, id);
  }

  @Post(':id/cancel')
  cancel(
    @CurrentUser() user: AuthUser,
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: CancelInvoiceDto,
  ) {
    return this.invoices.cancel(user, id, dto.reason);
  }
}
