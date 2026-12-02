import { INestApplication, Logger, ValidationPipe } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { NestFactory } from '@nestjs/core';
import { WsAdapter } from '@nestjs/platform-ws';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import { json } from 'express';
import type { Express } from 'express';
import helmet from 'helmet';
import { AppModule } from './app.module';
import { payloadEncryption } from './common/crypto/payload-encryption.middleware';

/**
 * Tope del cuerpo JSON. Las fotos y los archivos viajan en base64 (≈ 1.37× el archivo) y,
 * cifrados, otro tanto: un archivo de 10 MB necesita cerca de 18 MB.
 */
export const JSON_BODY_LIMIT = '20mb';

export function configureApp(app: INestApplication): void {
  const config = app.get(ConfigService);

  // Detrás de un proxy, la IP del cliente llega en `X-Forwarded-For`; sin esto el
  // límite de peticiones contaría a todos los usuarios como una sola IP. Solo se
  // confía en ese número de saltos: lo que el cliente escriba antes se ignora.
  const proxies = Number(config.get<string>('TRUST_PROXY', '0'));
  if (proxies > 0) {
    (app.getHttpAdapter().getInstance() as Express).set('trust proxy', proxies);
  }

  app.use(helmet({ crossOriginResourcePolicy: { policy: 'cross-origin' } }));
  // Query, body y respuesta viajan cifrados (ver common/crypto). El JSON se parsea aquí para
  // descifrarlo antes que Nest.
  app.use(
    json({ limit: JSON_BODY_LIMIT }),
    payloadEncryption({
      privateKey: config.getOrThrow<string>('PAYLOAD_PRIVATE_KEY'),
      required: config.get<string>('PAYLOAD_ENCRYPTION_REQUIRED') === 'true',
    }),
  );
  app.useWebSocketAdapter(new WsAdapter(app));
  app.setGlobalPrefix('api');
  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      forbidNonWhitelisted: true,
      transform: true,
    }),
  );
}

export function swaggerEnabled(config: ConfigService): boolean {
  const value = config.get<string>('SWAGGER_ENABLED');
  if (value === 'true' || value === 'false') return value === 'true';
  return config.get<string>('NODE_ENV') !== 'production';
}

async function bootstrap() {
  // El parser de JSON lo pone `configureApp` con su propio límite.
  const app = await NestFactory.create<NestExpressApplication>(AppModule, {
    bodyParser: false,
  });
  const config = app.get(ConfigService);
  app.enableShutdownHooks();
  app.enableCors({
    origin: config
      .get<string>('CORS_ORIGIN', 'http://localhost:4200')
      .split(',')
      .map((origin) => origin.trim()),
  });
  configureApp(app);

  // La documentación expone el mapa completo del API: en producción va apagada
  // salvo que se pida con SWAGGER_ENABLED=true.
  const docs = swaggerEnabled(config);
  if (docs) {
    const document = SwaggerModule.createDocument(
      app,
      new DocumentBuilder()
        .setTitle('Nítido API')
        .setDescription('Análisis postural y seguimiento optometrista')
        .setVersion('1.0')
        .addBearerAuth()
        .build(),
    );
    SwaggerModule.setup('api/docs', app, document);
  }

  const port = Number(config.get<string>('PORT', '3000'));
  await app.listen(port);
  new Logger('Bootstrap').log(
    `API en http://localhost:${port}/api${docs ? ` · Docs en http://localhost:${port}/api/docs` : ''}`,
  );
}

// Solo arranca el servidor cuando se ejecuta directamente, no al importarlo en pruebas.
if (require.main === module) {
  void bootstrap();
}
