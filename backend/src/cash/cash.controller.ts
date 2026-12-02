import {
  Body,
  Controller,
  Get,
  Param,
  ParseIntPipe,
  Post,
  Query,
  Res,
} from '@nestjs/common';
import type { Response } from 'express';
import { ApiTags } from '@nestjs/swagger';
import type { AuthUser } from '../common/auth';
import { CurrentUser } from '../common/auth';
import { OpticaStaff } from '../common/optica-staff';
import { UserRole } from '../users/user.entity';
import { CashService } from './cash.service';
import {
  BranchQueryDto,
  CashMovementDto,
  CloseCashDto,
  ListSessionsQueryDto,
  OpenCashDto,
} from './dto/cash.dto';

const CASH_STAFF = [UserRole.Cashier, UserRole.Seller] as const;

@ApiTags('cash')
@OpticaStaff(...CASH_STAFF)
@Controller('cash')
export class CashController {
  constructor(private readonly cash: CashService) {}

  @Get('current')
  async current(
    @CurrentUser() user: AuthUser,
    @Query() query: BranchQueryDto,
    @Res() res: Response,
  ) {
    res.json(await this.cash.current(user, query.branchId));
  }

  @Post('open')
  open(@CurrentUser() user: AuthUser, @Body() dto: OpenCashDto) {
    return this.cash.open(user, dto);
  }

  @Post('movements')
  movement(@CurrentUser() user: AuthUser, @Body() dto: CashMovementDto) {
    return this.cash.addMovement(user, dto);
  }

  @Post('close')
  close(@CurrentUser() user: AuthUser, @Body() dto: CloseCashDto) {
    return this.cash.close(user, dto);
  }

  @Get('sessions')
  list(@CurrentUser() user: AuthUser, @Query() query: ListSessionsQueryDto) {
    return this.cash.list(user, query);
  }

  @Get('sessions/:id')
  get(@CurrentUser() user: AuthUser, @Param('id', ParseIntPipe) id: number) {
    return this.cash.get(user, id);
  }
}
