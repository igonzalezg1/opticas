/**
 * Óptica de demostración para ver el portal y el sistema con datos:
 *
 *   SEED_DEMO_PASSWORD=<contraseña de 12+> npm run seed:demo
 *
 * En el servidor la llama `prepare` cuando `SEED_DEMO=true`. Corre una sola vez: si la óptica
 * ya existe no hace nada.
 */
import * as bcrypt from 'bcryptjs';
import sharp from 'sharp';
import { DataSource, EntityManager } from 'typeorm';
import { Branch } from '../branches/branch.entity';
import { addDays, addMonths, localDate } from '../common/dates';
import { BCRYPT_ROUNDS } from '../common/passwords';
import { FollowUp } from '../crm/follow-up.entity';
import { Exam } from '../exams/exam.entity';
import {
  Product,
  ProductGender,
  ProductKind,
} from '../inventory/product.entity';
import { Stock } from '../inventory/stock.entity';
import { Image } from '../media/image.entity';
import { Optica } from '../opticas/optica.entity';
import { Patient } from '../patients/patient.entity';
import { User, UserRole } from '../users/user.entity';
import dataSource from './data-source';

const SLUG = 'optica-vista-clara';
export const DEMO_EMAIL = 'demo@nitido.zelunko.com';

interface DemoProduct {
  kind: ProductKind;
  name: string;
  brand: string;
  model: string;
  color: string;
  hex: string;
  size?: string;
  material?: string;
  shape?: 'round' | 'square' | 'aviator';
  gender?: ProductGender;
  price: number;
  cost: number;
  stock: [number, number];
  description: string;
}

const PRODUCTS: DemoProduct[] = [
  {
    kind: 'frame',
    name: 'Armazón Lisboa',
    brand: 'Vista Clara',
    model: 'Lisboa 52',
    color: 'Carey',
    hex: '#8a5a2b',
    size: '52-18-140',
    material: 'Acetato',
    shape: 'round',
    gender: 'unisex',
    price: 1890,
    cost: 720,
    stock: [4, 2],
    description: 'Armazón redondo de acetato, ligero y con bisagra flexible.',
  },
  {
    kind: 'frame',
    name: 'Armazón Oslo',
    brand: 'Vista Clara',
    model: 'Oslo 54',
    color: 'Negro mate',
    hex: '#22202b',
    size: '54-17-145',
    material: 'Acetato',
    shape: 'square',
    gender: 'men',
    price: 1690,
    cost: 640,
    stock: [6, 3],
    description: 'Armazón rectangular clásico para uso diario.',
  },
  {
    kind: 'frame',
    name: 'Armazón Siena',
    brand: 'Nórdica',
    model: 'Siena 50',
    color: 'Vino',
    hex: '#7a1f3d',
    size: '50-19-140',
    material: 'Acetato',
    shape: 'round',
    gender: 'women',
    price: 2190,
    cost: 860,
    stock: [2, 1],
    description: 'Armazón redondo en tono vino con varillas delgadas.',
  },
  {
    kind: 'frame',
    name: 'Armazón Kioto',
    brand: 'Nórdica',
    model: 'Kioto 51',
    color: 'Dorado',
    hex: '#b8892b',
    size: '51-20-145',
    material: 'Metal',
    shape: 'aviator',
    gender: 'unisex',
    price: 2490,
    cost: 980,
    stock: [3, 0],
    description: 'Armazón metálico delgado con plaquetas ajustables.',
  },
  {
    kind: 'frame',
    name: 'Armazón Pinto',
    brand: 'Peques',
    model: 'Pinto 44',
    color: 'Azul',
    hex: '#2a5db0',
    size: '44-16-125',
    material: 'TR-90',
    shape: 'square',
    gender: 'kids',
    price: 1290,
    cost: 480,
    stock: [5, 2],
    description: 'Armazón flexible y resistente para niñas y niños.',
  },
  {
    kind: 'sunglasses',
    name: 'Lente de sol Costa',
    brand: 'Vista Clara',
    model: 'Costa 56',
    color: 'Negro',
    hex: '#15131c',
    size: '56-17-145',
    material: 'Acetato',
    shape: 'square',
    gender: 'unisex',
    price: 1590,
    cost: 610,
    stock: [5, 4],
    description: 'Lente de sol polarizado con protección UV400.',
  },
  {
    kind: 'sunglasses',
    name: 'Lente de sol Piloto',
    brand: 'Nórdica',
    model: 'Piloto 58',
    color: 'Plata',
    hex: '#8d93a3',
    size: '58-14-140',
    material: 'Metal',
    shape: 'aviator',
    gender: 'unisex',
    price: 1990,
    cost: 790,
    stock: [1, 3],
    description: 'Estilo aviador con mica degradada y protección UV400.',
  },
  {
    kind: 'accessory',
    name: 'Estuche rígido',
    brand: 'Vista Clara',
    model: 'Estuche R1',
    color: 'Violeta',
    hex: '#33207a',
    price: 190,
    cost: 60,
    stock: [20, 12],
    description: 'Estuche rígido con paño de microfibra.',
  },
];

