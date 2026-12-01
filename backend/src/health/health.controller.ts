import { Controller, Get } from '@nestjs/common';

@Controller('health')
export class HealthController {
  /** Lo consultan Docker y el proxy para saber si esta instancia puede atender. */
  @Get()
  check() {
    return { status: 'ok' };
  }
}
