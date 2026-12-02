import { Controller, Get, Query } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import type { AuthUser } from '../common/auth';
import { CurrentUser } from '../common/auth';
import { OpticaStaff } from '../common/optica-staff';
import { CrmService } from './crm.service';
import { BirthdaysQueryDto, CrmQueryDto } from './dto/follow-up.dto';

@ApiTags('crm')
@Controller('crm')
export class CrmController {
  constructor(private readonly crm: CrmService) {}

  @OpticaStaff()
  @Get('birthdays')
  birthdays(@CurrentUser() user: AuthUser, @Query() query: BirthdaysQueryDto) {
    return this.crm.birthdays(user, query.branchId, query.days ?? 7);
  }

  @OpticaStaff()
  @Get('summary')
  summary(@CurrentUser() user: AuthUser, @Query() query: CrmQueryDto) {
    return this.crm.summary(user, query.branchId);
  }
}
