import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  JoinColumn,
  ManyToOne,
  PrimaryGeneratedColumn,
} from 'typeorm';
import { Reservation } from './reservation.entity';

export const MESSAGE_SENDERS = ['customer', 'optica'] as const;
export type MessageSender = (typeof MESSAGE_SENDERS)[number];

/** Mensaje del chat entre quien apartó y la óptica. */
@Entity('reservation_messages')
@Index(['reservationId', 'id'])
export class ReservationMessage {
  @PrimaryGeneratedColumn()
  id: number;

  @Column({ type: 'int' })
  reservationId: number;

  @ManyToOne(() => Reservation, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'reservationId' })
  reservation?: Reservation;

  @Index()
  @Column({ type: 'int' })
  opticaId: number;

  @Column({ type: 'varchar', length: 10 })
  sender: MessageSender;

  @Column({ type: 'int' })
  senderUserId: number;

  @Column({ type: 'text' })
  body: string;

  /** Cuándo lo leyó la otra parte. */
  @Column({ type: 'timestamptz', nullable: true })
  readAt: Date | null;

  @CreateDateColumn({ type: 'timestamptz' })
  createdAt: Date;
}
