import { Type } from 'class-transformer';
import {
  IsIn,
  IsInt,
  IsOptional,
  IsString,
  Matches,
  Max,
  MaxLength,
  Min,
  MinLength,
} from 'class-validator';
import { PageQueryDto } from '../../common/pagination';
import { STOCK_MOVEMENT_TYPES, type StockMovementType } from '../stock.entity';

const DAY = /^\d{4}-\d{2}-\d{2}$/;

export class StockEntryDto {
  @IsInt()
  productId: number;

  @IsOptional()
  @IsInt()
  branchId?: number;

  @IsInt()
  @Min(1)
  @Max(1_000_000)
  quantity: number;

  @IsOptional()
  @IsString()
  @MaxLength(200)
  note?: string;
}

export class StockExitDto {
  @IsInt()
  productId: number;

  @IsOptional()
  @IsInt()
  branchId?: number;

  @IsInt()
  @Min(1)
  @Max(1_000_000)
  quantity: number;

  @IsString()
  @MinLength(3)
  @MaxLength(200)
  note: string;
}

export class StockCountDto {
  @IsInt()
  productId: number;

  @IsOptional()
  @IsInt()
  branchId?: number;

  @IsInt()
  @Min(0)
  @Max(1_000_000)
  quantity: number;

  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(1_000_000)
  minQuantity?: number;

  @IsOptional()
  @IsString()
  @MaxLength(200)
  note?: string;
}

export class StockTransferDto {
  @IsInt()
  productId: number;

  @IsInt()
  fromBranchId: number;

  @IsInt()
  toBranchId: number;

  @IsInt()
  @Min(1)
  @Max(1_000_000)
  quantity: number;

  @IsOptional()
  @IsString()
  @MaxLength(200)
  note?: string;
}

export class MovementQueryDto extends PageQueryDto {
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  productId?: number;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  branchId?: number;

  @IsOptional()
  @IsIn(STOCK_MOVEMENT_TYPES)
  type?: StockMovementType;

  @IsOptional()
  @Matches(DAY)
  from?: string;

  @IsOptional()
  @Matches(DAY)
  to?: string;
}

export class LowStockQueryDto {
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  branchId?: number;
}