const frameSvg = (
  hex: string,
  shape: DemoProduct['shape'],
  tinted: boolean,
) => {
  const lens = (x: number) =>
    shape === 'square'
      ? `<rect x="${x - 150}" y="230" width="300" height="210" rx="46"/>`
      : shape === 'aviator'
        ? `<path d="M${x - 150} 250 q150 -40 300 0 q10 190 -150 200 q-160 -10 -150 -200z"/>`
        : `<circle cx="${x}" cy="335" r="140"/>`;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1000 700">
  <rect width="1000" height="700" fill="#f7f6fb"/>
  <g fill="${tinted ? '#2b2740' : '#ffffff'}" fill-opacity="${tinted ? 0.85 : 0.6}" stroke="${hex}" stroke-width="26" stroke-linejoin="round">
    ${lens(300)}${lens(700)}
  </g>
  <path d="M440 320 q60 -50 120 0" fill="none" stroke="${hex}" stroke-width="24" stroke-linecap="round"/>
  <path d="M150 300 l-90 -30 M850 300 l90 -30" fill="none" stroke="${hex}" stroke-width="24" stroke-linecap="round"/>
</svg>`;
};

const caseSvg = (hex: string) =>
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1000 700">
  <rect width="1000" height="700" fill="#f7f6fb"/>
  <rect x="210" y="220" width="580" height="260" rx="130" fill="${hex}"/>
  <path d="M210 350 h580" stroke="#ffffff" stroke-opacity="0.35" stroke-width="10"/>
</svg>`;

async function picture(
  manager: EntityManager,
  opticaId: number,
  product: DemoProduct,
): Promise<string> {
  const svg =
    product.kind === 'accessory'
      ? caseSvg(product.hex)
      : frameSvg(product.hex, product.shape, product.kind === 'sunglasses');
  const { data, info } = await sharp(Buffer.from(svg))
    .webp({ quality: 86 })
    .toBuffer({ resolveWithObject: true });
  const image = await manager.save(
    manager.create(Image, {
      opticaId,
      data,
      width: info.width,
      height: info.height,
    }),
  );
  return image.id;
}

export async function seedDemo(
  connection: DataSource,
  password: string,
): Promise<boolean> {
  if (password.length < 12 || password.length > 72) {
    throw new Error('SEED_DEMO_PASSWORD debe tener entre 12 y 72 caracteres');
  }
  if (await connection.getRepository(Optica).existsBy({ slug: SLUG })) {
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

    for (const item of PRODUCTS) {
      const product = await manager.save(
        manager.create(Product, {
          opticaId: optica.id,
          kind: item.kind,
          name: item.name,
          brand: item.brand,
          model: item.model,
          color: item.color,
          size: item.size ?? null,
          material: item.material ?? null,
          shape: item.shape ?? null,
          gender: item.gender ?? null,
          description: item.description,
          price: item.price,
          cost: item.cost,
          published: true,
          imageIds: [await picture(manager, optica.id, item)],
        }),
      );
      await manager.save(
        branches.map((branch, index) =>
          manager.create(Stock, {
            opticaId: optica.id,
            branchId: branch.id,
            productId: product.id,
            quantity: item.stock[index],
            minQuantity: 2,
          }),
        ),
      );
    }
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
