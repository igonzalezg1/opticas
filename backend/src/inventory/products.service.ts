import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { In, QueryFailedError, Repository } from 'typeorm';
import { BranchesService } from '../branches/branches.service';
import type { AuthUser } from '../common/auth';
import { opticaOf } from '../common/optica-staff';
import { Page, pageOf, toPage } from '../common/pagination';
import { imageUrl, MediaService } from '../media/media.service';
import type { TryOnImage } from '../media/media.service';
import { UserRole } from '../users/user.entity';
import {
  CreateProductDto,
  ProductListQueryDto,
  UpdateProductDto,
} from './dto/product.dto';
import { likePattern } from './like';
import { Product } from './product.entity';
import { Stock } from './stock.entity';
import { StockService } from './stock.service';
import { productTryOn, tryOnImageIds } from './try-on';
import type { ProductTryOn } from './try-on';

export interface StockView {
  branchId: number;
  quantity: number;
  reserved: number;
  available: number;
  minQuantity: number;
}

export interface ProductView {
  id: number;
  kind: Product['kind'];
  sku: string | null;
  barcode: string | null;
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
  cost?: number | null;
  tracksStock: boolean;
  published: boolean;
  active: boolean;
  images: { id: string; url: string }[];
  tryOn: ProductTryOn;
  stock: StockView;
  totalQuantity: number;
  totalAvailable: number;
  createdAt: Date;
  updatedAt: Date;
}

export interface ProductDetailView extends ProductView {
  branches: (StockView & { branchName: string; active: boolean })[];
}

const blank = (value: string | undefined): string | null =>
  value?.trim() || null;

const stockView = (branchId: number, row?: Stock): StockView => ({
  branchId,
  quantity: row?.quantity ?? 0,
  reserved: row?.reserved ?? 0,
  available: (row?.quantity ?? 0) - (row?.reserved ?? 0),
  minQuantity: row?.minQuantity ?? 0,
});

@Injectable()
export class ProductsService {
  constructor(
    @InjectRepository(Product) private readonly products: Repository<Product>,
    @InjectRepository(Stock) private readonly stocks: Repository<Stock>,
    private readonly branches: BranchesService,
    private readonly media: MediaService,
    private readonly stock: StockService,
  ) {}

  private scoped(user: AuthUser) {
    const query = this.products
      .createQueryBuilder('p')
      .where('p.opticaId = :opticaId', { opticaId: opticaOf(user) });
    if (user.role === UserRole.Owner) query.addSelect('p.cost');
    return query;
  }

  private async findOwned(user: AuthUser, id: number): Promise<Product> {
    const product = await this.scoped(user)
      .andWhere('p.id = :id', { id })
      .getOne();
    if (!product) throw new NotFoundException('Producto no encontrado');
    return product;
  }

  private async views(
    user: AuthUser,
    products: Product[],
    branchId: number,
  ): Promise<ProductView[]> {
    const rows = products.length
      ? await this.stocks.findBy({
          productId: In(products.map((product) => product.id)),
          ...(user.branchId ? { branchId: user.branchId } : {}),
        })
      : [];
    const tryOn = await this.media.tryOnImages(tryOnImageIds(products));
    return products.map((product) => {
      const own = rows.filter((row) => row.productId === product.id);
      return this.toView(user, product, own, branchId, tryOn);
    });
  }

  private toView(
    user: AuthUser,
    product: Product,
    rows: Stock[],
    branchId: number,
    tryOn: Map<string, TryOnImage>,
  ): ProductView {
    const view: ProductView = {
      id: product.id,
      kind: product.kind,
      sku: product.sku,
      barcode: product.barcode,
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
      tracksStock: product.tracksStock,
      published: product.published,
      active: product.active,
      images: product.imageIds.map((id) => ({ id, url: imageUrl(id) })),
      tryOn: productTryOn(product, tryOn),
      stock: stockView(
        branchId,
        rows.find((row) => row.branchId === branchId),
      ),
      totalQuantity: rows.reduce((sum, row) => sum + row.quantity, 0),
      totalAvailable: rows.reduce(
        (sum, row) => sum + row.quantity - row.reserved,
        0,
      ),
      createdAt: product.createdAt,
      updatedAt: product.updatedAt,
    };
    if (user.role === UserRole.Owner) view.cost = product.cost ?? null;
    return view;
  }

