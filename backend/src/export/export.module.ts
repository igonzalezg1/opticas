import { Module } from '@nestjs/common';
import { ExportTicketsService } from './export-tickets.service';
import { ExportController } from './export.controller';
import { ExportService } from './export.service';

@Module({
  controllers: [ExportController],
  providers: [ExportService, ExportTicketsService],
})
export class ExportModule {}
