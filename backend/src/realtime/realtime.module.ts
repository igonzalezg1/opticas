import { Global, Module } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtModule } from '@nestjs/jwt';
import { RealtimeController } from './realtime.controller';
import { RealtimeGateway } from './realtime.gateway';
import { RealtimeHub } from './realtime-hub.service';
import { RealtimeService } from './realtime.service';
import { RealtimeTicketsService } from './realtime-tickets.service';

@Global()
@Module({
  imports: [
    JwtModule.registerAsync({
      inject: [ConfigService],
      useFactory: (config: ConfigService) => ({
        secret: config.getOrThrow<string>('JWT_SECRET'),
      }),
    }),
  ],
  controllers: [RealtimeController],
  providers: [
    RealtimeHub,
    RealtimeService,
    RealtimeTicketsService,
    RealtimeGateway,
  ],
  exports: [RealtimeService, RealtimeTicketsService],
})
export class RealtimeModule {}
