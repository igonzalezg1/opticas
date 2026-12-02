import { Module } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { APP_INTERCEPTOR } from '@nestjs/core';
import { TypeOrmModule } from '@nestjs/typeorm';
import { SettingsModule } from '../settings/settings.module';
import { BillingCharge } from './billing-charge.entity';
import {
  BillingController,
  ConektaWebhookController,
} from './billing.controller';
import { BillingService, CONEKTA_CLIENT } from './billing.service';
import { OpticaSubscription } from './optica-subscription.entity';
import { DataSource } from 'typeorm';
import { servicesSimulated } from '../common/simulated';
import { ConektaHttpClient } from './conekta.client';
import { ConektaSimulatedClient } from './conekta-simulated.client';
import { SimulatedConektaCustomer } from './simulated-conekta-customer.entity';
import { SubscriptionInterceptor } from './subscription.interceptor';

@Module({
  imports: [
    TypeOrmModule.forFeature([
      OpticaSubscription,
      BillingCharge,
      SimulatedConektaCustomer,
    ]),
    SettingsModule,
  ],
  controllers: [BillingController, ConektaWebhookController],
  providers: [
    BillingService,
    {
      provide: CONEKTA_CLIENT,
      inject: [ConfigService, DataSource],
      // Con llave privada se cobra de verdad; sin ella, con los servicios simulados, las
      // tarjetas de prueba las aprueba un Conekta falso.
      useFactory: (config: ConfigService, data: DataSource) => {
        const key = config.get<string>('CONEKTA_PRIVATE_KEY');
        if (key) return new ConektaHttpClient(key);
        return servicesSimulated(config)
          ? new ConektaSimulatedClient(data)
          : null;
      },
    },
    { provide: APP_INTERCEPTOR, useClass: SubscriptionInterceptor },
  ],
  exports: [BillingService, CONEKTA_CLIENT],
})
export class BillingModule {}
