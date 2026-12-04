import { Type } from 'class-transformer';
import {
  IsBoolean,
  IsDateString,
  IsIn,
  IsInt,
  IsOptional,
  IsString,
  MaxLength,
  MinLength,
} from 'class-validator';
import { PLAN_KEYS, type PlanKey } from '../../billing/plans';
import { PageQueryDto } from '../../common/pagination';
import { UserRole } from '../../users/user.entity';

export const SUBSCRIPTION_STATES = [
  'trialing',
  'active',
  'past_due',
  'canceled',
  'expired',
] as const;
export type SubscriptionState = (typeof SUBSCRIPTION_STATES)[number];

/** Quien usa el sistema o la consola; los clientes del portal tienen su propia lista. */
export const ACCOUNT_ROLES = Object.values(UserRole).filter(
  (role) => role !== UserRole.Customer,
);

export class UpdateCustomerDto {
  @IsBoolean()
  active: boolean;
}

export class UpdateBillingDto {
  @IsBoolean()
  enabled: boolean;
}

export class ListOpticasDto extends PageQueryDto {
  @IsOptional()
  @IsIn([...SUBSCRIPTION_STATES, 'inactive'])
  state?: SubscriptionState | 'inactive';
}

export class ListAccountsDto extends PageQueryDto {
  @IsOptional()
  @IsIn(ACCOUNT_ROLES)
  role?: UserRole;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  opticaId?: number;

  /** `pending`: falta confirmar el correo o que su óptica la apruebe. */
  @IsOptional()
  @IsIn(['active', 'inactive', 'pending'])
  status?: 'active' | 'inactive' | 'pending';
}

export class ListChargesDto extends PageQueryDto {
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  opticaId?: number;

  @IsOptional()
  @IsDateString()
  from?: string;

  @IsOptional()
  @IsDateString()
  to?: string;
}

export class UpdateAccountDto {
  @IsOptional()
  @IsString()
  @MinLength(2)
  @MaxLength(80)
  name?: string;

  @IsOptional()
  @IsBoolean()
  active?: boolean;

  @IsOptional()
  @IsBoolean()
  approved?: boolean;

  /** `true` da el correo por confirmado sin que la persona use su código. */
  @IsOptional()
  @IsBoolean()
  emailVerified?: boolean;
}

export class GrantDto {
  /** Hasta cuándo tiene acceso sin pagar. */
  @IsOptional()
  @IsDateString()
  trialEndsAt?: string;

  @IsOptional()
  @IsIn(PLAN_KEYS)
  plan?: PlanKey;
}
