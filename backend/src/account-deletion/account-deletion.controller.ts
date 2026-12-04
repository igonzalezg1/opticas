import { Body, Controller, HttpCode, Post, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import { IsString, MaxLength, MinLength } from 'class-validator';
import { CurrentUser, JwtAuthGuard } from '../common/auth';
import type { AuthUser } from '../common/auth';
import { AccountDeletionService } from './account-deletion.service';

export class DeleteAccountDto {
  @IsString()
  @MinLength(1)
  @MaxLength(72)
  password: string;
}

@ApiTags('users')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard)
@Controller('users/me')
export class AccountDeletionController {
  constructor(private readonly deletion: AccountDeletionService) {}

  @Throttle({ default: { limit: 5, ttl: 3_600_000 } })
  @Post('delete')
  @HttpCode(200)
  delete(@CurrentUser() user: AuthUser, @Body() dto: DeleteAccountDto) {
    return this.deletion.delete(user.id, dto.password);
  }
}
