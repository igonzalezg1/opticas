import { Type } from 'class-transformer';
import {
  IsIn,
  IsInt,
  IsNumber,
  IsOptional,
  IsString,
  Max,
  MaxLength,
  Min,
  MinLength,
} from 'class-validator';
import { PageQueryDto } from '../../common/pagination';
import { LocalDate } from '../../sales/dto/query.dto';
import { CASH_MOVEMENT_TYPES } from '../cash-session.entity';
import type { CashMovementType } from '../cash-session.entity';

const MAX_AMOUNT = 9_999_999;

export class BranchQueryDto {
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  branchId?: number;
}

export class OpenCashDto {
  @IsOptional()
  @IsInt()
  @Min(1)
  branchId?: number;

  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0)
  @Max(MAX_AMOUNT)
  openingAmount: number;
}

export class CashMovementDto {
  @IsOptional()
  @IsInt()
  @Min(1)
  branchId?: number;

  @IsIn(CASH_MOVEMENT_TYPES)
  type: CashMovementType;

  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0.01)
  @Max(MAX_AMOUNT)
  amount: number;

  @IsString()
  @MinLength(2)
  @MaxLength(200)
  reason: string;
}

export class CloseCashDto {
  @IsOptional()
  @IsInt()
  @Min(1)
  branchId?: number;

  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0)
  @Max(MAX_AMOUNT)
  countedAmount: number;

  @IsOptional()
  @IsString()
  @MaxLength(200)
  notes?: string;
}

export class ListSessionsQueryDto extends PageQueryDto {
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  branchId?: number;

  @IsOptional()
  @LocalDate()
  from?: string;

  @IsOptional()
  @LocalDate()
  to?: string;
}
