import {
  Body,
  Controller,
  Get,
  Param,
  ParseIntPipe,
  Post,
  Query,
} from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import {
  CreateLeadDto,
  GlobalCatalogQueryDto,
  OpticaCatalogQueryDto,
  OpticaDirectoryQueryDto,
} from './dto/public.dto';
import { LeadsService } from './leads.service';
import { PublicCatalogCache } from './public-catalog.cache';
import { PublicCatalogService } from './public-catalog.service';

const writes = (limit: number) => Throttle({ default: { limit, ttl: 60_000 } });

@ApiTags('portal')
@Controller('public')
export class PublicController {
  constructor(
    private readonly catalog: PublicCatalogService,
    private readonly cache: PublicCatalogCache,
    private readonly leads: LeadsService,
  ) {}

  @Get('opticas')
  opticas(@Query() query: OpticaDirectoryQueryDto) {
    return this.cache.remember('directory', query, () =>
      this.catalog.directory(query),
    );
  }

  @Get('locations')
  locations() {
    return this.cache.remember('locations', null, () =>
      this.catalog.locations(),
    );
  }

  @Get('opticas/:slug')
  optica(@Param('slug') slug: string) {
    return this.cache.remember('profile', slug, () =>
      this.catalog.profile(slug),
    );
  }

  @Get('opticas/:slug/products')
  opticaProducts(
    @Param('slug') slug: string,
    @Query() query: OpticaCatalogQueryDto,
  ) {
    return this.cache.remember('opticaProducts', [slug, query], () =>
      this.catalog.opticaProducts(slug, query),
    );
  }

  @Get('opticas/:slug/brands')
  brands(@Param('slug') slug: string) {
    return this.cache.remember('brands', slug, () => this.catalog.brands(slug));
  }

  @Get('products')
  search(@Query() query: GlobalCatalogQueryDto) {
    return this.cache.remember('search', query, () =>
      this.catalog.search(query),
    );
  }

  @Get('products/:id')
  product(@Param('id', ParseIntPipe) id: number) {
    return this.cache.remember('product', id, () => this.catalog.product(id));
  }

  @writes(5)
  @Post('leads')
  lead(@Body() dto: CreateLeadDto) {
    return this.leads.create(dto);
  }
}
