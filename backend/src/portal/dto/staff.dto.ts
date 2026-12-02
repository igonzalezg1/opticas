import { Type } from 'class-transformer';
import {
  IsIn,
  IsInt,
  IsOptional,
  IsString,
  Max,
  MaxLength,
  Min,
  MinLength,
} from 'class-validator';
import { PageQueryDto } from '../../common/pagination';
import { LEAD_STATUSES, type LeadStatus } from '../lead.entity';
import {
  RESERVATION_STATUSES,
  type ReservationStatus,
} from '../reservation.entity';

export class ReservationListQueryDto extends PageQueryDto {
  @IsOptional()
  @IsIn(RESERVATION_STATUSES)
  status?: ReservationStatus;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  branchId?: number;
}

export class RejectReservationDto {
  @IsString()
  @MinLength(3)
  @MaxLength(200)
  reason: string;
}

export class ExtendReservationDto {
  @IsInt()
  @Min(1)
  @Max(720)
  hours: number;
}

export class LeadListQueryDto extends PageQueryDto {
  @IsOptional()
  @IsIn(LEAD_STATUSES)
  status?: LeadStatus;
}

export class UpdateLeadDto {
  @IsIn(LEAD_STATUSES)
  status: LeadStatus;
}
