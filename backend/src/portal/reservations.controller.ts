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
} from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import { CurrentUser } from '../common/auth';
import type { AuthUser } from '../common/auth';
import { OpticaStaff } from '../common/optica-staff';
import { UserRole } from '../users/user.entity';
import { MessagesQueryDto, SendMessageDto } from './dto/portal.dto';
import {
  ExtendReservationDto,
  LeadListQueryDto,
  RejectReservationDto,
  ReservationListQueryDto,
  UpdateLeadDto,
} from './dto/staff.dto';
import { LeadsService } from './leads.service';
import { ReservationMessagesService } from './reservation-messages.service';
import { ReservationsService } from './reservations.service';

@ApiTags('portal')
@Controller('reservations')
export class ReservationsController {
  constructor(
    private readonly reservations: ReservationsService,
    private readonly messages: ReservationMessagesService,
  ) {}

  @OpticaStaff()
  @Get()
  list(@CurrentUser() user: AuthUser, @Query() query: ReservationListQueryDto) {
    return this.reservations.list(user, query);
  }

  @OpticaStaff()
  @Get('summary')
  summary(@CurrentUser() user: AuthUser) {
    return this.reservations.summary(user);
  }

  @OpticaStaff()
  @Get(':id')
  detail(@CurrentUser() user: AuthUser, @Param('id', ParseIntPipe) id: number) {
    return this.reservations.detail(user, id);
  }

  @OpticaStaff()
  @Get(':id/messages')
  messagesOf(
    @CurrentUser() user: AuthUser,
    @Param('id', ParseIntPipe) id: number,
    @Query() query: MessagesQueryDto,
  ) {
    return this.messages.listForStaff(user, id, query.after);
  }

  @OpticaStaff(UserRole.Seller)
  @Throttle({ default: { limit: 30, ttl: 60_000 } })
  @Post(':id/messages')
  send(
    @CurrentUser() user: AuthUser,
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: SendMessageDto,
  ) {
    return this.messages.sendAsStaff(user, id, dto.body);
  }

  @OpticaStaff(UserRole.Seller)
  @Post(':id/confirm')
  @HttpCode(HttpStatus.OK)
  confirm(
    @CurrentUser() user: AuthUser,
    @Param('id', ParseIntPipe) id: number,
  ) {
    return this.reservations.confirm(user, id);
  }

  @OpticaStaff(UserRole.Seller)
  @Post(':id/reject')
  @HttpCode(HttpStatus.OK)
  reject(
    @CurrentUser() user: AuthUser,
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: RejectReservationDto,
  ) {
    return this.reservations.reject(user, id, dto);
  }

  @OpticaStaff(UserRole.Seller)
  @Post(':id/extend')
  @HttpCode(HttpStatus.OK)
  extend(
    @CurrentUser() user: AuthUser,
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: ExtendReservationDto,
  ) {
    return this.reservations.extend(user, id, dto);
  }
}

@ApiTags('portal')
@Controller('leads')
export class LeadsController {
  constructor(private readonly leads: LeadsService) {}

  @OpticaStaff()
  @Get()
  list(@CurrentUser() user: AuthUser, @Query() query: LeadListQueryDto) {
    return this.leads.list(user, query);
  }

  @OpticaStaff(UserRole.Seller)
  @Patch(':id')
  update(
    @CurrentUser() user: AuthUser,
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: UpdateLeadDto,
  ) {
    return this.leads.update(user, id, dto);
  }
}
