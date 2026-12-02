import { ConflictException, Injectable } from '@nestjs/common';
import { InjectDataSource } from '@nestjs/typeorm';
import { DataSource, EntityManager } from 'typeorm';
import { Product } from './product.entity';
import { Stock, StockMovement, StockMovementType } from './stock.entity';

export interface StockChange {
  opticaId: number;
  branchId: number;
  productId: number;
  /** Piezas, siempre positivo; el signo lo pone la operación. */
  quantity: number;
  userId?: number | null;
  note?: string | null;
  refType?: string | null;
  refId?: string | number | null;
}

/**
 * Único lugar que cambia existencias. Cada operación bloquea la fila (`FOR UPDATE`), valida y
 * deja su movimiento en la bitácora. Todas reciben el `EntityManager` de la transacción de
 * quien llama, para que la venta o el apartado y su existencia se guarden juntos o no se guarden.
 */
@Injectable()
export class StockService {
  constructor(@InjectDataSource() private readonly data: DataSource) {}

  /** Corre `work` en una transacción nueva. */
  transaction<T>(work: (manager: EntityManager) => Promise<T>): Promise<T> {
    return this.data.transaction(work);
  }

  private async locked(
    manager: EntityManager,
    change: StockChange,
  ): Promise<Stock> {
    await manager
      .createQueryBuilder()
      .insert()
      .into(Stock)
      .values({
        opticaId: change.opticaId,
        branchId: change.branchId,
        productId: change.productId,
      })
      .orIgnore()
      .execute();
    return manager
      .createQueryBuilder(Stock, 'stock')
      .setLock('pessimistic_write')
      .where('stock.branchId = :branchId AND stock.productId = :productId', {
        branchId: change.branchId,
        productId: change.productId,
      })
      .getOneOrFail();
  }

  private async tracks(
    manager: EntityManager,
    productId: number,
  ): Promise<boolean> {
    const product = await manager.findOne(Product, {
      where: { id: productId },
      select: { id: true, tracksStock: true },
    });
    return !!product?.tracksStock;
  }

  private log(
    manager: EntityManager,
    change: StockChange,
    type: StockMovementType,
    quantity: number,
  ) {
    return manager.save(
      manager.create(StockMovement, {
        opticaId: change.opticaId,
        branchId: change.branchId,
        productId: change.productId,
        type,
        quantity,
        note: change.note ?? null,
        refType: change.refType ?? null,
        refId: change.refId == null ? null : String(change.refId),
        userId: change.userId ?? null,
      }),
    );
  }

  private short(): never {
    throw new ConflictException({
      message: 'No hay existencias suficientes en esta sucursal.',
      code: 'OUT_OF_STOCK',
    });
  }

  /** Entrada: compra, devolución de cliente (`return`) o llegada de un traspaso. */
  async add(
    manager: EntityManager,
    change: StockChange,
    type: 'in' | 'return' | 'transfer_in' = 'in',
  ): Promise<Stock> {
    const stock = await this.locked(manager, change);
    stock.quantity += change.quantity;
    await manager.save(stock);
    await this.log(manager, change, type, change.quantity);
    return stock;
  }

  /**
   * Salida de piezas libres: venta de mostrador, merma o salida de un traspaso. No toca lo
   * apartado: si lo disponible no alcanza, lanza 409 `OUT_OF_STOCK`.
   */
  async remove(
    manager: EntityManager,
    change: StockChange,
    type: 'out' | 'sale' | 'transfer_out' = 'out',
  ): Promise<Stock | null> {
    if (!(await this.tracks(manager, change.productId))) return null;
    const stock = await this.locked(manager, change);
    if (stock.quantity - stock.reserved < change.quantity) this.short();
    stock.quantity -= change.quantity;
    await manager.save(stock);
    await this.log(manager, change, type, -change.quantity);
    return stock;
  }

  /** Deja la existencia física en `quantity` (conteo). No puede quedar por debajo de lo apartado. */
  async setQuantity(
    manager: EntityManager,
    change: StockChange,
  ): Promise<Stock> {
    const stock = await this.locked(manager, change);
    if (change.quantity < stock.reserved) {
      throw new ConflictException(
        `Hay ${stock.reserved} piezas apartadas; la existencia no puede ser menor.`,
      );
    }
    const diff = change.quantity - stock.quantity;
    stock.quantity = change.quantity;
    await manager.save(stock);
    if (diff !== 0) await this.log(manager, change, 'adjust', diff);
    return stock;
  }

  /** Aparta piezas para un apartado del portal: dejan de estar disponibles pero siguen en la sucursal. */
  async reserve(manager: EntityManager, change: StockChange): Promise<Stock> {
    const stock = await this.locked(manager, change);
    if (stock.quantity - stock.reserved < change.quantity) this.short();
    stock.reserved += change.quantity;
    await manager.save(stock);
    await this.log(manager, change, 'reserve', change.quantity);
    return stock;
  }

  /** Libera lo apartado (apartado rechazado, cancelado o vencido). */
  async release(manager: EntityManager, change: StockChange): Promise<Stock> {
    const stock = await this.locked(manager, change);
    stock.reserved = Math.max(0, stock.reserved - change.quantity);
    await manager.save(stock);
    await this.log(manager, change, 'release', -change.quantity);
    return stock;
  }

  /** Vende piezas que estaban apartadas: bajan de `reserved` y de `quantity` a la vez. */
  async sellReserved(
    manager: EntityManager,
    change: StockChange,
  ): Promise<Stock> {
    const stock = await this.locked(manager, change);
    stock.reserved = Math.max(0, stock.reserved - change.quantity);
    stock.quantity = Math.max(0, stock.quantity - change.quantity);
    await manager.save(stock);
    await this.log(manager, change, 'sale', -change.quantity);
    return stock;
  }
}
