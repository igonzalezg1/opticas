import { Module } from '@nestjs/common';
import { AppointmentsModule } from '../appointments/appointments.module';
import { SettingsModule } from '../settings/settings.module';
import { LeadsService } from './leads.service';
import { PortalReservationsController } from './portal.controller';
import { PublicCatalogCache } from './public-catalog.cache';
import { PublicCatalogService } from './public-catalog.service';
import { PublicController } from './public.controller';
import { ReservationMessagesService } from './reservation-messages.service';
import { ReservationPickupsService } from './reservation-pickups.service';
import {
  LeadsController,
  ReservationsController,
} from './reservations.controller';
import { ReservationsService } from './reservations.service';

@Module({
  imports: [AppointmentsModule, SettingsModule],
  controllers: [
    PublicController,
    PortalReservationsController,
    ReservationsController,
    LeadsController,
  ],
  providers: [
    PublicCatalogCache,
    PublicCatalogService,
    ReservationsService,
    ReservationMessagesService,
    ReservationPickupsService,
    LeadsService,
  ],
  exports: [ReservationsService],
})
export class PortalModule {}
