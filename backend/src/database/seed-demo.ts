/**
 * Óptica de demostración para ver el portal y el sistema con datos:
 *
 *   SEED_DEMO_PASSWORD=<contraseña de 12+> npm run seed:demo
 *
 * En el servidor la llama `prepare` cuando `SEED_DEMO=true`. Se puede correr varias veces: si la
 * óptica ya existe solo agrega los productos de `demo-catalog.ts` que falten, y si el cliente de
 * demostración ya existe no lo duplica.
 */
import * as bcrypt from 'bcryptjs';
import { DataSource } from 'typeorm';
import { zonedInstant } from '../appointments/zoned-time';
import { Appointment } from '../appointments/appointment.entity';
import { Branch } from '../branches/branch.entity';
import { addDays, addMonths, localDate } from '../common/dates';
import { BCRYPT_ROUNDS } from '../common/passwords';
import { FollowUp } from '../crm/follow-up.entity';
import { ProspectsService } from '../crm/prospects.service';
import { Exam } from '../exams/exam.entity';
import type { MailQueueService } from '../mail/mail-queue.service';
import { InboxService } from '../inbox/inbox.service';
import { UserNotification } from '../inbox/user-notification.entity';
import { Product } from '../inventory/product.entity';
import { Stock } from '../inventory/stock.entity';
import { StockService } from '../inventory/stock.service';
import { Optica } from '../opticas/optica.entity';
import { Patient } from '../patients/patient.entity';
import { ReservationMessage } from '../portal/reservation-message.entity';
import { Reservation } from '../portal/reservation.entity';
import { newReservationCode } from '../portal/reservations.service';
import type { RealtimeService } from '../realtime/realtime.service';
import { User, UserRole } from '../users/user.entity';
import dataSource from './data-source';
import { seedDemoCatalog } from './demo-catalog';

const SLUG = 'optica-vista-clara';
export const DEMO_EMAIL = 'demo@nitido.zelunko.com';
export const DEMO_CUSTOMER_EMAIL = 'cliente@nitido.zelunko.com';

const HOUR = 3_600_000;

export interface SeedDemoResult {
  opticaCreated: boolean;
  customerCreated: boolean;
}

/**
 * Cliente de demostración del portal con un armazón apartado en Centro, un chat y una cita para
 * recogerlo mañana a mediodía. Regresa `false` si ya existía o no hay un armazón disponible.
 */
