import { Module } from '@nestjs/common';
import { JwtModule } from '@nestjs/jwt';
import { LeadsService } from './leads.service';
import { PhoneVerificationService } from './phone-verification.service';
import { PublicCatalogService } from './public-catalog.service';
import { PublicController } from './public.controller';
import {
  LeadsController,
  ReservationsController,
} from './reservations.controller';
import { ReservationsService } from './reservations.service';

@Module({
  imports: [JwtModule.register({})],
  controllers: [PublicController, ReservationsController, LeadsController],
  providers: [
    PublicCatalogService,
    PhoneVerificationService,
    ReservationsService,
    LeadsService,
  ],
  exports: [ReservationsService],
})
export class PortalModule {}
