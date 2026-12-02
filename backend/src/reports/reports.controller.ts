import { Controller, Get, Query } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import type { AuthUser } from '../common/auth';
import { CurrentUser } from '../common/auth';
import { OpticaStaff } from '../common/optica-staff';
import { UserRole } from '../users/user.entity';
import {
  InventoryReportQueryDto,
  ProductsReportQueryDto,
  ReportRangeQueryDto,
  SalesReportQueryDto,
} from './dto/reports.dto';
import { ReportsService } from './reports.service';

@ApiTags('reports')
@Controller('reports')
export class ReportsController {
  constructor(private readonly reports: ReportsService) {}

  @OpticaStaff(UserRole.Owner)
  @Get('sales')
  sales(@CurrentUser() user: AuthUser, @Query() query: SalesReportQueryDto) {
    return this.reports.salesReport(user, query);
  }

  @OpticaStaff(UserRole.Owner)
  @Get('products')
  products(
    @CurrentUser() user: AuthUser,
    @Query() query: ProductsReportQueryDto,
  ) {
    return this.reports.productsReport(user, query);
  }

  @OpticaStaff(UserRole.Seller)
  @Get('commissions')
  commissions(
    @CurrentUser() user: AuthUser,
    @Query() query: ReportRangeQueryDto,
  ) {
    return this.reports.commissions(user, query);
  }

  @OpticaStaff(UserRole.Owner)
  @Get('receivables')
  receivables(
    @CurrentUser() user: AuthUser,
    @Query() query: ReportRangeQueryDto,
  ) {
    return this.reports.receivables(user, query);
  }

  @OpticaStaff(UserRole.Owner)
  @Get('lab')
  lab(@CurrentUser() user: AuthUser, @Query() query: ReportRangeQueryDto) {
    return this.reports.lab(user, query);
  }

  @OpticaStaff(UserRole.Owner)
  @Get('reservations')
  reservations(
    @CurrentUser() user: AuthUser,
    @Query() query: ReportRangeQueryDto,
  ) {
    return this.reports.reservationsReport(user, query);
  }

  @OpticaStaff(UserRole.Owner)
  @Get('inventory')
  inventory(
    @CurrentUser() user: AuthUser,
    @Query() query: InventoryReportQueryDto,
  ) {
    return this.reports.inventory(user, query);
  }
}