  async list(
    user: AuthUser,
    query: ProductListQueryDto,
  ): Promise<Page<ProductView>> {
    const branch = await this.branches.resolve(user, query.branchId);
    const { limit, skip } = pageOf(query);
    const builder = this.scoped(user)
      .leftJoin(Stock, 's', 's.productId = p.id AND s.branchId = :branchId', {
        branchId: branch.id,
      })
      .andWhere('p.active = :active', { active: query.active ?? true });
    if (query.q?.trim()) {
      builder.andWhere(
        `(p.name ILIKE :q OR p.brand ILIKE :q OR p.model ILIKE :q OR p.sku ILIKE :q OR p.barcode ILIKE :q)`,
        { q: likePattern(query.q) },
      );
    }
    if (query.kind) builder.andWhere('p.kind = :kind', { kind: query.kind });
    if (query.published !== undefined) {
      builder.andWhere('p.published = :published', {
        published: query.published,
      });
    }
    if (query.lowStock) {
      builder.andWhere(
        'p.tracksStock AND s.minQuantity > 0 AND s.quantity - s.reserved <= s.minQuantity',
      );
    }
    const [products, total] = await builder
      .orderBy('p.name', 'ASC')
      .addOrderBy('p.id', 'ASC')
      .skip(skip)
      .take(limit)
      .getManyAndCount();
    return toPage(await this.views(user, products, branch.id), total, query);
  }

  async lookup(
    user: AuthUser,
    code: string,
    branchId?: number,
  ): Promise<ProductView> {
    const branch = await this.branches.resolve(user, branchId);
    const product = await this.scoped(user)
      .andWhere('p.active = true AND (p.barcode = :code OR p.sku = :code)', {
        code: code.trim(),
      })
      .orderBy('p.id', 'ASC')
      .getOne();
    if (!product) throw new NotFoundException('Producto no encontrado');
    return (await this.views(user, [product], branch.id))[0];
  }

  async detail(
    user: AuthUser,
    id: number,
    branchId?: number,
  ): Promise<ProductDetailView> {
    const product = await this.findOwned(user, id);
    const branch = await this.branches.resolve(user, branchId);
    const rows = await this.stocks.findBy({
      productId: id,
      ...(user.branchId ? { branchId: user.branchId } : {}),
    });
    const view = this.toView(
      user,
      product,
      rows,
      branch.id,
      await this.media.tryOnImages(tryOnImageIds([product])),
    );
    const branches = await this.branches.list(user);
    return {
      ...view,
      branches: branches.map((item) => ({
        ...stockView(
          item.id,
          rows.find((row) => row.branchId === item.id),
        ),
        branchName: item.name,
        active: item.active,
      })),
    };
  }

