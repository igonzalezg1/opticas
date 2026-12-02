import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  Post,
  Query,
} from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import type { AuthUser } from '../common/auth';
import { CurrentUser } from '../common/auth';
import { CustomerOnly, customerOf } from '../common/customer-only';
import {
  CreateReservationDto,
  MessagesQueryDto,
  PickupAvailabilityQueryDto,
  SchedulePickupDto,
  SendMessageDto,
} from './dto/portal.dto';
import { ReservationMessagesService } from './reservation-messages.service';
import { ReservationPickupsService } from './reservation-pickups.service';
import { ReservationsService } from './reservations.service';

const writes = (limit: number) => Throttle({ default: { limit, ttl: 60_000 } });

/** Lo que el cliente con cuenta hace con sus apartados. */
@ApiTags('portal')
@CustomerOnly()
@Controller('portal/reservations')
export class PortalReservationsController {
  constructor(
    private readonly reservations: ReservationsService,
    private readonly messages: ReservationMessagesService,
    private readonly pickups: ReservationPickupsService,
  ) {}

  @writes(10)
  @Post()
  reserve(@CurrentUser() user: AuthUser, @Body() dto: CreateReservationDto) {
    return this.reservations.create(customerOf(user), dto);
  }

  @Get()
  list(@CurrentUser() user: AuthUser) {
    return this.reservations.ofCustomer(customerOf(user));
  }

  @Get(':code')
  detail(@CurrentUser() user: AuthUser, @Param('code') code: string) {
    return this.reservations.statusOf(customerOf(user), code);
  }

  @writes(10)
  @Post(':code/cancel')
  @HttpCode(HttpStatus.OK)
  cancel(@CurrentUser() user: AuthUser, @Param('code') code: string) {
    return this.reservations.cancel(customerOf(user), code);
  }

  @Get(':code/messages')
  messagesOf(
    @CurrentUser() user: AuthUser,
    @Param('code') code: string,
    @Query() query: MessagesQueryDto,
  ) {
    return this.messages.listForCustomer(customerOf(user), code, query.after);
  }

  @writes(30)
  @Post(':code/messages')
  send(
    @CurrentUser() user: AuthUser,
    @Param('code') code: string,
    @Body() dto: SendMessageDto,
  ) {
    return this.messages.sendAsCustomer(customerOf(user), code, dto.body);
  }

  @Get(':code/availability')
  availability(
    @CurrentUser() user: AuthUser,
    @Param('code') code: string,
    @Query() query: PickupAvailabilityQueryDto,
  ) {
    return this.pickups.availability(customerOf(user), code, query.date);
  }

  @writes(20)
  @Post(':code/appointment')
  schedule(
    @CurrentUser() user: AuthUser,
    @Param('code') code: string,
    @Body() dto: SchedulePickupDto,
  ) {
    return this.pickups.schedule(customerOf(user), code, dto.startsAt);
  }

  @writes(20)
  @Delete(':code/appointment')
  @HttpCode(HttpStatus.NO_CONTENT)
  cancelAppointment(
    @CurrentUser() user: AuthUser,
    @Param('code') code: string,
  ) {
    return this.pickups.cancel(customerOf(user), code);
  }
}
