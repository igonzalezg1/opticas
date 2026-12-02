import { Injectable } from '@nestjs/common';
import type { EntityManager } from 'typeorm';

export type FolioKind = 'quote' | 'sale' | 'lab' | 'invoice';

const PREFIX: Record<FolioKind, string> = {
  quote: 'C',
  sale: 'V',
  lab: 'L',
  invoice: 'F',
};

@Injectable()
export class FolioService {
  /**
   * El siguiente folio, p. ej. `V-000123`. Va dentro de la transacción de quien lo pide: si esta
   * se revierte, el número no se pierde. `branchId` 0 = consecutivo de toda la óptica.
   */
  async next(
    manager: EntityManager,
    opticaId: number,
    branchId: number,
    kind: FolioKind,
  ): Promise<string> {
    const rows: { last: number }[] = await manager.query(
      `INSERT INTO "folio_counters" ("opticaId", "branchId", "kind", "last")
       VALUES ($1, $2, $3, 1)
       ON CONFLICT ("opticaId", "branchId", "kind")
       DO UPDATE SET "last" = "folio_counters"."last" + 1
       RETURNING "last"`,
      [opticaId, branchId, kind],
    );
    return `${PREFIX[kind]}-${String(rows[0].last).padStart(6, '0')}`;
  }
}
