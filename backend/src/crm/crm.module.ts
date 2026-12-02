import { Module } from '@nestjs/common';
import { PatientsModule } from '../patients/patients.module';
import { CrmController } from './crm.controller';
import { CrmService } from './crm.service';
import { FollowUpsController } from './follow-ups.controller';
import { FollowUpsService } from './follow-ups.service';

@Module({
  imports: [PatientsModule],
  controllers: [FollowUpsController, CrmController],
  providers: [CrmService, FollowUpsService],
})
export class CrmModule {}