  async create(
    user: AuthUser,
    dto: CreateProductDto,
  ): Promise<ProductDetailView> {
    const opticaId = opticaOf(user);
    this.assertCostAllowed(user, dto.cost);
    await this.media.assertOwned(opticaId, dto.imageIds ?? []);
    await this.assertTryOn(opticaId, dto);
    const tracksStock = dto.tracksStock ?? true;
    if (dto.initialStock && !tracksStock) {
      throw new BadRequestException('Este producto no lleva existencias');
    }
    const initial = dto.initialStock;
    const branch = initial
      ? await this.branches.resolve(user, initial.branchId)
      : null;
    const saved = await this.persist(async () =>
      this.stock.transaction(async (manager) => {
        const product = await manager.save(
          manager.create(Product, {
            opticaId,
            kind: dto.kind,
            name: dto.name.trim(),
            price: dto.price,
            cost: dto.cost ?? null,
            sku: blank(dto.sku),
            barcode: blank(dto.barcode),
            brand: blank(dto.brand),
            model: blank(dto.model),
            color: blank(dto.color),
            size: blank(dto.size),
            material: blank(dto.material),
            shape: blank(dto.shape),
            gender: dto.gender ?? null,
            description: blank(dto.description),
            tracksStock,
            published: dto.published ?? false,
            active: dto.active ?? true,
            imageIds: dto.imageIds ?? [],
            tryOnFrontImageId: dto.tryOnFrontImageId ?? null,
            tryOnSideImageId: dto.tryOnSideImageId ?? null,
            frameWidthMm: dto.frameWidthMm ?? null,
          }),
        );
        if (initial && branch) {
          const change = {
            opticaId,
            branchId: branch.id,
            productId: product.id,
            quantity: initial.quantity,
            userId: user.id,
            note: 'Existencia inicial',
          };
          if (initial.quantity > 0) await this.stock.add(manager, change);
          else await this.stock.setQuantity(manager, change);
          if (initial.minQuantity !== undefined) {
            await manager.update(
              Stock,
              { branchId: branch.id, productId: product.id },
              { minQuantity: initial.minQuantity },
            );
          }
        }
        return product;
      }),
    );
    return this.detail(user, saved.id, branch?.id);
  }

  async update(
    user: AuthUser,
    id: number,
    dto: UpdateProductDto,
  ): Promise<ProductDetailView> {
    const product = await this.findOwned(user, id);
    this.assertCostAllowed(user, dto.cost);
    if (dto.imageIds) {
      await this.media.assertOwned(opticaOf(user), dto.imageIds);
      product.imageIds = dto.imageIds;
    }
    await this.assertTryOn(opticaOf(user), dto);
    for (const key of ['tryOnFrontImageId', 'tryOnSideImageId'] as const) {
      if (dto[key] !== undefined) product[key] = dto[key];
    }
    if (dto.frameWidthMm !== undefined) product.frameWidthMm = dto.frameWidthMm;
    if (dto.kind !== undefined) product.kind = dto.kind;
    if (dto.name !== undefined) product.name = dto.name.trim();
    if (dto.price !== undefined) product.price = dto.price;
    if (dto.cost !== undefined) product.cost = dto.cost;
    if (dto.gender !== undefined) product.gender = dto.gender;
    if (dto.tracksStock !== undefined) product.tracksStock = dto.tracksStock;
    if (dto.published !== undefined) product.published = dto.published;
    if (dto.active !== undefined) product.active = dto.active;
    for (const key of [
      'sku',
      'barcode',
      'brand',
      'model',
      'color',
      'size',
      'material',
      'shape',
      'description',
    ] as const) {
      if (dto[key] !== undefined) product[key] = blank(dto[key]);
    }
    await this.persist(() => this.products.save(product));
    return this.detail(user, id);
  }

  private async assertTryOn(
    opticaId: number,
    dto: UpdateProductDto,
  ): Promise<void> {
    if (dto.tryOnFrontImageId) {
      await this.media.assertTryOn(opticaId, dto.tryOnFrontImageId, 'front');
    }
    if (dto.tryOnSideImageId) {
      await this.media.assertTryOn(opticaId, dto.tryOnSideImageId, 'side');
    }
  }

  private assertCostAllowed(user: AuthUser, cost: number | undefined) {
    if (cost !== undefined && user.role !== UserRole.Owner) {
      throw new ForbiddenException('Solo el dueño puede capturar el costo');
    }
  }

  private async persist<T>(work: () => Promise<T>): Promise<T> {
    try {
      return await work();
    } catch (error) {
      if (
        error instanceof QueryFailedError &&
        (error.driverError as { code?: string }).code === '23505'
      ) {
        throw new ConflictException({
          message: 'Ya tienes un producto con ese SKU',
          code: 'SKU_TAKEN',
        });
      }
      throw error;
    }
  }
}
