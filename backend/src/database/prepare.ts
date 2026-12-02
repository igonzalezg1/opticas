/**
 * Deja la base lista antes de arrancar el API en producción:
 *
 *   npm run db:prepare
 *
 * Aplica las migraciones pendientes y, si vienen `ADMIN_EMAIL` y `ADMIN_PASSWORD`,
 * se asegura de que exista ese administrador. Con `SEED_DEMO=true` y `SEED_DEMO_PASSWORD` crea la
 * óptica y el cliente de demostración si no existen. Corre una sola vez por despliegue,
 * no en cada instancia: así varias instancias no intentan migrar a la vez.
 *
 * Con `DB_RESET_ON_DEPLOY=true` primero BORRA todos los datos. Es para un entorno
 * de pruebas; en producción real debe ir en false.
 */
import * as bcrypt from 'bcryptjs';
import { DataSource } from 'typeorm';
import { BCRYPT_ROUNDS } from '../common/passwords';
import { User, UserRole } from '../users/user.entity';
import dataSource from './data-source';
import { DEMO_CUSTOMER_EMAIL, DEMO_EMAIL, seedDemo } from './seed-demo';

async function ensureAdmin(connection: DataSource): Promise<void> {
  const email = process.env.ADMIN_EMAIL?.trim().toLowerCase();
  const password = process.env.ADMIN_PASSWORD ?? '';
  if (!email || !password) return;
  if (password.length < 12 || password.length > 72) {
    throw new Error('ADMIN_PASSWORD debe tener entre 12 y 72 caracteres');
  }

  const users = connection.getRepository(User);
  if (await users.findOneBy({ email })) return;
  await users.save(
    users.create({
      name: process.env.ADMIN_NAME?.trim() || 'Administrador',
      email,
      passwordHash: await bcrypt.hash(password, BCRYPT_ROUNDS),
      role: UserRole.Admin,
      emailVerifiedAt: new Date(),
    }),
  );
  console.log(`Administrador creado: ${email}`);
}

async function main(): Promise<void> {
  await dataSource.initialize();
  if (process.env.DB_RESET_ON_DEPLOY === 'true') {
    console.warn('DB_RESET_ON_DEPLOY=true: se borran todos los datos');
    await dataSource.dropDatabase();
  }
  const applied = await dataSource.runMigrations();
  console.log(
    applied.length
      ? `Migraciones aplicadas: ${applied.map((migration) => migration.name).join(', ')}`
      : 'El esquema ya estaba al día',
  );
  await ensureAdmin(dataSource);
  if (process.env.SEED_DEMO === 'true') {
    const seeded = await seedDemo(
      dataSource,
      process.env.SEED_DEMO_PASSWORD ?? '',
    );
    if (seeded.opticaCreated) {
      console.log(`Óptica de demostración creada: ${DEMO_EMAIL}`);
    }
    if (seeded.customerCreated) {
      console.log(`Cliente de demostración creado: ${DEMO_CUSTOMER_EMAIL}`);
    }
  }
  await dataSource.destroy();
}

main().catch((error: unknown) => {
  console.error(error);
  process.exit(1);
});
