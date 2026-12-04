import type { DataSource, EntityMetadata, QueryRunner } from 'typeorm';
import type { CacheService } from '../cache/cache.service';
import { Product } from '../inventory/product.entity';
import { Patient } from '../patients/patient.entity';
import { PublicCatalogCache } from './public-catalog.cache';

describe('PublicCatalogCache', () => {
  const setup = () => {
    const invalidate = jest.fn().mockResolvedValue(undefined);
    const subscribers: unknown[] = [];
    const cache = new PublicCatalogCache(
      { subscribers } as unknown as DataSource,
      { enabled: true, invalidate } as unknown as CacheService,
    );
    return { cache, invalidate, subscribers };
  };
  const runner = (isTransactionActive: boolean) =>
    ({ isTransactionActive, data: {} }) as unknown as QueryRunner;
  const change = (target: unknown, queryRunner: QueryRunner) => ({
    metadata: { target } as EntityMetadata,
    queryRunner,
  });

  it('se registra para enterarse de lo que se guarda', () => {
    const { cache, subscribers } = setup();
    expect(subscribers).toEqual([cache]);
  });

  it('fuera de una transacción vacía el caché al momento', () => {
    const { cache, invalidate } = setup();
    cache.afterUpdate(change(Product, runner(false)));
    expect(invalidate).toHaveBeenCalledTimes(1);
  });

  it('dentro de una transacción espera a que confirme', () => {
    const { cache, invalidate } = setup();
    const queryRunner = runner(true);
    cache.afterInsert(change(Product, queryRunner));
    cache.afterUpdate(change(Product, queryRunner));
    expect(invalidate).not.toHaveBeenCalled();
    Object.assign(queryRunner, { isTransactionActive: false });
    cache.afterTransactionCommit({ queryRunner });
    expect(invalidate).toHaveBeenCalledTimes(1);
    cache.afterTransactionCommit({ queryRunner });
    expect(invalidate).toHaveBeenCalledTimes(1);
  });

  it('si la transacción se deshace no vacía nada', () => {
    const { cache, invalidate } = setup();
    const queryRunner = runner(true);
    cache.afterRemove(change(Product, queryRunner));
    Object.assign(queryRunner, { isTransactionActive: false });
    cache.afterTransactionRollback({ queryRunner });
    cache.afterTransactionCommit({ queryRunner });
    expect(invalidate).not.toHaveBeenCalled();
  });

  it('ignora lo que no sale en el portal', () => {
    const { cache, invalidate } = setup();
    cache.afterUpdate(change(Patient, runner(false)));
    expect(invalidate).not.toHaveBeenCalled();
  });
});
