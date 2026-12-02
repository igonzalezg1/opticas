import { ConfigService } from '@nestjs/config';
import type { TypeOrmModuleOptions } from '@nestjs/typeorm';
import { join } from 'node:path';
import { Client } from 'pg';

export async function databaseOptions(
  config: ConfigService,
): Promise<TypeOrmModuleOptions> {
  const connection = {
    host: config.get<string>('DB_HOST', '127.0.0.1'),
    port: Number(config.get<string>('DB_PORT', '5432')),
    user: config.getOrThrow<string>('DB_USER'),
    password: config.get<string>('DB_PASSWORD', ''),
  };
  const database = config.getOrThrow<string>('DB_NAME');
  const synchronize = config.get<string>('DB_SYNCHRONIZE', 'true') === 'true';

  // En desarrollo y pruebas la base se crea sola; en producción debe existir ya.
  if (synchronize) {
    const server = new Client({ ...connection, database: 'postgres' });
    await server.connect();
    const existing = await server.query(
      'SELECT 1 FROM pg_database WHERE datname = $1',
      [database],
    );
    // `validateEnv` garantiza que el nombre solo tiene letras, números y guion bajo.
    if (!existing.rowCount) await server.query(`CREATE DATABASE "${database}"`);
    await server.end();
  }

  return {
    type: 'postgres',
    host: connection.host,
    port: connection.port,
    username: connection.user,
    password: connection.password,
    database,
    autoLoadEntities: true,
    synchronize,
    dropSchema: config.get<string>('DB_DROP_SCHEMA') === 'true',
    // Con `DB_SYNCHRONIZE=false` el esquema lo llevan las migraciones (`npm run db:prepare`).
    migrations: [join(__dirname, '..', 'migrations', '*.js')],
    // Conexiones por instancia del API; entre todas no deben pasar de `max_connections`.
    extra: { max: Number(config.get<string>('DB_POOL_SIZE', '20')) },
  };
}
