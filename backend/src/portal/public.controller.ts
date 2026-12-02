import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  ParseIntPipe,
  Post,
  Query,
} from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import {
  CancelReservationDto,
  CreateLeadDto,
  CreateReservationDto,
  GlobalCatalogQueryDto,
  OpticaCatalogQueryDto,
  OpticaDirectoryQueryDto,
  PhoneRequestDto,
  PhoneVerifyDto,
  ReservationLookupQueryDto,
  ReservationsOfPhoneQueryDto,
} from './dto/public.dto';
import { LeadsService } from './leads.service';
import { PhoneVerificationService } from './phone-verification.service';
import { PublicCatalogService } from './public-catalog.service';
import { ReservationsService } from './reservations.service';

const writes = (limit: number) => Throttle({ default: { limit, ttl: 60_000 } });

@ApiTags('portal')
@Controller('public')
export class PublicController {
  constructor(
    private readonly catalog: PublicCatalogService,
    private readonly phones: PhoneVerificationService,
    private readonly reservations: ReservationsService,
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
  @Post('phone/request')
  @HttpCode(HttpStatus.OK)
  requestCode(@Body() dto: PhoneRequestDto) {
    return this.phones.request(dto.phone);
  }

  @writes(10)
  @Post('phone/verify')
  @HttpCode(HttpStatus.OK)
  verifyCode(@Body() dto: PhoneVerifyDto) {
    return this.phones.verify(dto.phone, dto.code);
  }

  @writes(10)
  @Post('reservations')
  reserve(@Body() dto: CreateReservationDto) {
    return this.reservations.create(dto);
  }

  @Get('reservations')
  myReservations(@Query() query: ReservationsOfPhoneQueryDto) {
    return this.reservations.ofPhone(query.phoneToken);
  }

  @writes(30)
  @Get('reservations/:code')
  reservation(
    @Param('code') code: string,
    @Query() query: ReservationLookupQueryDto,
  ) {
    return this.reservations.status(code, query.phone);
  }

  @writes(10)
  @Post('reservations/:code/cancel')
  @HttpCode(HttpStatus.OK)
  cancel(@Param('code') code: string, @Body() dto: CancelReservationDto) {
    return this.reservations.cancel(code, dto.phone);
  }

  @writes(5)
  @Post('leads')
  lead(@Body() dto: CreateLeadDto) {
    return this.leads.create(dto);
  }
}
