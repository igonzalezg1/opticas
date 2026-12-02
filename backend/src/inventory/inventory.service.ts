import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { randomUUID } from 'node:crypto';
import { In, Repository } from 'typeorm';
import { BranchesService } from '../branches/branches.service';
import type { AuthUser } from '../common/auth';
import { localRange } from '../common/dates';
import { opticaOf } from '../common/optica-staff';
import { Page, pageOf, toPage } from '../common/pagination';
import { User } from '../users/user.entity';
import {
  MovementQueryDto,
  StockCountDto,
  StockEntryDto,
  StockExitDto,
  StockTransferDto,
} from './dto/stock.dto';
import { Product } from './product.entity';
import { Stock, StockMovement, StockMovementType } from './stock.entity';
import { StockService } from './stock.service';

export interface StockResult {
  productId: number;
  branchId: number;
  quantity: number;
  reserved: number;
  available: number;
  minQuantity: number;
}

export interface TransferResult {
  refId: string;
  productId: number;
  quantity: number;
  from: StockResult;
  to: StockResult;
}

export interface MovementView {
  id: number;
  type: StockMovementType;
  quantity: number;
  note: string | null;
  refType: string | null;
  refId: string | null;
  branchId: number;
  product: { id: number; name: string; sku: string | null };
  user: { id: number; name: string } | null;
  createdAt: Date;
}

const result = (stock: Stock): StockResult => ({
  productId: stock.productId,
  branchId: stock.branchId,
  quantity: stock.quantity,
  reserved: stock.reserved,
  available: stock.quantity - stock.reserved,
  minQuantity: stock.minQuantity,
});

@Injectable()
export class InventoryService {
  constructor(
    @InjectRepository(Product) private readonly products: Repository<Product>,
    @InjectRepository(StockMovement)
    private readonly movements: Repository<StockMovement>,
    @InjectRepository(User) private readonly users: Repository<User>,
    private readonly branches: BranchesService,
    private readonly stock: StockService,
  ) {}

  private async trackedProduct(
    opticaId: number,
    productId: number,
  ): Promise<Product> {
    const product = await this.products.findOneBy({ id: productId, opticaId });
    if (!product) throw new NotFoundException('Producto no encontrado');
    if (!product.tracksStock) {
      throw new BadRequestException('Este producto no lleva existencias');
    }
    return product;
  }

  async enter(user: AuthUser, dto: StockEntryDto): Promise<StockResult> {
    const opticaId = opticaOf(user);
    await this.trackedProduct(opticaId, dto.productId);
    const branch = await this.branches.resolve(user, dto.branchId);
    const stock = await this.stock.transaction((manager) =>
      this.stock.add(manager, {
        opticaId,
        branchId: branch.id,
        productId: dto.productId,
        quantity: dto.quantity,
        userId: user.id,
        note: dto.note?.trim() || null,
      }),
    );
    return result(stock);
  }

  async exit(user: AuthUser, dto: StockExitDto): Promise<StockResult> {
    const opticaId = opticaOf(user);
    await this.trackedProduct(opticaId, dto.productId);
    const branch = await this.branches.resolve(user, dto.branchId);
    const stock = await this.stock.transaction((manager) =>
      this.stock.remove(manager, {
        opticaId,
        branchId: branch.id,
        productId: dto.productId,
        quantity: dto.quantity,
        userId: user.id,
        note: dto.note.trim(),
      }),
    );
    return result(stock as Stock);
  }

  async count(user: AuthUser, dto: StockCountDto): Promise<StockResult> {
    const opticaId = opticaOf(user);
    await this.trackedProduct(opticaId, dto.productId);
    const branch = await this.branches.resolve(user, dto.branchId);
    const stock = await this.stock.transaction(async (manager) => {
      const counted = await this.stock.setQuantity(manager, {
        opticaId,
        branchId: branch.id,
        productId: dto.productId,
        quantity: dto.quantity,
        userId: user.id,
        note: dto.note?.trim() || 'Conteo físico',
      });
      if (dto.minQuantity !== undefined) {
        counted.minQuantity = dto.minQuantity;
        await manager.save(counted);
      }
      return counted;
    });
    return result(stock);
  }

  async transfer(
    user: AuthUser,
    dto: StockTransferDto,
  ): Promise<TransferResult> {
    const opticaId = opticaOf(user);
    if (dto.fromBranchId === dto.toBranchId) {
      throw new BadRequestException('Elige dos sucursales distintas');
    }
    await this.trackedProduct(opticaId, dto.productId);
    const from = await this.branches.resolve(user, dto.fromBranchId);
    const to = await this.branches.find(opticaId, dto.toBranchId);
    if (!to.active) {
      throw new BadRequestException('La sucursal de destino está desactivada');
    }
    const refId = randomUUID();
    const note = dto.note?.trim() || null;
    const base = {
      opticaId,
      productId: dto.productId,
      quantity: dto.quantity,
      userId: user.id,
      note,
      refType: 'transfer',
      refId,
    };
    const [out, incoming] = await this.stock.transaction(async (manager) => {
      const removed = await this.stock.remove(
        manager,
        { ...base, branchId: from.id },
        'transfer_out',
      );
      const added = await this.stock.add(
        manager,
        { ...base, branchId: to.id },
        'transfer_in',
      );
      return [removed as Stock, added];
    });
    return {
      refId,
      productId: dto.productId,
      quantity: dto.quantity,
      from: result(out),
      to: result(incoming),
    };
  }

  async listMovements(
    user: AuthUser,
    query: MovementQueryDto,
  ): Promise<Page<MovementView>> {
    const opticaId = opticaOf(user);
    const branch = await this.branches.resolve(user, query.branchId);
    const scopedBranchId = query.branchId ?? user.branchId;
    const { limit, skip } = pageOf(query);
    const builder = this.movements
      .createQueryBuilder('m')
      .innerJoinAndSelect('m.product', 'p')
      .where('m.opticaId = :opticaId', { opticaId });
    if (scopedBranchId) {
      builder.andWhere('m.branchId = :branchId', { branchId: scopedBranchId });
    }
    if (query.productId) {
      builder.andWhere('m.productId = :productId', {
        productId: query.productId,
      });
    }
    if (query.type) builder.andWhere('m.type = :type', { type: query.type });
    if (query.from || query.to) {
      const range = localRange(
        query.from ?? query.to!,
        query.to ?? query.from!,
        branch.timezone,
      );
      if (query.from) {
        builder.andWhere('m.createdAt >= :start', { start: range.start });
      }
      if (query.to) builder.andWhere('m.createdAt < :end', { end: range.end });
    }
    const [rows, total] = await builder
      .orderBy('m.createdAt', 'DESC')
      .addOrderBy('m.id', 'DESC')
      .skip(skip)
      .take(limit)
      .getManyAndCount();
    const userIds = [
      ...new Set(rows.map((row) => row.userId).filter((id) => id !== null)),
    ];
    const authors = userIds.length
      ? await this.users.find({
          where: { id: In(userIds), opticaId },
          select: { id: true, name: true },
        })
      : [];
    const items = rows.map((row): MovementView => ({
      id: row.id,
      type: row.type,
      quantity: row.quantity,
      note: row.note,
      refType: row.refType,
      refId: row.refId,
      branchId: row.branchId,
      product: {
        id: row.productId,
        name: row.product!.name,
        sku: row.product!.sku,
      },
      user: authors.find((author) => author.id === row.userId) ?? null,
      createdAt: row.createdAt,
    }));
    return toPage(items, total, query);
  }
}