async function seedDemoCustomer(
  connection: DataSource,
  optica: Optica,
  passwordHash: string,
): Promise<boolean> {
  const users = connection.getRepository(User);
  if (await users.existsBy({ email: DEMO_CUSTOMER_EMAIL })) return false;
  const owner = await users.findOneByOrFail({ email: DEMO_EMAIL });
  const branch = await connection.getRepository(Branch).findOneBy({
    opticaId: optica.id,
    name: 'Centro',
  });
  if (!branch) return false;
  const frame = await connection
    .getRepository(Product)
    .createQueryBuilder('p')
    .innerJoin(Stock, 's', 's.productId = p.id AND s.branchId = :branchId', {
      branchId: branch.id,
    })
    .where("p.opticaId = :opticaId AND p.kind = 'frame' AND p.active = true", {
      opticaId: optica.id,
    })
    .andWhere('p.published = true AND p.tracksStock = true')
    .andWhere('s.quantity - s.reserved > 0')
    .orderBy('p.id', 'ASC')
    .getOne();
  if (!frame) return false;

  const realtime = {
    publish: () => undefined,
    afterCommit: () => undefined,
  } as unknown as RealtimeService;
  const stock = new StockService(
    connection,
    realtime,
    new InboxService(connection.getRepository(UserNotification), realtime, {
      enqueue: () => Promise.resolve(),
    } as unknown as MailQueueService),
  );
  const now = new Date();
  await stock.transaction(async (manager) => {
    const customer = await manager.save(
      manager.create(User, {
        name: 'Mariana Solís',
        email: DEMO_CUSTOMER_EMAIL,
        passwordHash,
        role: UserRole.Customer,
        phone: '3398765432',
        emailVerifiedAt: now,
        termsAcceptedAt: now,
      }),
    );
    const startsAt = zonedInstant(
      addDays(localDate(now, branch.timezone), 1),
      12 * 60,
      branch.timezone,
    );
    const defaultExpiry = new Date(
      now.getTime() + optica.reservationHours * HOUR,
    );
    const expiresAt =
      startsAt < defaultExpiry
        ? defaultExpiry
        : new Date(now.getTime() + 72 * HOUR);
    const reservation = await manager.save(
      manager.create(Reservation, {
        opticaId: optica.id,
        branchId: branch.id,
        productId: frame.id,
        quantity: 1,
        code: newReservationCode(),
        price: frame.price,
        customerUserId: customer.id,
        customerName: customer.name,
        customerPhone: '3398765432',
        customerEmail: customer.email,
        note: null,
        status: 'confirmed',
        expiresAt,
        confirmedAt: now,
        privacyAcceptedAt: now,
      }),
    );
    await stock.reserve(manager, {
      opticaId: optica.id,
      branchId: branch.id,
      productId: frame.id,
      quantity: 1,
      note: reservation.code,
      refType: 'reservation',
      refId: reservation.id,
    });
    const patient = await new ProspectsService().upsertByPhone(manager, {
      opticaId: optica.id,
      branchId: branch.id,
      name: customer.name,
      phone: '3398765432',
      email: customer.email,
      source: 'portal',
      privacyAcceptedAt: now,
    });
    reservation.patientId = patient.id;
    await manager.save(reservation);
    await new ProspectsService().scheduleFollowUp(manager, {
      opticaId: optica.id,
      branchId: branch.id,
      patientId: patient.id,
      type: 'reservation',
      dueOn: localDate(now, branch.timezone),
      note: `Apartado ${reservation.code}: ${frame.name}`,
      refType: 'reservation',
      refId: reservation.id,
    });
    await manager.save(
      manager.create(Appointment, {
        opticaId: optica.id,
        branchId: branch.id,
        patientId: patient.id,
        startsAt,
        endsAt: new Date(startsAt.getTime() + 30 * 60_000),
        type: 'pickup',
        status: 'scheduled',
        notes: `Recoger apartado ${reservation.code}`,
        reservationId: reservation.id,
        createdByUserId: customer.id,
      }),
    );
    const chat: [ReservationMessage['sender'], number, string, boolean][] = [
      [
        'customer',
        customer.id,
        'Hola, ¿me pueden guardar el armazón hasta mañana al mediodía?',
        true,
      ],
      [
        'optica',
        owner.id,
        'Claro, ya quedó confirmado. Te esperamos en la sucursal Centro.',
        true,
      ],
      ['customer', customer.id, 'Perfecto, paso mañana a mediodía.', false],
    ];
    for (const [index, [sender, senderUserId, body, read]] of chat.entries()) {
      const sentAt = new Date(
        now.getTime() - (chat.length - index) * 5 * 60_000,
      );
      await manager.save(
        manager.create(ReservationMessage, {
          reservationId: reservation.id,
          opticaId: optica.id,
          sender,
          senderUserId,
          body,
          readAt: read ? sentAt : null,
          createdAt: sentAt,
        }),
      );
    }
  });
  return true;
}

