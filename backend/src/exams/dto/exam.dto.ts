import { OmitType, PartialType } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  IsInt,
  IsISO8601,
  IsNumber,
  IsOptional,
  IsString,
  Matches,
  Max,
  MaxLength,
  Min,
  ValidateNested,
} from 'class-validator';

const DAY_FORMAT = /^\d{4}-\d{2}-\d{2}$/;

export class EyeRxDto {
  @IsOptional()
  @IsNumber()
  sphere?: number | null;

  @IsOptional()
  @IsNumber()
  cylinder?: number | null;

  @IsOptional()
  @IsNumber()
  axis?: number | null;

  @IsOptional()
  @IsNumber()
  add?: number | null;

  @IsOptional()
  @IsNumber()
  @Min(0)
  @Max(30)
  prism?: number | null;

  @IsOptional()
  @IsString()
  @MaxLength(10)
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
  pdFar?: number | null;

  @IsOptional()
  @IsNumber()
  pdNear?: number | null;

  @IsOptional()
  @IsNumber()
  pdRight?: number | null;

  @IsOptional()
  @IsNumber()
  pdLeft?: number | null;

  @IsOptional()
  @IsNumber()
  @Min(0)
  @Max(60)
  fittingHeight?: number | null;
}

export class VisualAcuityDto {
  @IsOptional()
  @IsString()
  @MaxLength(20)
  odUncorrected?: string | null;

  @IsOptional()
  @IsString()
  @MaxLength(20)
  osUncorrected?: string | null;

  @IsOptional()
  @IsString()
  @MaxLength(20)
  odCorrected?: string | null;

  @IsOptional()
  @IsString()
  @MaxLength(20)
  osCorrected?: string | null;

  @IsOptional()
  @IsString()
  @MaxLength(20)
  bothCorrected?: string | null;

  @IsOptional()
  @IsString()
  @MaxLength(20)
  near?: string | null;
}

export class KeratometryDto {
  @IsOptional()
  @IsNumber()
  @Min(30)
  @Max(60)
  odK1?: number | null;

  @IsOptional()
  @IsNumber()
  @Min(30)
  @Max(60)
  odK2?: number | null;

  @IsOptional()
  @IsNumber()
  @Min(0)
  @Max(180)
  odAxis?: number | null;

  @IsOptional()
  @IsNumber()
  @Min(30)
  @Max(60)
  osK1?: number | null;

  @IsOptional()
  @IsNumber()
  @Min(30)
  @Max(60)
  osK2?: number | null;

  @IsOptional()
  @IsNumber()
  @Min(0)
  @Max(180)
  osAxis?: number | null;
}

export class ContactLensEyeDto {
  @IsOptional()
  @IsString()
  @MaxLength(80)
  brand?: string | null;

  @IsOptional()
  @IsNumber()
  @Min(-30)
  @Max(30)
  power?: number | null;

  @IsOptional()
  @IsNumber()
  @Min(-30)
  @Max(30)
  cylinder?: number | null;

  @IsOptional()
  @IsNumber()
  @Min(0)
  @Max(180)
  axis?: number | null;

  @IsOptional()
  @IsNumber()
  @Min(0)
  @Max(4)
  add?: number | null;

  @IsOptional()
  @IsNumber()
  @Min(7)
  @Max(10)
  baseCurve?: number | null;

  @IsOptional()
  @IsNumber()
  @Min(10)
  @Max(18)
  diameter?: number | null;
}

export class ContactLensDto {
  @ValidateNested()
  @Type(() => ContactLensEyeDto)
  od: ContactLensEyeDto;

  @ValidateNested()
  @Type(() => ContactLensEyeDto)
  os: ContactLensEyeDto;

  @IsOptional()
  @IsString()
  @MaxLength(20)
  replacement?: string | null;

  @IsOptional()
  @IsString()
  @MaxLength(500)
  notes?: string | null;
}

export class CreateExamDto {
  @Type(() => Number)
  @IsInt()
  patientId: number;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  branchId?: number;

  @IsOptional()
  @IsISO8601()
  examinedAt?: string;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  optometristId?: number;

  @IsOptional()
  @IsString()
  @MaxLength(300)
  reason?: string;

  @IsOptional()
  @ValidateNested()
  @Type(() => PrescriptionDto)
  previousPrescription?: PrescriptionDto;

  @IsOptional()
  @ValidateNested()
  @Type(() => VisualAcuityDto)
  acuity?: VisualAcuityDto;

  @ValidateNested()
  @Type(() => PrescriptionDto)
  prescription: PrescriptionDto;

  @IsOptional()
  @ValidateNested()
  @Type(() => KeratometryDto)
  keratometry?: KeratometryDto;

  @IsOptional()
  @IsNumber()
  @Min(0)
  @Max(80)
  iopRight?: number | null;

  @IsOptional()
  @IsNumber()
  @Min(0)
  @Max(80)
  iopLeft?: number | null;

  @IsOptional()
  @ValidateNested()
  @Type(() => ContactLensDto)
  contactLens?: ContactLensDto;

  @IsOptional()
  @IsString()
  @MaxLength(2000)
  diagnosis?: string;

  @IsOptional()
  @IsString()
  @MaxLength(2000)
  recommendation?: string;

  @IsOptional()
  @IsISO8601({ strict: true })
  @Matches(DAY_FORMAT, { message: 'La fecha es AAAA-MM-DD' })
  nextExamOn?: string | null;

  @IsOptional()
  @IsString()
  @MaxLength(2000)
  notes?: string;
}

export class UpdateExamDto extends PartialType(
  OmitType(CreateExamDto, ['patientId', 'branchId'] as const),
) {}
