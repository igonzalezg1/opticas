import { Type } from 'class-transformer';
import { IsIn, IsInt, IsOptional, Max, Min } from 'class-validator';
import { LocalDate } from '../../sales/dto/query.dto';

export class InventoryReportQueryDto {
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  branchId?: number;
}

export class ReportRangeQueryDto extends InventoryReportQueryDto {
  @LocalDate()
  from: string;

  @LocalDate()
  to: string;
}

export const SALES_GROUPS = ['day', 'branch', 'seller', 'method'] as const;
export type SalesGroup = (typeof SALES_GROUPS)[number];

export class SalesReportQueryDto extends ReportRangeQueryDto {
  @IsOptional()
  @IsIn(SALES_GROUPS)
  groupBy?: SalesGroup;
}

export class ProductsReportQueryDto extends ReportRangeQueryDto {
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(100)
  limit?: number;
}
