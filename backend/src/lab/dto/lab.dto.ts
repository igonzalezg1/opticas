import { Type } from 'class-transformer';
import {
  IsBoolean,
  IsIn,
  IsInt,
  IsOptional,
  IsString,
  MaxLength,
  Min,
  ValidateNested,
} from 'class-validator';
import { PageQueryDto } from '../../common/pagination';
import { LensDetailDto, PrescriptionDto } from '../../sales/dto/clinical.dto';
import { LocalDate, QueryBoolean } from '../../sales/dto/query.dto';
import { LAB_ORDER_STATUSES } from '../lab-order.entity';
import type { LabOrderStatus } from '../lab-order.entity';

export class CreateLabOrderDto {
  @IsInt()
  @Min(1)
  saleId: number;

  @IsOptional()
  @IsString()
  @MaxLength(120)
  labName?: string;

  @IsOptional()
  @LocalDate()
  promisedOn?: string;

  @IsOptional()
  @IsString()
  @MaxLength(200)
  frameDescription?: string;

  @IsOptional()
  @IsString()
  @MaxLength(1000)
  notes?: string;

  @IsOptional()
  @ValidateNested()
  @Type(() => LensDetailDto)
  lensDetail?: LensDetailDto;

  @IsOptional()
  @ValidateNested()
  @Type(() => PrescriptionDto)
  prescription?: PrescriptionDto;
}

export class UpdateLabOrderDto {
  @IsOptional()
  @IsString()
  @MaxLength(120)
  labName?: string | null;

  @IsOptional()
  @LocalDate()
  promisedOn?: string | null;

  @IsOptional()
  @IsString()
  @MaxLength(200)
  frameDescription?: string | null;

  @IsOptional()
  @IsString()
  @MaxLength(1000)
  notes?: string | null;

  @IsOptional()
  @ValidateNested()
  @Type(() => LensDetailDto)
  lensDetail?: LensDetailDto;
}

export class LabStatusDto {
  @IsIn(LAB_ORDER_STATUSES)
  status: LabOrderStatus;

  @IsOptional()
  @IsString()
  @MaxLength(300)
  note?: string;
}

export class ListLabOrdersQueryDto extends PageQueryDto {
  @IsOptional()
  @IsIn(LAB_ORDER_STATUSES)
  status?: LabOrderStatus;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  branchId?: number;

  @IsOptional()
  @QueryBoolean()
  @IsBoolean()
  late?: boolean;
}

export class LabBoardQueryDto {
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  branchId?: number;
}
