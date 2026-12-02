import { Module } from '@nestjs/common';
import { PatientsModule } from '../patients/patients.module';
import { ExamsController } from './exams.controller';
import { ExamsService } from './exams.service';

@Module({
  imports: [PatientsModule],
  controllers: [ExamsController],
  providers: [ExamsService],
})
export class ExamsModule {}
