import { Body, Controller, Get, Post, Query } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { CurrentUser } from '../common/auth';
import type { AuthUser } from '../common/auth';
import { OpticaStaff } from '../common/optica-staff';
import { UserRole } from '../users/user.entity';
import {
  LowStockQueryDto,
  MovementQueryDto,
  StockCountDto,
  StockEntryDto,
  StockExitDto,
  StockTransferDto,
} from './dto/stock.dto';
import { InventoryService } from './inventory.service';
import { ProductsService } from './products.service';

@ApiTags('inventory')
@Controller('inventory')
export class InventoryController {
  constructor(
    private readonly inventory: InventoryService,
    private readonly products: ProductsService,
  ) {}

  @OpticaStaff(UserRole.Seller)
  @Post('entries')
  enter(@CurrentUser() user: AuthUser, @Body() dto: StockEntryDto) {
    return this.inventory.enter(user, dto);
  }

  @OpticaStaff(UserRole.Seller)
  @Post('exits')
  exit(@CurrentUser() user: AuthUser, @Body() dto: StockExitDto) {
    return this.inventory.exit(user, dto);
  }

  @OpticaStaff(UserRole.Seller)
  @Post('counts')
  count(@CurrentUser() user: AuthUser, @Body() dto: StockCountDto) {
    return this.inventory.count(user, dto);
  }

  @OpticaStaff(UserRole.Seller)
  @Post('transfers')
  transfer(@CurrentUser() user: AuthUser, @Body() dto: StockTransferDto) {
    return this.inventory.transfer(user, dto);
  }

  @OpticaStaff()
  @Get('movements')
  movements(@CurrentUser() user: AuthUser, @Query() query: MovementQueryDto) {
    return this.inventory.listMovements(user, query);
  }

  @OpticaStaff()
  @Get('low-stock')
  async lowStock(
    @CurrentUser() user: AuthUser,
    @Query() query: LowStockQueryDto,
  ) {
    const page = await this.products.list(user, {
      branchId: query.branchId,
      lowStock: true,
      limit: 100,
    });
    return page.items;
  }
}
