import { Controller, Get, Query } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import type { AuthUser } from '../common/auth';
import { CurrentUser } from '../common/auth';
import { OpticaStaff } from '../common/optica-staff';
import { DashboardQueryDto } from './dashboard.dto';
import { DashboardService } from './dashboard.service';

@ApiTags('dashboard')
@Controller('dashboard')
export class DashboardController {
  constructor(private readonly dashboard: DashboardService) {}

  @OpticaStaff()
  @Get()
  overview(@CurrentUser() user: AuthUser, @Query() query: DashboardQueryDto) {
    return this.dashboard.overview(user, query.branchId);
  }
}
