import { Injectable } from '@nestjs/common';
import { InjectDataSource } from '@nestjs/typeorm';
import {
  DataSource,
  EntityMetadata,
  EntitySubscriberInterface,
  QueryRunner,
} from 'typeorm';
import { OpticaSubscription } from '../billing/optica-subscription.entity';
import { Branch } from '../branches/branch.entity';
import { CacheService } from '../cache/cache.service';
import { Product } from '../inventory/product.entity';
import { Stock } from '../inventory/stock.entity';
import { Image } from '../media/image.entity';
import { Optica } from '../opticas/optica.entity';
import { PlatformSetting } from '../settings/platform-setting.entity';

export const CATALOG_SCOPE = 'catalog';
/**
 * Tope de lo que puede tardar en verse un cambio que no pasa por una entidad: una prueba que
 * vence por fecha o una escritura con SQL directo.
 */
const TTL_SECONDS = 60;
const DIRTY_KEY = 'catalogCacheDirty';

/** Todo lo que decide qué sale en el portal público y con qué existencias. */
const SOURCES: unknown[] = [
  Product,
  Stock,
  Optica,
  Branch,
  OpticaSubscription,
  PlatformSetting,
  Image,
];

interface Change {
  metadata: EntityMetadata;
  queryRunner: QueryRunner;
}

/**
 * Caché del portal público: lo ve cualquiera sin sesión y es lo más consultado del API. Se
 * vacía solo cuando se guarda un producto, una existencia, una óptica o una sucursal; lo que
 * cambia dentro de una transacción lo vacía hasta que ésta confirma, para que nadie vuelva a
 * guardar el dato viejo en el intermedio.
 */
@Injectable()
export class PublicCatalogCache implements EntitySubscriberInterface {
  constructor(
    @InjectDataSource() data: DataSource,
    private readonly cache: CacheService,
  ) {
    if (cache.enabled) data.subscribers.push(this);
  }

  remember<T>(
    route: string,
    args: unknown,
    load: () => Promise<T>,
  ): Promise<T> {
    return this.cache.remember(CATALOG_SCOPE, [route, args], TTL_SECONDS, load);
  }

  invalidate(): Promise<void> {
    return this.cache.invalidate(CATALOG_SCOPE);
  }

  afterInsert(event: Change): void {
    this.changed(event);
  }

  afterUpdate(event: Change): void {
    this.changed(event);
  }

  afterRemove(event: Change): void {
    this.changed(event);
  }

  afterTransactionCommit(event: { queryRunner: QueryRunner }): void {
    const runner = event.queryRunner;
    if (runner.isTransactionActive || !runner.data[DIRTY_KEY]) return;
    delete runner.data[DIRTY_KEY];
    void this.invalidate();
  }

  afterTransactionRollback(event: { queryRunner: QueryRunner }): void {
    if (!event.queryRunner.isTransactionActive) {
      delete event.queryRunner.data[DIRTY_KEY];
    }
  }

  private changed({ metadata, queryRunner }: Change): void {
    if (!SOURCES.includes(metadata.target)) return;
    if (queryRunner.isTransactionActive) queryRunner.data[DIRTY_KEY] = true;
    else void this.invalidate();
  }
}
