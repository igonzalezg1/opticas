import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  JoinColumn,
  ManyToOne,
  PrimaryGeneratedColumn,
} from 'typeorm';
import { Optica } from '../opticas/optica.entity';
import type { BranchSchedule } from './schedule';

/** Una sucursal. Las existencias, la agenda, las ventas y la caja son por sucursal. */
@Entity('branches')
export class Branch {
  @PrimaryGeneratedColumn()
  id: number;

  @Index()
  @Column({ type: 'int' })
  opticaId: number;

  @ManyToOne(() => Optica, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'opticaId' })
  optica?: Optica;

  @Column()
  name: string;

  @Column({ type: 'varchar', nullable: true })
  street: string | null;

  @Column({ type: 'varchar', nullable: true })
  neighborhood: string | null;

  @Index()
  @Column({ type: 'varchar', nullable: true })
  city: string | null;

  /** Código del estado (`MEXICO_STATES`), p. ej. `JAL`. */
  @Index()
  @Column({ type: 'varchar', length: 3, nullable: true })
  state: string | null;

  @Column({ type: 'varchar', length: 5, nullable: true })
  postalCode: string | null;

  @Column({ type: 'varchar', nullable: true })
  phone: string | null;

  @Column({ type: 'varchar', nullable: true })
  whatsapp: string | null;

  /** Texto libre que ve el público, p. ej. «Lun a sáb 10:00–19:00». */
  @Column({ type: 'varchar', nullable: true })
  hours: string | null;

  /**
   * Horario de atención: las citas solo caben dentro de él y `hours` se escribe a partir de él.
   * Sin valor, la agenda ofrece de 9:00 a 19:00.
   */
  @Column({ type: 'jsonb', nullable: true })
  schedule: BranchSchedule | null;

  @Column({ type: 'double precision', nullable: true })
  latitude: number | null;

  @Column({ type: 'double precision', nullable: true })
  longitude: number | null;

  /** Define qué es «hoy» en la agenda, la caja y los reportes de esta sucursal. */
  @Column({ default: 'America/Mexico_City' })
  timezone: string;

  @Column({ default: true })
  active: boolean;

  @CreateDateColumn({ type: 'timestamptz' })
  createdAt: Date;
}
