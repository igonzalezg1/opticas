import {
  Body,
  Controller,
  Get,
  HttpCode,
  Param,
  ParseIntPipe,
  Post,
  Query,
} from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import type { AuthUser } from '../common/auth';
import { CurrentUser } from '../common/auth';
import { OpticaStaff } from '../common/optica-staff';
import {
  CreateFollowUpDto,
  FollowUpDoneDto,
  ListFollowUpsQueryDto,
  SnoozeFollowUpDto,
} from './dto/follow-up.dto';
import { FollowUpsService } from './follow-ups.service';

@ApiTags('crm')
@Controller('follow-ups')
export class FollowUpsController {
  constructor(private readonly followUps: FollowUpsService) {}

  @OpticaStaff()
  @Get()
  list(@CurrentUser() user: AuthUser, @Query() query: ListFollowUpsQueryDto) {
    return this.followUps.list(user, query);
  }

  @OpticaStaff()
  @Post()
  create(@CurrentUser() user: AuthUser, @Body() dto: CreateFollowUpDto) {
    return this.followUps.create(user, dto);
  }

  @OpticaStaff()
  @Post(':id/done')
  @HttpCode(200)
  done(
    @CurrentUser() user: AuthUser,
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: FollowUpDoneDto,
  ) {
    return this.followUps.done(user, id, dto);
  }

  @OpticaStaff()
  @Post(':id/dismiss')
  @HttpCode(200)
  dismiss(
    @CurrentUser() user: AuthUser,
    @Param('id', ParseIntPipe) id: number,
  ) {
    return this.followUps.dismiss(user, id);
  }

  @OpticaStaff()
  @Post(':id/snooze')
  @HttpCode(200)
  snooze(
    @CurrentUser() user: AuthUser,
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: SnoozeFollowUpDto,
  ) {
    return this.followUps.snooze(user, id, dto);
  }
}
