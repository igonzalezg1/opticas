import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { PlatformSetting } from './platform-setting.entity';

export interface BillingSwitch {
  /** `false`: Nítido es gratis; nadie queda en solo lectura ni puede contratar. */
  enabled: boolean;
  changedAt: string | null;
  changedBy: string | null;
}

const BILLING_KEY = 'billing';
const BILLING_DEFAULT: BillingSwitch = {
  enabled: true,
  changedAt: null,
  changedBy: null,
};
/** Cada instancia del API recuerda el interruptor este tiempo; la otra tarda eso en enterarse. */
const TTL = 10_000;

@Injectable()
export class SettingsService {
  private cached: { value: BillingSwitch; at: number } | null = null;

  constructor(
    @InjectRepository(PlatformSetting)
    private readonly settings: Repository<PlatformSetting>,
  ) {}

  /** Sin fila guardada el cobro está prendido: toda óptica nueva arranca con su prueba. */
  async billing(): Promise<BillingSwitch> {
    if (this.cached && Date.now() - this.cached.at < TTL) {
      return this.cached.value;
    }
    const row = await this.settings.findOneBy({ key: BILLING_KEY });
    const value = {
      ...BILLING_DEFAULT,
      ...(row?.value as Partial<BillingSwitch>),
    };
    this.cached = { value, at: Date.now() };
    return value;
  }

  async billingEnabled(): Promise<boolean> {
    return (await this.billing()).enabled;
  }

  async setBilling(
    enabled: boolean,
    changedBy: string,
  ): Promise<BillingSwitch> {
    const value: BillingSwitch = {
      enabled,
      changedAt: new Date().toISOString(),
      changedBy,
    };
    await this.settings.save({ key: BILLING_KEY, value });
    this.cached = { value, at: Date.now() };
    return value;
  }
}
