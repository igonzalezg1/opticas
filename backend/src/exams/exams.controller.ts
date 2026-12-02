import {
  Body,
  Controller,
  Get,
  Param,
  ParseIntPipe,
  Patch,
  Post,
} from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import type { AuthUser } from '../common/auth';
import { CurrentUser } from '../common/auth';
import { OpticaStaff } from '../common/optica-staff';
import { UserRole } from '../users/user.entity';
import { CreateExamDto, UpdateExamDto } from './dto/exam.dto';
import { ExamsService } from './exams.service';

@ApiTags('exams')
@Controller()
export class ExamsController {
  constructor(private readonly exams: ExamsService) {}

  @OpticaStaff(UserRole.Optometrist)
  @Post('exams')
  create(@CurrentUser() user: AuthUser, @Body() dto: CreateExamDto) {
    return this.exams.create(user, dto);
  }

  @OpticaStaff()
  @Get('patients/:id/exams')
  listForPatient(
    @CurrentUser() user: AuthUser,
    @Param('id', ParseIntPipe) id: number,
  ) {
    return this.exams.listForPatient(user, id);
  }

  @OpticaStaff()
  @Get('exams/:id')
  detail(@CurrentUser() user: AuthUser, @Param('id', ParseIntPipe) id: number) {
    return this.exams.detail(user, id);
  }

  @OpticaStaff()
  @Get('exams/:id/print')
  print(@CurrentUser() user: AuthUser, @Param('id', ParseIntPipe) id: number) {
    return this.exams.print(user, id);
  }

  @OpticaStaff(UserRole.Optometrist)
  @Patch('exams/:id')
  update(
    @CurrentUser() user: AuthUser,
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: UpdateExamDto,
  ) {
    return this.exams.update(user, id, dto);
  }
}
