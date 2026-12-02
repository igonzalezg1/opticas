import { Controller, HttpCode, HttpStatus, Post } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import { CurrentUser } from '../common/auth';
import type { AuthUser } from '../common/auth';
import { AnySession } from '../common/any-session';
import { RealtimeTicketsService } from './realtime-tickets.service';

@ApiTags('realtime')
@AnySession()
@Controller('realtime')
export class RealtimeController {
  constructor(private readonly tickets: RealtimeTicketsService) {}

  @Throttle({ default: { limit: 30, ttl: 60_000 } })
  @Post('ticket')
  @HttpCode(HttpStatus.OK)
  ticket(@CurrentUser() user: AuthUser) {
    return this.tickets.issue(user.id);
  }
}
