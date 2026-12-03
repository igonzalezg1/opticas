import { Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { In, Repository, SelectQueryBuilder } from 'typeorm';
import { hasAccessSql } from '../billing/access.sql';
import { Branch } from '../branches/branch.entity';
import { MEXICO_STATES } from '../common/mexico';
import { Page, pageOf, toPage } from '../common/pagination';
import { likePattern } from '../inventory/like';
import { Product } from '../inventory/product.entity';
import { Stock } from '../inventory/stock.entity';
import { productTryOn, TRY_ON_KINDS, tryOnImageIds } from '../inventory/try-on';
import type { ProductTryOn } from '../inventory/try-on';
import { imageUrl, MediaService } from '../media/media.service';
import { Optica } from '../opticas/optica.entity';
import { SettingsService } from '../settings/settings.service';
import {
  GlobalCatalogQueryDto,
  OpticaCatalogQueryDto,
  OpticaDirectoryQueryDto,
  ProductSort,
} from './dto/public.dto';

export type AvailabilityStatus = 'available' | 'low' | 'out';

export interface PublicBranch {
  id: number;
  name: string;
  city: string | null;
  state: string | null;
  street: string | null;
  neighborhood: string | null;
  postalCode: string | null;
  phone: string | null;
  whatsapp: string | null;
  hours: string | null;
  latitude: number | null;
  longitude: number | null;
}

export interface PublicOptica {
  slug: string;
  name: string;
  description: string | null;
  logoUrl: string | null;
  branches: PublicBranch[];
  productCount: number;
}

export interface PublicOpticaProfile extends PublicOptica {
  phone: string | null;
  whatsapp: string | null;
  contactEmail: string | null;
  website: string | null;
  reservationHours: number;
}

export interface PublicProduct {
  id: number;
  kind: Product['kind'];
  name: string;
  brand: string | null;
  model: string | null;
  color: string | null;
  size: string | null;
  material: string | null;
  shape: string | null;
  gender: Product['gender'];
  description: string | null;
  price: number;
  images: { id: string; url: string }[];
  tryOn: ProductTryOn;
  reservable: boolean;
  optica: { slug: string; name: string };
  availability: {
    branchId: number;
    branchName: string;
    status: AvailabilityStatus;
    /** Piezas libres en la sucursal; `null` si el producto no lleva existencias. */
    available: number | null;
  }[];
  /** Suma de `available`; `null` si el producto no lleva existencias. */
  totalAvailable: number | null;
}

export interface PublicLocation {
  state: string;
  name: string;
  opticaCount: number;
  cities: string[];
}

const ELIGIBLE_BRANCH =
  'EXISTS (SELECT 1 FROM branches eb WHERE eb."opticaId" = o.id AND eb.active = true)';

export const availabilityOf = (
  available: number,
  tracksStock: boolean,
): AvailabilityStatus => {
  if (!tracksStock || available > 2) return 'available';
  return available > 0 ? 'low' : 'out';
};

export const publicBranch = (branch: Branch): PublicBranch => ({
  id: branch.id,
  name: branch.name,
  city: branch.city,
  state: branch.state,
  street: branch.street,
  neighborhood: branch.neighborhood,
  postalCode: branch.postalCode,
  phone: branch.phone,
  whatsapp: branch.whatsapp,
  hours: branch.hours,
  latitude: branch.latitude,
  longitude: branch.longitude,
});

@Injectable()
export class PublicCatalogService {
  constructor(
    @InjectRepository(Optica) private readonly opticas: Repository<Optica>,
    @InjectRepository(Branch) private readonly branches: Repository<Branch>,
    @InjectRepository(Product) private readonly products: Repository<Product>,
    @InjectRepository(Stock) private readonly stocks: Repository<Stock>,
    private readonly settings: SettingsService,
    private readonly media: MediaService,
  ) {}

  /** Con el cobro prendido, la óptica sin prueba ni plan vigente sale del portal. */
  private async paidUp(): Promise<string> {
    return (await this.settings.billingEnabled()) ? hasAccessSql('o') : 'TRUE';
  }

  private async visibleOpticas(): Promise<SelectQueryBuilder<Optica>> {
    return this.opticas
      .createQueryBuilder('o')
      .where('o.active = true AND o.published = true')
      .andWhere(ELIGIBLE_BRANCH)
      .andWhere(await this.paidUp());
  }

  async isVisible(opticaId: number): Promise<boolean> {
    return (await this.visibleOpticas())
      .andWhere('o.id = :opticaId', { opticaId })
      .getExists();
  }

  async findVisibleOptica(slug: string): Promise<Optica> {
    const optica = await (
      await this.visibleOpticas()
    )
      .andWhere('o.slug = :slug', { slug })
      .getOne();
    if (!optica) throw new NotFoundException('Óptica no encontrada');
    return optica;
  }

  private async productCounts(
    opticaIds: number[],
  ): Promise<Map<number, number>> {
    if (!opticaIds.length) return new Map();
    const rows = await this.products
      .createQueryBuilder('p')
      .select('p.opticaId', 'opticaId')
      .addSelect('COUNT(*)', 'total')
      .where('p.active = true AND p.published = true')
      .andWhere('p.opticaId IN (:...opticaIds)', { opticaIds })
      .groupBy('p.opticaId')
      .getRawMany<{ opticaId: number; total: string }>();
    return new Map(rows.map((row) => [row.opticaId, Number(row.total)]));
  }

  private activeBranches(opticaIds: number[]): Promise<Branch[]> {
    if (!opticaIds.length) return Promise.resolve([]);
    return this.branches.find({
      where: { opticaId: In(opticaIds), active: true },
      order: { id: 'ASC' },
    });
  }

  private opticaView(
    optica: Optica,
    branches: Branch[],
    counts: Map<number, number>,
  ): PublicOptica {
    return {
      slug: optica.slug,
      name: optica.name,
      description: optica.description,
      logoUrl: optica.logoImageId ? imageUrl(optica.logoImageId) : null,
      branches: branches
        .filter((branch) => branch.opticaId === optica.id)
        .map(publicBranch),
      productCount: counts.get(optica.id) ?? 0,
    };
  }

  async directory(query: OpticaDirectoryQueryDto): Promise<Page<PublicOptica>> {
    const { limit, skip } = pageOf(query);
    const builder = await this.visibleOpticas();
    if (query.state || query.city) {
      const conditions = ['xb."opticaId" = o.id', 'xb.active = true'];
      if (query.state) conditions.push('xb.state = :state');
      if (query.city) conditions.push('LOWER(xb.city) = LOWER(:city)');
      builder.andWhere(
        `EXISTS (SELECT 1 FROM branches xb WHERE ${conditions.join(' AND ')})`,
        { state: query.state, city: query.city?.trim() },
      );
    }
    if (query.q?.trim()) {
      builder.andWhere(
        `(o.name ILIKE :q OR EXISTS (SELECT 1 FROM branches qb WHERE qb."opticaId" = o.id AND qb.active = true AND qb.city ILIKE :q))`,
        { q: likePattern(query.q) },
      );
    }
    const [rows, total] = await builder
      .orderBy('o.name', 'ASC')
      .addOrderBy('o.id', 'ASC')
      .skip(skip)
      .take(limit)
      .getManyAndCount();
    const ids = rows.map((row) => row.id);
    const [branches, counts] = await Promise.all([
      this.activeBranches(ids),
      this.productCounts(ids),
    ]);
    return toPage(
      rows.map((row) => this.opticaView(row, branches, counts)),
      total,
      query,
    );
  }

  async locations(): Promise<PublicLocation[]> {
    const rows = await this.branches
      .createQueryBuilder('b')
      .innerJoin(Optica, 'o', 'o.id = b.opticaId')
      .select([
        'b.state AS state',
        'b.city AS city',
        'b.opticaId AS "opticaId"',
      ])
      .where('b.active = true AND o.active = true AND o.published = true')
      .andWhere('b.state IS NOT NULL')
      .andWhere(await this.paidUp())
      .getRawMany<{ state: string; city: string | null; opticaId: number }>();
    return MEXICO_STATES.flatMap((state) => {
      const own = rows.filter((row) => row.state === state.code);
      if (!own.length) return [];
      const cities = [
        ...new Set(own.map((row) => row.city?.trim()).filter(Boolean)),
      ] as string[];
      return [
        {
          state: state.code,
          name: state.name,
          opticaCount: new Set(own.map((row) => row.opticaId)).size,
          cities: cities.sort((a, b) => a.localeCompare(b, 'es')),
        },
      ];
    });
  }

  async profile(slug: string): Promise<PublicOpticaProfile> {
    const optica = await this.findVisibleOptica(slug);
    const [branches, counts] = await Promise.all([
      this.activeBranches([optica.id]),
      this.productCounts([optica.id]),
    ]);
    return {
      ...this.opticaView(optica, branches, counts),
      phone: optica.phone,
      whatsapp: optica.whatsapp,
      contactEmail: optica.contactEmail,
      website: optica.website,
      reservationHours: optica.reservationHours,
    };
  }

  async brands(slug: string): Promise<string[]> {
    const optica = await this.findVisibleOptica(slug);
    const rows = await this.products
      .createQueryBuilder('p')
      .select('DISTINCT p.brand', 'brand')
      .where('p.opticaId = :id AND p.active = true AND p.published = true', {
        id: optica.id,
      })
      .andWhere('p.brand IS NOT NULL')
      .getRawMany<{ brand: string }>();
    return rows
      .map((row) => row.brand)
      .sort((a, b) => a.localeCompare(b, 'es'));
  }

  private async visibleProducts(): Promise<SelectQueryBuilder<Product>> {
    return this.products
      .createQueryBuilder('p')
      .innerJoin(Optica, 'o', 'o.id = p.opticaId')
      .where('p.active = true AND p.published = true')
      .andWhere('o.active = true AND o.published = true')
      .andWhere(ELIGIBLE_BRANCH)
      .andWhere(await this.paidUp());
  }

  private filterProducts(
    builder: SelectQueryBuilder<Product>,
    query: OpticaCatalogQueryDto | GlobalCatalogQueryDto,
  ) {
    if (query.q?.trim()) {
      builder.andWhere(
        '(p.name ILIKE :q OR p.brand ILIKE :q OR p.model ILIKE :q)',
        { q: likePattern(query.q) },
      );
    }
    if (query.kind) builder.andWhere('p.kind = :kind', { kind: query.kind });
    if (query.gender) {
      builder.andWhere('p.gender = :gender', { gender: query.gender });
    }
    if (query.brand?.trim()) {
      builder.andWhere('LOWER(p.brand) = LOWER(:brand)', {
        brand: query.brand.trim(),
      });
    }
    if (query.tryOn) {
      builder.andWhere(
        'p."tryOnFrontImageId" IS NOT NULL AND p.kind IN (:...tryOnKinds)',
        { tryOnKinds: TRY_ON_KINDS },
      );
    }
    if (query.minPrice !== undefined) {
      builder.andWhere('p.price >= :minPrice', { minPrice: query.minPrice });
    }
    if (query.maxPrice !== undefined) {
      builder.andWhere('p.price <= :maxPrice', { maxPrice: query.maxPrice });
    }
  }

  private sortProducts(
    builder: SelectQueryBuilder<Product>,
    sort: ProductSort = 'recent',
  ) {
    if (sort === 'price_asc') builder.orderBy('p.price', 'ASC');
    else if (sort === 'price_desc') builder.orderBy('p.price', 'DESC');
    else builder.orderBy('p.createdAt', 'DESC');
    builder.addOrderBy('p.id', 'DESC');
  }

  private async productViews(products: Product[]): Promise<PublicProduct[]> {
    if (!products.length) return [];
    const opticaIds = [...new Set(products.map((p) => p.opticaId))];
    const [opticas, branches, stocks] = await Promise.all([
      this.opticas.find({
        where: { id: In(opticaIds) },
        select: { id: true, slug: true, name: true },
      }),
      this.activeBranches(opticaIds),
      this.stocks.findBy({ productId: In(products.map((p) => p.id)) }),
    ]);
    const tryOn = await this.media.tryOnImages(tryOnImageIds(products));
    return products.map((product) => {
      const optica = opticas.find((item) => item.id === product.opticaId)!;
      const availability = branches
        .filter((branch) => branch.opticaId === product.opticaId)
        .map((branch) => {
          const row = stocks.find(
            (item) =>
              item.productId === product.id && item.branchId === branch.id,
          );
          const free = Math.max(0, (row?.quantity ?? 0) - (row?.reserved ?? 0));
          return {
            branchId: branch.id,
            branchName: branch.name,
            status: availabilityOf(free, product.tracksStock),
            available: product.tracksStock ? free : null,
          };
        });
      return {
        id: product.id,
        kind: product.kind,
        name: product.name,
        brand: product.brand,
        model: product.model,
        color: product.color,
        size: product.size,
        material: product.material,
        shape: product.shape,
        gender: product.gender,
        description: product.description,
        price: product.price,
        images: product.imageIds.map((id) => ({ id, url: imageUrl(id) })),
        tryOn: productTryOn(product, tryOn),
        reservable: product.tracksStock,
        optica: { slug: optica.slug, name: optica.name },
        availability,
        totalAvailable: product.tracksStock
          ? availability.reduce((sum, item) => sum + (item.available ?? 0), 0)
          : null,
      };
    });
  }

  private async paged(
    builder: SelectQueryBuilder<Product>,
    query: OpticaCatalogQueryDto | GlobalCatalogQueryDto,
  ): Promise<Page<PublicProduct>> {
    const { limit, skip } = pageOf(query);
    this.sortProducts(builder, query.sort);
    const [rows, total] = await builder
      .skip(skip)
      .take(limit)
      .getManyAndCount();
    return toPage(await this.productViews(rows), total, query);
  }

  async opticaProducts(
    slug: string,
    query: OpticaCatalogQueryDto,
  ): Promise<Page<PublicProduct>> {
    const optica = await this.findVisibleOptica(slug);
    const builder = (await this.visibleProducts()).andWhere(
      'p.opticaId = :opticaId',
      { opticaId: optica.id },
    );
    this.filterProducts(builder, query);
    if (query.branchId) {
      builder.andWhere(
        `EXISTS (SELECT 1 FROM branches fb WHERE fb.id = :branchId AND fb."opticaId" = p."opticaId" AND fb.active = true AND (p."tracksStock" = false OR EXISTS (SELECT 1 FROM stock fs WHERE fs."productId" = p.id AND fs."branchId" = fb.id AND fs.quantity - fs.reserved > 0)))`,
        { branchId: query.branchId },
      );
    }
    return this.paged(builder, query);
  }

  async search(query: GlobalCatalogQueryDto): Promise<Page<PublicProduct>> {
    const builder = await this.visibleProducts();
    this.filterProducts(builder, query);
    if (query.state || query.city) {
      const conditions = ['gb."opticaId" = p."opticaId"', 'gb.active = true'];
      if (query.state) conditions.push('gb.state = :state');
      if (query.city) conditions.push('LOWER(gb.city) = LOWER(:city)');
      builder.andWhere(
        `EXISTS (SELECT 1 FROM branches gb WHERE ${conditions.join(' AND ')})`,
        { state: query.state, city: query.city?.trim() },
      );
    }
    return this.paged(builder, query);
  }

  async product(id: number): Promise<PublicProduct> {
    const product = await (
      await this.visibleProducts()
    )
      .andWhere('p.id = :id', { id })
      .getOne();
    if (!product) throw new NotFoundException('Producto no encontrado');
    return (await this.productViews([product]))[0];
  }
}
