import {
  IsBoolean,
  IsIn,
  IsLatitude,
  IsLongitude,
  IsObject,
  IsOptional,
  IsString,
  Matches,
  MaxLength,
  MinLength,
} from 'class-validator';
import { PartialType } from '@nestjs/swagger';
import { MEXICO_STATE_CODES, MEXICO_TIMEZONES } from '../../common/mexico';

export class CreateBranchDto {
  @IsString()
  @MinLength(2)
  @MaxLength(80)
  name: string;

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
  @IsString()
  @MaxLength(20)
  phone?: string;

  @IsOptional()
  @IsString()
  @MaxLength(20)
  whatsapp?: string;

  @IsOptional()
  @IsString()
  @MaxLength(160)
  hours?: string;

  @IsOptional()
  @IsLatitude()
  latitude?: number;

  @IsOptional()
  @IsLongitude()
  longitude?: number;

  /** Horario de atención; `null` lo quita. La forma la valida `parseSchedule`. */
  @IsOptional()
  @IsObject()
  schedule?: object | null;

  /** Sin valor se toma la del estado. */
  @IsOptional()
  @IsIn(MEXICO_TIMEZONES)
  timezone?: string;
}

export class UpdateBranchDto extends PartialType(CreateBranchDto) {
  @IsOptional()
  @IsBoolean()
  active?: boolean;
}
