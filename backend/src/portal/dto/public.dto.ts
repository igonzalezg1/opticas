import { Transform, Type } from 'class-transformer';
import {
  Equals,
  IsBoolean,
  IsEmail,
  IsIn,
  IsInt,
  IsNumber,
  IsOptional,
  IsString,
  Length,
  MaxLength,
  Min,
  MinLength,
} from 'class-validator';
import { MEXICO_STATE_CODES } from '../../common/mexico';
import { PageQueryDto } from '../../common/pagination';
import {
  PRODUCT_GENDERS,
  PRODUCT_KINDS,
  type ProductGender,
  type ProductKind,
} from '../../inventory/product.entity';

export const PRODUCT_SORTS = ['recent', 'price_asc', 'price_desc'] as const;
export type ProductSort = (typeof PRODUCT_SORTS)[number];

export class OpticaDirectoryQueryDto extends PageQueryDto {
  @IsOptional()
  @IsIn(MEXICO_STATE_CODES)
  state?: string;

  @IsOptional()
  @IsString()
  @MaxLength(80)
  city?: string;
}

export class CatalogQueryDto extends PageQueryDto {
  @IsOptional()
  @IsIn(PRODUCT_KINDS)
  kind?: ProductKind;

  @IsOptional()
  @IsString()
  @MaxLength(80)
  brand?: string;

  @IsOptional()
  @IsIn(PRODUCT_GENDERS)
  gender?: ProductGender;

  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  @Min(0)
  minPrice?: number;

  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  @Min(0)
  maxPrice?: number;

  /** `true`: solo lo que se puede probar con la cámara. */
  @IsOptional()
  @Transform(({ value }: { value: unknown }) =>
    value === 'true' || value === true
      ? true
      : value === 'false' || value === false
        ? false
        : value,
  )
  @IsBoolean()
  tryOn?: boolean;

  @IsOptional()
  @IsIn(PRODUCT_SORTS)
  sort?: ProductSort;
}

export class OpticaCatalogQueryDto extends CatalogQueryDto {
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  branchId?: number;
}

export class GlobalCatalogQueryDto extends CatalogQueryDto {
  @IsOptional()
  @IsIn(MEXICO_STATE_CODES)
  state?: string;

  @IsOptional()
  @IsString()
  @MaxLength(80)
  city?: string;
}

export class CreateLeadDto {
  @IsString()
  @Length(1, 80)
  opticaSlug: string;

  @IsOptional()
  @IsInt()
  branchId?: number;

  @IsOptional()
  @IsInt()
  productId?: number;

  @IsString()
  @MinLength(2)
  @MaxLength(120)
  name: string;

  @IsString()
  @MaxLength(20)
  phone: string;

  @IsOptional()
  @IsEmail()
  @MaxLength(120)
  email?: string;

  @IsOptional()
  @IsString()
  @MaxLength(500)
  message?: string;

  @Equals(true, { message: 'Debes aceptar el aviso de privacidad' })
  acceptPrivacy: true;
}
