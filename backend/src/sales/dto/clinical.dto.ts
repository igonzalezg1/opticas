import { Type } from 'class-transformer';
import {
  IsArray,
  IsIn,
  IsNumber,
  IsOptional,
  IsString,
  Max,
  MaxLength,
  Min,
  ValidateNested,
} from 'class-validator';
import type { EyeRx, Prescription } from '../../exams/prescription';

const EYE_BASES = ['up', 'down', 'in', 'out'];

export class EyeRxDto {
  @IsOptional()
  @IsNumber()
  @Min(-30)
  @Max(30)
  sphere?: number | null;

  @IsOptional()
  @IsNumber()
  @Min(-15)
  @Max(15)
  cylinder?: number | null;

  @IsOptional()
  @IsNumber()
  @Min(0)
  @Max(180)
  axis?: number | null;

  @IsOptional()
  @IsNumber()
  @Min(0)
  @Max(5)
  add?: number | null;

  @IsOptional()
  @IsNumber()
  @Min(0)
  @Max(20)
  prism?: number | null;

  @IsOptional()
  @IsIn(EYE_BASES)
  prismBase?: string | null;

  @IsOptional()
  @IsString()
  @MaxLength(20)
  acuity?: string | null;
}

export class PrescriptionDto {
  @ValidateNested()
  @Type(() => EyeRxDto)
  od: EyeRxDto;

  @ValidateNested()
  @Type(() => EyeRxDto)
  os: EyeRxDto;

  @IsOptional()
  @IsNumber()
  @Min(0)
  @Max(100)
  pdFar?: number | null;

  @IsOptional()
  @IsNumber()
  @Min(0)
  @Max(100)
  pdNear?: number | null;

  @IsOptional()
  @IsNumber()
  @Min(0)
  @Max(60)
  pdRight?: number | null;

  @IsOptional()
  @IsNumber()
  @Min(0)
  @Max(60)
  pdLeft?: number | null;

  @IsOptional()
  @IsNumber()
  @Min(0)
  @Max(60)
  fittingHeight?: number | null;
}

export class LensDetailDto {
  @IsOptional()
  @IsString()
  @MaxLength(40)
  design?: string | null;

  @IsOptional()
  @IsString()
  @MaxLength(80)
  material?: string | null;

  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  @MaxLength(80, { each: true })
  treatments?: string[];

  @IsOptional()
  @IsString()
  @MaxLength(80)
  tint?: string | null;

  @IsOptional()
  @IsString()
  @MaxLength(500)
  notes?: string | null;
}

const eyeOf = (eye: EyeRxDto): EyeRx => ({
  sphere: eye.sphere ?? null,
  cylinder: eye.cylinder ?? null,
  axis: eye.axis ?? null,
  add: eye.add ?? null,
  prism: eye.prism ?? null,
  prismBase: eye.prismBase ?? null,
  acuity: eye.acuity ?? null,
});

export const toPrescription = (dto: PrescriptionDto): Prescription => ({
  od: eyeOf(dto.od),
  os: eyeOf(dto.os),
  pdFar: dto.pdFar ?? null,
  pdNear: dto.pdNear ?? null,
  pdRight: dto.pdRight ?? null,
  pdLeft: dto.pdLeft ?? null,
  fittingHeight: dto.fittingHeight ?? null,
});
