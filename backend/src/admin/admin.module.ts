import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { AuthModule } from '../auth/auth.module';
import { BillingModule } from '../billing/billing.module';
import { OpticaSubscription } from '../billing/optica-subscription.entity';
import { SettingsModule } from '../settings/settings.module';
import { AdminBusinessService } from './admin-business.service';
import { AdminController } from './admin.controller';
import { AdminService } from './admin.service';

@Module({
  imports: [
    TypeOrmModule.forFeature([OpticaSubscription]),
    AuthModule,
    BillingModule,
    SettingsModule,
  ],
  controllers: [AdminController],
  providers: [AdminService, AdminBusinessService],
})
export class AdminModule {}
