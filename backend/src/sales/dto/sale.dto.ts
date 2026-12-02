import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayMinSize,
  IsArray,
  IsBoolean,
  IsIn,
  IsInt,
  IsNumber,
  IsOptional,
  IsString,
  IsUUID,
  Max,
  MaxLength,
  Min,
  MinLength,
  ValidateNested,
} from 'class-validator';
import { PageQueryDto } from '../../common/pagination';
import { PRODUCT_KINDS } from '../../inventory/product.entity';
import type { ProductKind } from '../../inventory/product.entity';
import { PAYMENT_METHODS, SALE_STATUSES } from '../sale.entity';
import type { PaymentMethod, SaleStatus } from '../sale.entity';
import { LensDetailDto, PrescriptionDto } from './clinical.dto';
import { LocalDate, QueryBoolean } from './query.dto';

const MAX_AMOUNT = 9_999_999;

export class SaleItemDto {
  @IsOptional()
  @IsInt()
  @Min(1)
  productId?: number;

  @IsOptional()
  @IsIn(PRODUCT_KINDS)
  kind?: ProductKind;

  @IsOptional()
  @IsString()
  @MinLength(1)
  @MaxLength(200)
  description?: string;

  @IsInt()
  @Min(1)
  @Max(1000)
  quantity: number;

  @IsOptional()
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0)
  @Max(MAX_AMOUNT)
  unitPrice?: number;

  @IsOptional()
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0)
  @Max(MAX_AMOUNT)
  discount?: number;

  @IsOptional()
  @ValidateNested()
  @Type(() => LensDetailDto)
  lensDetail?: LensDetailDto;

  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(120)
  warrantyMonths?: number;
}

export class PaymentDto {
  @IsIn(PAYMENT_METHODS)
  method: PaymentMethod;

  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0.01)
  @Max(MAX_AMOUNT)
  amount: number;

  @IsOptional()
  @IsString()
  @MaxLength(120)
  reference?: string;
}

export class LabOrderInputDto {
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
}

class SaleBodyDto {
  @IsOptional()
  @IsInt()
  @Min(1)
  patientId?: number;

  @IsOptional()
  @IsInt()
  @Min(1)
  examId?: number;

  @IsOptional()
  @ValidateNested()
  @Type(() => PrescriptionDto)
  prescription?: PrescriptionDto;

  /** Archivo de `POST /files`: la receta firmada. Obligatorio con una receta capturada a mano. */
  @IsOptional()
  @IsUUID()
  prescriptionFileId?: string | null;

  @IsOptional()
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0)
  @Max(MAX_AMOUNT)
  discount?: number;

  @IsOptional()
  @IsString()
  @MaxLength(1000)
  notes?: string;
}

export class CreateSaleDto extends SaleBodyDto {
  @IsOptional()
  @IsInt()
  @Min(1)
  branchId?: number;

  @IsIn(['quote', 'sale'])
  status: 'quote' | 'sale';

  @IsOptional()
  @IsInt()
  @Min(1)
  sellerId?: number;

  @IsOptional()
  @IsInt()
  @Min(1)
  reservationId?: number;

  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(50)
  @ValidateNested({ each: true })
  @Type(() => SaleItemDto)
  items: SaleItemDto[];

  @IsOptional()
  @IsArray()
  @ArrayMaxSize(10)
  @ValidateNested({ each: true })
  @Type(() => PaymentDto)
  payments?: PaymentDto[];

  @IsOptional()
  @ValidateNested()
  @Type(() => LabOrderInputDto)
  labOrder?: LabOrderInputDto;
}

export class UpdateSaleDto extends SaleBodyDto {
  @IsOptional()
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(50)
  @ValidateNested({ each: true })
  @Type(() => SaleItemDto)
  items?: SaleItemDto[];
}

export class ConvertSaleDto {
  @IsOptional()
  @IsUUID()
  prescriptionFileId?: string;

  @IsOptional()
  @IsArray()
  @ArrayMaxSize(10)
  @ValidateNested({ each: true })
  @Type(() => PaymentDto)
  payments?: PaymentDto[];

  @IsOptional()
  @ValidateNested()
  @Type(() => LabOrderInputDto)
  labOrder?: LabOrderInputDto;
}

export class DeliverSaleDto {
  @IsOptional()
  @IsBoolean()
  force?: boolean;
}

export class CancelDto {
  @IsString()
  @MinLength(3)
  @MaxLength(200)
  reason: string;
}

export class ListSalesQueryDto extends PageQueryDto {
  @IsOptional()
  @IsIn(SALE_STATUSES)
  status?: SaleStatus;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  branchId?: number;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  patientId?: number;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  sellerId?: number;

  @IsOptional()
  @LocalDate()
  from?: string;

  @IsOptional()
  @LocalDate()
  to?: string;

  @IsOptional()
  @QueryBoolean()
  @IsBoolean()
  withBalance?: boolean;
}
