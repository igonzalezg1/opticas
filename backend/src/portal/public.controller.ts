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
import { PublicCatalogService } from './public-catalog.service';

const writes = (limit: number) => Throttle({ default: { limit, ttl: 60_000 } });

@ApiTags('portal')
@Controller('public')
export class PublicController {
  constructor(
    private readonly catalog: PublicCatalogService,
    private readonly leads: LeadsService,
  ) {}

  @Get('opticas')
  opticas(@Query() query: OpticaDirectoryQueryDto) {
    return this.catalog.directory(query);
  }

  @Get('locations')
  locations() {
    return this.catalog.locations();
  }

  @Get('opticas/:slug')
  optica(@Param('slug') slug: string) {
    return this.catalog.profile(slug);
  }

  @Get('opticas/:slug/products')
  opticaProducts(
    @Param('slug') slug: string,
    @Query() query: OpticaCatalogQueryDto,
  ) {
    return this.catalog.opticaProducts(slug, query);
  }

  @Get('opticas/:slug/brands')
  brands(@Param('slug') slug: string) {
    return this.catalog.brands(slug);
  }

  @Get('products')
  search(@Query() query: GlobalCatalogQueryDto) {
    return this.catalog.search(query);
  }

  @Get('products/:id')
  product(@Param('id', ParseIntPipe) id: number) {
    return this.catalog.product(id);
  }

  @writes(5)
  @Post('leads')
  lead(@Body() dto: CreateLeadDto) {
    return this.leads.create(dto);
  }
}
