import { Type } from 'class-transformer';
import {
  IsBoolean,
  IsIn,
  IsInt,
  IsOptional,
  IsString,
  MaxLength,
  Min,
  MinLength,
  ValidateNested,
} from 'class-validator';
import { FiscalDataDto } from '../../common/fiscal.dto';
import { PageQueryDto } from '../../common/pagination';
import { LocalDate } from '../../sales/dto/query.dto';
import { INVOICE_STATUSES } from '../invoice.entity';
import type { InvoiceStatus } from '../invoice.entity';
import { PAYMENT_FORM_KEYS } from '../sat-catalogs';

export class CreateInvoiceDto {
  @IsInt()
  @Min(1)
  saleId: number;

  @IsOptional()
  @ValidateNested()
  @Type(() => FiscalDataDto)
  receiver?: FiscalDataDto;

  @IsOptional()
  @IsIn(PAYMENT_FORM_KEYS)
  paymentForm?: string;

  @IsOptional()
  @IsIn(['PUE', 'PPD'])
  paymentMethod?: 'PUE' | 'PPD';

  @IsOptional()
  @IsBoolean()
  saveReceiver?: boolean;
}

export class CancelInvoiceDto {
  @IsString()
  @MinLength(3)
  @MaxLength(200)
  reason: string;
}

export class ListInvoicesQueryDto extends PageQueryDto {
  @IsOptional()
  @IsIn(INVOICE_STATUSES)
  status?: InvoiceStatus;

  @IsOptional()
  @LocalDate()
  from?: string;

  @IsOptional()
  @LocalDate()
  to?: string;
}
