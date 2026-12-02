import { Type } from 'class-transformer';
import { IsInt, IsOptional } from 'class-validator';

export class DashboardQueryDto {
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  branchId?: number;
}