/** Avisos de ejemplo para la óptica y el cliente de demostración, coherentes con su apartado. */
async function seedDemoNotifications(
  connection: DataSource,
  optica: Optica,
): Promise<void> {
  const users = connection.getRepository(User);
  const customer = await users.findOneBy({ email: DEMO_CUSTOMER_EMAIL });
  const owner = await users.findOneBy({ email: DEMO_EMAIL });
  if (!customer || !owner) return;
  const reservation = await connection.getRepository(Reservation).findOne({
    where: { customerUserId: customer.id, opticaId: optica.id },
    order: { id: 'ASC' },
  });
  if (!reservation) return;
  const notifications = connection.getRepository(UserNotification);
  if (
    await notifications.existsBy({
      userId: owner.id,
      refType: 'reservation',
      refId: reservation.id,
    })
  ) {
    return;
  }
  const [product, branch] = await Promise.all([
    connection.getRepository(Product).findOneByOrFail({
      id: reservation.productId,
    }),
    connection.getRepository(Branch).findOneByOrFail({
      id: reservation.branchId,
    }),
  ]);
  const pickup = await connection
    .getRepository(Appointment)
    .findOneBy({ reservationId: reservation.id });
  const now = Date.now();
  const ago = (minutes: number) => new Date(now - minutes * 60_000);
  const data = { code: reservation.code, branchId: reservation.branchId };
  const ref = { opticaId: optica.id, refType: 'reservation', data };
  await notifications.save([
    notifications.create({
      ...ref,
      userId: owner.id,
      type: 'reservation.new',
      title: `Apartado nuevo ${reservation.code}`,
      body: `${customer.name} apartó ${product.name} en ${branch.name}.`,
      refId: reservation.id,
      readAt: ago(30),
      createdAt: ago(60),
    }),
    ...(pickup
      ? [
          notifications.create({
            opticaId: optica.id,
            userId: owner.id,
            type: 'appointment.scheduled',
            title: `Cita para recoger: ${reservation.code}`,
            body: `${customer.name} agendó su cita para recoger ${reservation.code}.`,
            refType: 'appointment',
            refId: pickup.id,
            data,
            createdAt: ago(20),
          }),
        ]
      : []),
    notifications.create({
      ...ref,
      userId: owner.id,
      type: 'reservation.message',
      title: `Mensaje nuevo en ${reservation.code}`,
      body: `${customer.name}: Perfecto, paso mañana a mediodía.`,
      refId: reservation.id,
      dedupeKey: `chat:${reservation.id}`,
      createdAt: ago(5),
    }),
    notifications.create({
      ...ref,
      userId: customer.id,
      type: 'reservation.confirmed',
      title: 'Apartado confirmado',
      body: `${optica.name} confirmó tu apartado ${reservation.code}. Te esperamos en ${branch.name}.`,
      refId: reservation.id,
      createdAt: ago(25),
    }),
    notifications.create({
      ...ref,
      userId: customer.id,
      type: 'reservation.message',
      title: `${optica.name} te escribió`,
      body: `Sobre tu apartado ${reservation.code}: Claro, ya quedó confirmado. Te esperamos en la sucursal Centro.`,
      refId: reservation.id,
      readAt: ago(8),
      createdAt: ago(10),
    }),
  ]);
}

export async function seedDemo(
  connection: DataSource,
  password: string,
): Promise<SeedDemoResult> {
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
    const customerCreated = await seedDemoCustomer(
      connection,
      existing,
      await bcrypt.hash(password, BCRYPT_ROUNDS),
    );
    await seedDemoNotifications(connection, existing);
    return { opticaCreated: false, customerCreated };
  }

  const created = await connection.transaction(async (manager) => {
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
    return optica;
  });
  const customerCreated = await seedDemoCustomer(
    connection,
    created,
    await bcrypt.hash(password, BCRYPT_ROUNDS),
  );
  await seedDemoNotifications(connection, created);
  return { opticaCreated: true, customerCreated };
}

if (require.main === module) {
  void (async () => {
    await dataSource.initialize();
    const result = await seedDemo(
      dataSource,
      process.env.SEED_DEMO_PASSWORD ?? '',
    );
    console.log(
      result.opticaCreated
        ? `Óptica de demostración creada. Entra con ${DEMO_EMAIL}`
        : 'La óptica de demostración ya existía',
    );
    if (result.customerCreated) {
      console.log(`Cliente de demostración creado: ${DEMO_CUSTOMER_EMAIL}`);
    }
    await dataSource.destroy();
  })().catch((error: unknown) => {
    console.error(error);
    process.exit(1);
  });
}
