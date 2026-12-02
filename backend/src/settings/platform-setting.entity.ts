import { Column, Entity, PrimaryColumn, UpdateDateColumn } from 'typeorm';

/** Ajustes de toda la plataforma que se cambian desde la consola administrativa. */
@Entity('platform_settings')
export class PlatformSetting {
  @PrimaryColumn({ type: 'varchar', length: 40 })
  key: string;

  @Column({ type: 'jsonb' })
  value: unknown;

  @UpdateDateColumn({ type: 'timestamptz' })
  updatedAt: Date;
}
