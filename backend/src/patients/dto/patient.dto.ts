import { OmitType, PartialType } from '@nestjs/swagger';
import { Transform, Type } from 'class-transformer';
import {
  IsBoolean,
  IsEmail,
  IsIn,
  IsInt,
  IsISO8601,
  IsNumber,
  IsOptional,
  IsString,
  Matches,
  Max,
  MaxLength,
  Min,
  MinLength,
  ValidateIf,
  ValidateNested,
} from 'class-validator';
import { FiscalDataDto } from '../../common/fiscal.dto';
import { MEXICO_STATE_CODES } from '../../common/mexico';
import { PageQueryDto } from '../../common/pagination';
import { PATIENT_GENDERS, PATIENT_SOURCES } from '../patient.entity';
import type { PatientGender, PatientSource } from '../patient.entity';

export class PatientHistoryDto {
  @IsOptional()
  @IsBoolean()
  diabetes?: boolean;

  @IsOptional()
  @IsBoolean()
  hypertension?: boolean;

  @IsOptional()
  @IsBoolean()
  glaucoma?: boolean;

  @IsOptional()
  @IsBoolean()
  cataracts?: boolean;

  @IsOptional()
  @IsString()
  @MaxLength(500)
  familyHistory?: string;

  @IsOptional()
  @IsString()
  @MaxLength(500)
  allergies?: string;

  @IsOptional()
  @IsString()
  @MaxLength(500)
  medications?: string;

  @IsOptional()
  @IsString()
  @MaxLength(500)
  eyeSurgeries?: string;

  @IsOptional()
  @IsBoolean()
  usesGlasses?: boolean;

  @IsOptional()
  @IsBoolean()
  usesContactLenses?: boolean;

  @IsOptional()
  @IsNumber()
  @Min(0)
  @Max(24)
  screenHours?: number;

  @IsOptional()
  @IsString()
  @MaxLength(1000)
  notes?: string;
}

export class CreatePatientDto {
  @IsString()
  @MinLength(1)
  @MaxLength(80)
  firstName: string;

  @IsOptional()
  @IsString()
  @MaxLength(120)
  lastName?: string;

  @IsOptional()
  @IsString()
  @MaxLength(30)
  phone?: string;

  @IsOptional()
  @IsEmail()
  @MaxLength(160)
  email?: string;

  @IsOptional()
  @IsISO8601({ strict: true })
  @Matches(/^\d{4}-\d{2}-\d{2}$/, { message: 'La fecha es AAAA-MM-DD' })
  birthDate?: string;

  @IsOptional()
  @IsIn(PATIENT_GENDERS)
  gender?: PatientGender;

  @IsOptional()
  @IsString()
  @MaxLength(120)
  occupation?: string;

  @IsOptional()
  @IsString()
  @MaxLength(160)
  street?: string;

  @IsOptional()
  @IsString()
  @MaxLength(120)
  neighborhood?: string;

  @IsOptional()
  @IsString()
  @MaxLength(120)
  city?: string;

  @IsOptional()
  @IsIn(MEXICO_STATE_CODES)
  state?: string;

  @IsOptional()
  @Matches(/^\d{5}$/, { message: 'El código postal tiene 5 dígitos' })
  postalCode?: string;

  @IsOptional()
  @IsIn(PATIENT_SOURCES)
  source?: PatientSource;

  @IsOptional()
  @ValidateNested()
  @Type(() => PatientHistoryDto)
  history?: PatientHistoryDto;

  @IsOptional()
  @ValidateIf((_, value) => value !== null)
  @ValidateNested()
  @Type(() => FiscalDataDto)
  fiscal?: FiscalDataDto | null;

  @IsOptional()
  @IsString()
  @MaxLength(2000)
  notes?: string;

  @IsOptional()
  @IsBoolean()
  marketingConsent?: boolean;

  @IsOptional()
  @IsBoolean()
  acceptPrivacy?: boolean;

  @IsOptional()
  @IsBoolean()
  allowDuplicate?: boolean;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  branchId?: number;
}

export class UpdatePatientDto extends PartialType(
  OmitType(CreatePatientDto, ['branchId'] as const),
) {}

const toBoolean = ({ value }: { value: unknown }) =>
  value === 'true' ? true : value === 'false' ? false : value;

export class ListPatientsQueryDto extends PageQueryDto {
  @IsOptional()
  @Transform(toBoolean)
  @IsBoolean()
  prospects?: boolean;
}
