/**
 * Óptica de demostración para ver el portal y el sistema con datos:
 *
 *   SEED_DEMO_PASSWORD=<contraseña de 12+> npm run seed:demo
 *
 * En el servidor la llama `prepare` cuando `SEED_DEMO=true`. Se puede correr varias veces: si la
 * óptica ya existe solo agrega los productos de `demo-catalog.ts` que falten.
 */
import * as bcrypt from 'bcryptjs';
import { DataSource } from 'typeorm';
import { Branch } from '../branches/branch.entity';
import { addDays, addMonths, localDate } from '../common/dates';
import { BCRYPT_ROUNDS } from '../common/passwords';
import { FollowUp } from '../crm/follow-up.entity';
import { Exam } from '../exams/exam.entity';
import { Product } from '../inventory/product.entity';
import { Optica } from '../opticas/optica.entity';
import { Patient } from '../patients/patient.entity';
import { User, UserRole } from '../users/user.entity';
import dataSource from './data-source';
import { seedDemoCatalog } from './demo-catalog';

const SLUG = 'optica-vista-clara';
export const DEMO_EMAIL = 'demo@nitido.zelunko.com';

export async function seedDemo(
  connection: DataSource,
  password: string,
): Promise<boolean> {
  if (password.length < 12 || password.length > 72) {
    throw new Error('SEED_DEMO_PASSWORD debe tener entre 12 y 72 caracteres');
  }
  const existing = await connection
    .getRepository(Optica)
    .findOneBy({ slug: SLUG });
  if (existing) {
    // La óptica ya estaba: solo se agregan los productos nuevos del catálogo.
    await connection.transaction(async (manager) => {
      const branches = await manager.find(Branch, {
        where: { opticaId: existing.id, active: true },
        order: { id: 'ASC' },
      });
      await seedDemoCatalog(manager, existing.id, branches);
    });
    return false;
  }

  await connection.transaction(async (manager) => {
    const optica = await manager.save(
      manager.create(Optica, {
        name: 'Óptica Vista Clara',
        slug: SLUG,
        joinCode: 'DEMO-2026',
        timezone: 'America/Mexico_City',
        description:
          'Óptica de demostración de Nítido. Armazones, lentes de sol y examen de la vista con optometrista.',
        phone: '3336150000',
        whatsapp: '3336150000',
        contactEmail: DEMO_EMAIL,
        published: true,
      }),
    );
    const branches = await manager.save([
      manager.create(Branch, {
        opticaId: optica.id,
        name: 'Centro',
        street: 'Av. Juárez 120',
        neighborhood: 'Centro',
        city: 'Guadalajara',
        state: 'JAL',
        postalCode: '44100',
        phone: '3336150000',
        whatsapp: '3336150000',
        hours: 'Lun a sáb 10:00–19:00',
        latitude: 20.6752,
        longitude: -103.3473,
        timezone: 'America/Mexico_City',
      }),
      manager.create(Branch, {
        opticaId: optica.id,
        name: 'Zapopan',
        street: 'Av. Patria 845',
        neighborhood: 'Jardines Universidad',
        city: 'Zapopan',
        state: 'JAL',
        postalCode: '45110',
        phone: '3336150001',
        whatsapp: '3336150001',
        hours: 'Lun a dom 11:00–20:00',
        latitude: 20.6736,
        longitude: -103.4156,
        timezone: 'America/Mexico_City',
      }),
    ]);

    const passwordHash = await bcrypt.hash(password, BCRYPT_ROUNDS);
    const owner = await manager.save(
      manager.create(User, {
        name: 'Ana Morales',
        email: DEMO_EMAIL,
        passwordHash,
        role: UserRole.Owner,
        opticaId: optica.id,
        emailVerifiedAt: new Date(),
        termsAcceptedAt: new Date(),
      }),
    );

    await seedDemoCatalog(manager, optica.id, branches);
    await manager.save(
      manager.create(Product, {
        opticaId: optica.id,
        kind: 'service',
        name: 'Examen de la vista',
        price: 250,
        tracksStock: false,
        description: 'Examen completo con optometrista.',
      }),
    );

    const today = localDate(new Date(), 'America/Mexico_City');
    const patient = await manager.save(
      manager.create(Patient, {
        opticaId: optica.id,
        branchId: branches[0].id,
        firstName: 'Carlos',
        lastName: 'Ramírez López',
        phone: '3312345678',
        email: 'carlos@example.com',
        birthDate: '1988-03-14',
        gender: 'male',
        occupation: 'Contador',
        city: 'Guadalajara',
        state: 'JAL',
        history: { usesGlasses: true, screenHours: 9 },
        privacyAcceptedAt: new Date(),
      }),
    );
    const exam = await manager.save(
      manager.create(Exam, {
        opticaId: optica.id,
        branchId: branches[0].id,
        patientId: patient.id,
        optometristId: owner.id,
        examinedAt: new Date(),
        reason: 'Visión borrosa de lejos',
        acuity: { odUncorrected: '20/60', osUncorrected: '20/50' },
        prescription: {
          od: { sphere: -2.25, cylinder: -0.75, axis: 180, add: null },
          os: { sphere: -1.75, cylinder: -0.5, axis: 175, add: null },
          pdFar: 63,
        },
        diagnosis: 'Miopía con astigmatismo',
        recommendation: 'Monofocal con antirreflejante y filtro de luz azul',
        nextExamOn: addMonths(today, 12),
      }),
    );
    await manager.save([
      manager.create(FollowUp, {
        opticaId: optica.id,
        branchId: branches[0].id,
        patientId: patient.id,
        type: 'annual_exam',
        dueOn: addMonths(today, 12),
        note: 'Revisión anual',
        refType: 'exam',
        refId: exam.id,
      }),
      manager.create(FollowUp, {
        opticaId: optica.id,
        branchId: branches[0].id,
        patientId: patient.id,
        type: 'custom',
        dueOn: addDays(today, 0),
        note: 'Llamar para ofrecer segundo par con descuento',
      }),
    ]);
  });
  return true;
}

if (require.main === module) {
  void (async () => {
    await dataSource.initialize();
    const created = await seedDemo(
      dataSource,
      process.env.SEED_DEMO_PASSWORD ?? '',
    );
    console.log(
      created
        ? `Óptica de demostración creada. Entra con ${DEMO_EMAIL}`
        : 'La óptica de demostración ya existía',
    );
    await dataSource.destroy();
  })().catch((error: unknown) => {
    console.error(error);
    process.exit(1);
  });
}
