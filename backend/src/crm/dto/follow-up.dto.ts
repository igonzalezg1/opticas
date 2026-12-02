import { applyDecorators } from '@nestjs/common';
import { Type } from 'class-transformer';
import {
  IsIn,
  IsInt,
  IsISO8601,
  IsOptional,
  IsString,
  Matches,
  Max,
  MaxLength,
  Min,
  MinLength,
} from 'class-validator';
import { PageQueryDto } from '../../common/pagination';
import { FOLLOW_UP_TYPES } from '../follow-up.entity';
import type { FollowUpType } from '../follow-up.entity';

const IsDay = () =>
  applyDecorators(
    IsISO8601({ strict: true }),
    Matches(/^\d{4}-\d{2}-\d{2}$/, { message: 'La fecha es AAAA-MM-DD' }),
  );

export const FOLLOW_UP_DUE_FILTERS = [
  'today',
  'overdue',
  'upcoming',
  'all',
] as const;
export type FollowUpDueFilter = (typeof FOLLOW_UP_DUE_FILTERS)[number];

export class ListFollowUpsQueryDto extends PageQueryDto {
  @IsOptional()
  @IsIn(['pending', 'done', 'dismissed', 'all'])
  status?: 'pending' | 'done' | 'dismissed' | 'all';

  @IsOptional()
  @IsIn(FOLLOW_UP_TYPES)
  type?: FollowUpType;

  @IsOptional()
  @IsIn(FOLLOW_UP_DUE_FILTERS)
  due?: FollowUpDueFilter;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  branchId?: number;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  patientId?: number;
}

export class CreateFollowUpDto {
  @Type(() => Number)
  @IsInt()
  patientId: number;

  @IsOptional()
  @IsIn(['custom'])
  type?: 'custom';

  @IsDay()
  dueOn: string;

  @IsString()
  @MinLength(1)
  @MaxLength(200)
  note: string;
}

export class FollowUpDoneDto {
  @IsOptional()
  @IsString()
  @MaxLength(300)
  result?: string;
}

export class SnoozeFollowUpDto {
  @IsDay()
  dueOn: string;
}

export class CrmQueryDto {
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  branchId?: number;
}

export class BirthdaysQueryDto extends CrmQueryDto {
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  @Max(60)
  days?: number;
}
