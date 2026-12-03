import {
  Body,
  Controller,
  Get,
  NotFoundException,
  Param,
  ParseIntPipe,
  Patch,
  Post,
} from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import type { AuthUser } from '../common/auth';
import { CurrentUser } from '../common/auth';
import { MEXICO_STATES } from '../common/mexico';
import { opticaOf, OpticaStaff } from '../common/optica-staff';
import { findPostalCode } from '../common/postal-codes';
import { UserRole } from '../users/user.entity';
import { BranchesService } from './branches.service';
import { CreateBranchDto, UpdateBranchDto } from './dto/branch.dto';

@ApiTags('branches')
@Controller('branches')
export class BranchesController {
  constructor(private readonly branches: BranchesService) {}

  @OpticaStaff()
  @Get()
  list(@CurrentUser() user: AuthUser) {
    return this.branches.list(opticaOf(user));
  }

  @OpticaStaff(UserRole.Owner)
  @Post()
  create(@CurrentUser() user: AuthUser, @Body() dto: CreateBranchDto) {
    return this.branches.create(opticaOf(user), dto);
  }

  @OpticaStaff(UserRole.Owner)
  @Patch(':id')
  update(
    @CurrentUser() user: AuthUser,
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: UpdateBranchDto,
  ) {
    return this.branches.update(opticaOf(user), id, dto);
  }
}

/** Catálogos de alcance nacional que usan los formularios de la web y la app. */
@ApiTags('catalogs')
@Controller('catalogs')
export class CatalogsController {
  @Get('states')
  states() {
    return MEXICO_STATES;
  }

  @Get('postal-codes/:postalCode')
  postalCode(@Param('postalCode') postalCode: string) {
    const found = findPostalCode(postalCode);
    if (!found) throw new NotFoundException('No encontramos ese código postal');
    return found;
  }
}
