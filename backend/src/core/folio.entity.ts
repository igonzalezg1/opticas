import { Column, Entity, PrimaryGeneratedColumn, Unique } from 'typeorm';

/** Consecutivos por óptica, sucursal y tipo de documento. */
@Entity('folio_counters')
@Unique(['opticaId', 'branchId', 'kind'])
export class FolioCounter {
  @PrimaryGeneratedColumn()
  id: number;

  @Column({ type: 'int' })
  opticaId: number;

  /** `0` para los consecutivos de toda la óptica (facturas). */
  @Column({ type: 'int', default: 0 })
  branchId: number;

  @Column({ type: 'varchar', length: 12 })
  kind: string;

  @Column({ type: 'int', default: 0 })
  last: number;
}
