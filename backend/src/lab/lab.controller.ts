import {
  Body,
  Controller,
  Get,
  Param,
  ParseIntPipe,
  Patch,
  Post,
  Query,
} from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import type { AuthUser } from '../common/auth';
import { CurrentUser } from '../common/auth';
import { OpticaStaff } from '../common/optica-staff';
import { UserRole } from '../users/user.entity';
import {
  CreateLabOrderDto,
  LabBoardQueryDto,
  LabStatusDto,
  ListLabOrdersQueryDto,
  UpdateLabOrderDto,
} from './dto/lab.dto';
import { LabService } from './lab.service';

const LAB_WORKERS = [
  UserRole.Lab,
  UserRole.Seller,
  UserRole.Optometrist,
] as const;

@ApiTags('lab')
@Controller('lab-orders')
export class LabController {
  constructor(private readonly lab: LabService) {}

  @OpticaStaff()
  @Get()
  list(@CurrentUser() user: AuthUser, @Query() query: ListLabOrdersQueryDto) {
    return this.lab.list(user, query);
  }

  @OpticaStaff()
  @Get('board')
  board(@CurrentUser() user: AuthUser, @Query() query: LabBoardQueryDto) {
    return this.lab.board(user, query);
  }

  @OpticaStaff()
  @Get(':id')
  get(@CurrentUser() user: AuthUser, @Param('id', ParseIntPipe) id: number) {
    return this.lab.get(user, id);
  }

  @OpticaStaff(...LAB_WORKERS)
  @Post()
  create(@CurrentUser() user: AuthUser, @Body() dto: CreateLabOrderDto) {
    return this.lab.createManual(user, dto);
  }

  @OpticaStaff(...LAB_WORKERS)
  @Patch(':id')
  update(
    @CurrentUser() user: AuthUser,
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: UpdateLabOrderDto,
  ) {
    return this.lab.update(user, id, dto);
  }

  @OpticaStaff(...LAB_WORKERS)
  @Post(':id/status')
  status(
    @CurrentUser() user: AuthUser,
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: LabStatusDto,
  ) {
    return this.lab.changeStatus(user, id, dto);
  }
}
