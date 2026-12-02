import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { OpticaSubscription } from '../billing/optica-subscription.entity';
import { SettingsModule } from '../settings/settings.module';
import { AdminController } from './admin.controller';
import { AdminService } from './admin.service';

@Module({
  imports: [TypeOrmModule.forFeature([OpticaSubscription]), SettingsModule],
  controllers: [AdminController],
  providers: [AdminService],
})
export class AdminModule {}
