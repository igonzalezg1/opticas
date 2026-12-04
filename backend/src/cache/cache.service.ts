import { Injectable, Logger, OnModuleDestroy } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { createHash } from 'crypto';
import Redis from 'ioredis';

const PREFIX = 'nitido';

/**
 * Caché compartido por todas las instancias del API (Redis). Es opcional y nunca tumba una
 * petición: sin `REDIS_URL`, o si Redis no responde, cada consulta va directo a la base.
 *
 * Cada `scope` lleva una generación: `invalidate` la sube y lo guardado con la anterior deja
 * de leerse (se borra solo al vencer). Así no hay que saber qué llaves dependen de qué dato.
 */
@Injectable()
export class CacheService implements OnModuleDestroy {
  private readonly logger = new Logger(CacheService.name);
  private readonly redis: Redis | null;
  private down = false;

  constructor(config: ConfigService) {
    const url = config.get<string>('REDIS_URL');
    if (!url) {
      this.redis = null;
      return;
    }
    this.redis = new Redis(url, {
      // Con Redis caído las lecturas fallan de inmediato en vez de esperar a que vuelva.
      enableOfflineQueue: false,
      maxRetriesPerRequest: 1,
      connectTimeout: 2_000,
      commandTimeout: 500,
      retryStrategy: (attempt) => Math.min(attempt * 200, 5_000),
    });
    this.redis.on('ready', () => {
      this.logger.log(this.down ? 'Redis volvió' : 'Caché en Redis activo');
      this.down = false;
    });
    this.redis.on('error', (error) => this.failed(error));
  }

  get enabled(): boolean {
    return this.redis !== null;
  }

  onModuleDestroy(): void {
    // `quit` espera a un Redis que quizá no está; `disconnect` corta y deja de reintentar.
    this.redis?.disconnect();
  }

  /** Lo guardado para `key` si sigue vigente; si no, lo carga con `load` y lo guarda `ttlSeconds`. */
  async remember<T>(
    scope: string,
    key: unknown,
    ttlSeconds: number,
    load: () => Promise<T>,
  ): Promise<T> {
    const redis = this.redis;
    if (!redis) return load();
    let entry: string | null = null;
    try {
      const generation = (await redis.get(this.generationKey(scope))) ?? '0';
      const digest = createHash('sha256')
        .update(JSON.stringify(key))
        .digest('base64url');
      entry = `${PREFIX}:${scope}:${generation}:${digest}`;
      const hit = await redis.get(entry);
      if (hit !== null) return JSON.parse(hit) as T;
    } catch (error) {
      this.failed(error);
    }
    const value = await load();
    if (entry && value !== undefined) {
      redis
        .set(entry, JSON.stringify(value), 'EX', ttlSeconds)
        .catch((error) => this.failed(error));
    }
    return value;
  }

  async invalidate(scope: string): Promise<void> {
    try {
      await this.redis?.incr(this.generationKey(scope));
    } catch (error) {
      this.failed(error);
    }
  }

  private generationKey(scope: string): string {
    return `${PREFIX}:generation:${scope}`;
  }

  private failed(error: unknown): void {
    if (this.down) return;
    this.down = true;
    this.logger.warn(
      `Redis no responde; se consulta directo a la base: ${String(error)}`,
    );
  }
}
