import { PartialType } from '@nestjs/swagger';
import { Transform, Type } from 'class-transformer';
import {
  ArrayMaxSize,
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
import {
  PRODUCT_GENDERS,
  PRODUCT_KINDS,
  type ProductGender,
  type ProductKind,
} from '../product.entity';

const toBoolean = ({ value }: { value: unknown }) =>
  value === 'true' || value === true
    ? true
    : value === 'false' || value === false
      ? false
      : value;

export class InitialStockDto {
  @IsOptional()
  @Type(() => Number)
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
}

export class ProductFieldsDto {
  @IsIn(PRODUCT_KINDS)
  kind: ProductKind;

  @IsString()
  @MinLength(2)
  @MaxLength(160)
  name: string;

  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0)
  @Max(10_000_000)
  price: number;

  @IsOptional()
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0)
  @Max(10_000_000)
  cost?: number;

  @IsOptional()
  @IsString()
  @MaxLength(60)
  sku?: string;

  @IsOptional()
  @IsString()
  @MaxLength(60)
  barcode?: string;

  @IsOptional()
  @IsString()
  @MaxLength(80)
  brand?: string;

  @IsOptional()
  @IsString()
  @MaxLength(80)
  model?: string;

  @IsOptional()
  @IsString()
  @MaxLength(60)
  color?: string;

  @IsOptional()
  @IsString()
  @MaxLength(30)
  size?: string;

  @IsOptional()
  @IsString()
  @MaxLength(60)
  material?: string;

  @IsOptional()
  @IsString()
  @MaxLength(60)
  shape?: string;

  @IsOptional()
  @IsIn(PRODUCT_GENDERS)
  gender?: ProductGender;

  @IsOptional()
  @IsString()
  @MaxLength(2000)
  description?: string;

  @IsOptional()
  @IsBoolean()
  tracksStock?: boolean;

  @IsOptional()
  @IsBoolean()
  published?: boolean;

  @IsOptional()
  @IsBoolean()
  active?: boolean;

  @IsOptional()
  @IsArray()
  @ArrayMaxSize(10)
  @IsUUID('all', { each: true })
  imageIds?: string[];

  /** Recorte de frente del probador (`POST /media/try-on`); `null` lo quita. */
  @IsOptional()
  @IsUUID()
  tryOnFrontImageId?: string | null;

  @IsOptional()
  @IsUUID()
  tryOnSideImageId?: string | null;

  /** Ancho total del frente en milímetros; `null` para estimarlo con el calibre. */
  @IsOptional()
  @IsInt()
  @Min(90)
  @Max(180)
  frameWidthMm?: number | null;
}

export class CreateProductDto extends ProductFieldsDto {
  @IsOptional()
  @ValidateNested()
  @Type(() => InitialStockDto)
  initialStock?: InitialStockDto;
}

export class UpdateProductDto extends PartialType(ProductFieldsDto) {}

export class ProductListQueryDto extends PageQueryDto {
  @IsOptional()
  @IsIn(PRODUCT_KINDS)
  kind?: ProductKind;

  @IsOptional()
  @Transform(toBoolean)
  @IsBoolean()
  published?: boolean;

  @IsOptional()
  @Transform(toBoolean)
  @IsBoolean()
  active?: boolean;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  branchId?: number;

  @IsOptional()
  @Transform(toBoolean)
  @IsBoolean()
  lowStock?: boolean;
}

export class ProductLookupQueryDto {
  @IsString()
  @MinLength(1)
  @MaxLength(60)
  code: string;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  branchId?: number;
}

export class ProductDetailQueryDto {
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  branchId?: number;
}
