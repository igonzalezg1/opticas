import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Post,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiExcludeController, ApiTags } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import { CurrentUser, JwtAuthGuard, Roles, RolesGuard } from '../common/auth';
import type { AuthUser } from '../common/auth';
import { opticaOf, OpticaStaff } from '../common/optica-staff';
import { UserRole } from '../users/user.entity';
import { BillingService } from './billing.service';
import { CardDto, ChangePlanDto, SubscribeDto } from './dto/billing.dto';

@ApiTags('billing')
@Controller('billing')
export class BillingController {
  constructor(private readonly billing: BillingService) {}

  /** Planes, precios, días de prueba y la llave pública de Conekta (para su formulario). */
  @Get('plans')
  plans() {
    return this.billing.catalog();
  }

  /** Plan, prueba, acceso, cuentas usadas, tarjeta y cobros de la óptica. */
  @OpticaStaff(UserRole.Owner)
  @Get()
  status(@CurrentUser() user: AuthUser) {
    return this.billing.status(opticaOf(user));
  }

  // Límite estricto: nadie debería probar tarjetas una tras otra.
  @Throttle({ default: { limit: 10, ttl: 60_000 } })
  @ApiBearerAuth()
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(UserRole.Owner)
  @HttpCode(HttpStatus.OK)
  @Post('subscribe')
  subscribe(@CurrentUser() user: AuthUser, @Body() dto: SubscribeDto) {
    return this.billing.subscribe(opticaOf(user), user, dto);
  }

  @Throttle({ default: { limit: 10, ttl: 60_000 } })
  @ApiBearerAuth()
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(UserRole.Owner)
  @HttpCode(HttpStatus.OK)
  @Post('change')
  change(@CurrentUser() user: AuthUser, @Body() dto: ChangePlanDto) {
    return this.billing.change(opticaOf(user), dto);
  }

  @Throttle({ default: { limit: 10, ttl: 60_000 } })
  @ApiBearerAuth()
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(UserRole.Owner)
  @HttpCode(HttpStatus.OK)
  @Post('card')
  card(@CurrentUser() user: AuthUser, @Body() dto: CardDto) {
    return this.billing.updateCard(opticaOf(user), dto.tokenId);
  }

  @ApiBearerAuth()
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(UserRole.Owner)
  @HttpCode(HttpStatus.OK)
  @Post('cancel')
  cancel(@CurrentUser() user: AuthUser) {
    return this.billing.cancel(opticaOf(user));
  }
}

/**
 * Avisos de Conekta (panel > Desarrolladores > Webhooks, eventos `subscription.*`). No requiere
 * firma porque no se confía en el contenido: el servicio vuelve a consultar a Conekta. Responde
 * 200 siempre que pueda, para que Conekta no reintente avisos que no aplican.
 */
@ApiExcludeController()
@Throttle({ default: { limit: 300, ttl: 60_000 } })
@Controller('webhooks/conekta')
export class ConektaWebhookController {
  constructor(private readonly billing: BillingService) {}

  @HttpCode(HttpStatus.OK)
  @Post()
  async handle(
    @Body()
    event: {
      type?: string;
      data?: { object?: { customer_id?: string } };
    },
  ) {
    await this.billing.handleEvent(event);
    return { received: true };
  }
}
