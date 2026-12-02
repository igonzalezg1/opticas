import { applyDecorators } from '@nestjs/common';
import { Type } from 'class-transformer';
import {
  IsBoolean,
  IsIn,
  IsInt,
  IsISO8601,
  IsOptional,
  IsString,
  Matches,
  Max,
  MaxLength,
  Min,
  ValidateIf,
} from 'class-validator';
import { APPOINTMENT_STATUSES, APPOINTMENT_TYPES } from '../appointment.entity';
import type { AppointmentStatus, AppointmentType } from '../appointment.entity';

const IsDay = () =>
  applyDecorators(
    IsISO8601({ strict: true }),
    Matches(/^\d{4}-\d{2}-\d{2}$/, { message: 'La fecha es AAAA-MM-DD' }),
  );

export class CreateAppointmentDto {
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  branchId?: number;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  patientId?: number;

  @ValidateIf((dto: CreateAppointmentDto) => !dto.patientId)
  @IsString()
  @MaxLength(160)
  customerName?: string;

  @ValidateIf((dto: CreateAppointmentDto) => !dto.patientId)
  @IsString()
  @MaxLength(30)
  customerPhone?: string;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  optometristId?: number;

  @IsISO8601()
  startsAt: string;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(5)
  @Max(480)
  durationMinutes?: number;

  @IsOptional()
  @IsIn(APPOINTMENT_TYPES)
  type?: AppointmentType;

  @IsOptional()
  @IsString()
  @MaxLength(300)
  notes?: string;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  reservationId?: number;

  @IsOptional()
  @IsBoolean()
  force?: boolean;
}

export class UpdateAppointmentDto {
  @IsOptional()
  @IsISO8601()
  startsAt?: string;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(5)
  @Max(480)
  durationMinutes?: number;

  @IsOptional()
  @IsIn(APPOINTMENT_TYPES)
  type?: AppointmentType;

  @IsOptional()
  @IsString()
  @MaxLength(300)
  notes?: string | null;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  optometristId?: number | null;

  @IsOptional()
  @IsBoolean()
  force?: boolean;
}

export class AppointmentStatusDto {
  @IsIn(APPOINTMENT_STATUSES)
  status: AppointmentStatus;
}

export class ListAppointmentsQueryDto {
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  branchId?: number;

  @IsOptional()
  @IsDay()
  from?: string;

  @IsOptional()
  @IsDay()
  to?: string;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  optometristId?: number;

  @IsOptional()
  @IsIn(APPOINTMENT_STATUSES)
  status?: AppointmentStatus;
}

export class AvailabilityQueryDto {
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  branchId?: number;

  @IsDay()
  date: string;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  optometristId?: number;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(5)
  @Max(480)
  durationMinutes?: number;
}
