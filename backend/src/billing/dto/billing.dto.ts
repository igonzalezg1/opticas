import { IsIn, IsString, Length } from 'class-validator';
import {
  INTERVALS,
  PLAN_KEYS,
  type BillingInterval,
  type PlanKey,
} from '../plans';

export class ChangePlanDto {
  @IsIn(PLAN_KEYS)
  plan: PlanKey;

  @IsIn(INTERVALS)
  interval: BillingInterval;
}

/** La tarjeta la captura el formulario de Conekta; al API solo llega el token. */
export class SubscribeDto extends ChangePlanDto {
  @IsString()
  @Length(8, 120)
  tokenId: string;
}

export class CardDto {
  @IsString()
  @Length(8, 120)
  tokenId: string;
}
