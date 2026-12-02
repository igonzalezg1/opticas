import { Column, Entity, Index, PrimaryColumn } from 'typeorm';

/** Boletos de tiempo real ya canjeados: un boleto sirve una sola vez aunque haya varias instancias. */
@Entity('realtime_ticket_uses')
export class RealtimeTicketUse {
  @PrimaryColumn({ type: 'varchar', length: 64 })
  jti: string;

  @Index()
  @Column({ type: 'timestamptz' })
  expiresAt: Date;
}
