import { Module } from '@nestjs/common';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { APP_GUARD } from '@nestjs/core';
import { ThrottlerGuard, ThrottlerModule } from '@nestjs/throttler';
import { TypeOrmModule } from '@nestjs/typeorm';
import { AdminModule } from './admin/admin.module';
import { AuthModule } from './auth/auth.module';
import { MediaModule } from './media/media.module';
import { OpticasModule } from './opticas/opticas.module';
import { BranchesModule } from './branches/branches.module';
import { CacheModule } from './cache/cache.module';
import { CoreModule } from './core/core.module';
import { databaseOptions } from './config/database';
import { validateEnv } from './config/env.validation';
import { HealthController } from './health/health.controller';
import { InventoryModule } from './inventory/inventory.module';
import { PortalModule } from './portal/portal.module';
import { PatientsModule } from './patients/patients.module';
import { ExamsModule } from './exams/exams.module';
import { AppointmentsModule } from './appointments/appointments.module';
import { CrmModule } from './crm/crm.module';
import { DashboardModule } from './dashboard/dashboard.module';
import { SalesModule } from './sales/sales.module';
import { LabModule } from './lab/lab.module';
import { CashModule } from './cash/cash.module';
import { InvoicesModule } from './invoices/invoices.module';
import { ReportsModule } from './reports/reports.module';
import { MailModule } from './mail/mail.module';
import { BillingModule } from './billing/billing.module';
import { UsersModule } from './users/users.module';
import { AccountDeletionModule } from './account-deletion/account-deletion.module';
import { ExportModule } from './export/export.module';
import { FilesModule } from './files/files.module';
import { InboxModule } from './inbox/inbox.module';
import { RealtimeModule } from './realtime/realtime.module';

@Module({
  imports: [
    ConfigModule.forRoot({ isGlobal: true, validate: validateEnv }),
    TypeOrmModule.forRootAsync({
      inject: [ConfigService],
      useFactory: databaseOptions,
    }),
    ThrottlerModule.forRootAsync({
      inject: [ConfigService],
      useFactory: (config: ConfigService) => [
        {
          ttl: 60_000,
          limit: Number(config.get<string>('THROTTLE_LIMIT', '300')),
        },
      ],
    }),
    CacheModule,
    CoreModule,
    RealtimeModule,
    InboxModule,
    FilesModule,
    MailModule,
    UsersModule,
    AuthModule,
    OpticasModule,
    BranchesModule,
    MediaModule,
    InventoryModule,
    PortalModule,
    PatientsModule,
    ExamsModule,
    AppointmentsModule,
    CrmModule,
    DashboardModule,
    SalesModule,
    LabModule,
    CashModule,
    InvoicesModule,
    ReportsModule,
    BillingModule,
    ExportModule,
    AccountDeletionModule,
    AdminModule,
  ],
  controllers: [HealthController],
  providers: [{ provide: APP_GUARD, useClass: ThrottlerGuard }],
})
export class AppModule {}
