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
import { CurrentUser } from '../common/auth';
import type { AuthUser } from '../common/auth';
import { OpticaStaff } from '../common/optica-staff';
import { UserRole } from '../users/user.entity';
import {
  CreateProductDto,
  ProductDetailQueryDto,
  ProductListQueryDto,
  ProductLookupQueryDto,
  UpdateProductDto,
} from './dto/product.dto';
import { ProductsService } from './products.service';

@ApiTags('inventory')
@Controller('products')
export class ProductsController {
  constructor(private readonly products: ProductsService) {}

  @OpticaStaff()
  @Get()
  list(@CurrentUser() user: AuthUser, @Query() query: ProductListQueryDto) {
    return this.products.list(user, query);
  }

  @OpticaStaff()
  @Get('lookup')
  lookup(@CurrentUser() user: AuthUser, @Query() query: ProductLookupQueryDto) {
    return this.products.lookup(user, query.code, query.branchId);
  }

  @OpticaStaff()
  @Get(':id')
  detail(
    @CurrentUser() user: AuthUser,
    @Param('id', ParseIntPipe) id: number,
    @Query() query: ProductDetailQueryDto,
  ) {
    return this.products.detail(user, id, query.branchId);
  }

  @OpticaStaff(UserRole.Seller)
  @Post()
  create(@CurrentUser() user: AuthUser, @Body() dto: CreateProductDto) {
    return this.products.create(user, dto);
  }

  @OpticaStaff(UserRole.Seller)
  @Patch(':id')
  update(
    @CurrentUser() user: AuthUser,
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: UpdateProductDto,
  ) {
    return this.products.update(user, id, dto);
  }
}
