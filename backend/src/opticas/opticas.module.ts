import { BillingModule } from '../billing/billing.module';
import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { AuthModule } from '../auth/auth.module';
import { User } from '../users/user.entity';
import { Optica } from './optica.entity';
import {
  AdminOpticasController,
  OpticaController,
  StaffController,
  StaffOptionsController,
} from './opticas.controller';
import { OpticasService } from './opticas.service';

@Module({
  imports: [
    TypeOrmModule.forFeature([Optica, User]),
    AuthModule,
    BillingModule,
  ],
  controllers: [
    AdminOpticasController,
    OpticaController,
    StaffController,
    StaffOptionsController,
  ],
  providers: [OpticasService],
})
export class OpticasModule {}
