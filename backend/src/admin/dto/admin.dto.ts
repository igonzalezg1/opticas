import { IsBoolean } from 'class-validator';

export class UpdateCustomerDto {
  @IsBoolean()
  active: boolean;
}

export class UpdateBillingDto {
  @IsBoolean()
  enabled: boolean;
}
