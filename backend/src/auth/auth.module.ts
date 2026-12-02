import { Module } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtModule } from '@nestjs/jwt';
import type { JwtModuleOptions } from '@nestjs/jwt';
import { PassportModule } from '@nestjs/passport';
import { TypeOrmModule } from '@nestjs/typeorm';
import { Optica } from '../opticas/optica.entity';
import { User } from '../users/user.entity';
import { UsersModule } from '../users/users.module';
import { AccountCode } from './account-code.entity';
import { AccountCodesService } from './account-codes.service';
import { AuthController } from './auth.controller';
import { AuthService } from './auth.service';
import { DeviceCredential } from './device-credential.entity';
import { JwtStrategy } from './jwt.strategy';

@Module({
  imports: [
    UsersModule,
    PassportModule,
    TypeOrmModule.forFeature([User, Optica, AccountCode, DeviceCredential]),
    // La duración la pone `AuthService` en cada token según "Recuérdame".
    JwtModule.registerAsync({
      inject: [ConfigService],
      useFactory: (config: ConfigService): JwtModuleOptions => ({
        secret: config.getOrThrow<string>('JWT_SECRET'),
      }),
    }),
  ],
  controllers: [AuthController],
  providers: [AuthService, AccountCodesService, JwtStrategy],
  exports: [AccountCodesService],
})
export class AuthModule {}
