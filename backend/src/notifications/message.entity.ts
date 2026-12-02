import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  PrimaryGeneratedColumn,
} from 'typeorm';

export const MESSAGE_CHANNELS = ['whatsapp', 'sms', 'email'] as const;
export type MessageChannel = (typeof MESSAGE_CHANNELS)[number];

/** `simulated`: no hay proveedor contratado; el mensaje solo quedó registrado. */
export type MessageStatus = 'simulated' | 'sent' | 'failed';

/** Bitácora de lo que se le manda (o se le mandaría) a pacientes y prospectos. */
@Entity('messages')
export class Message {
  @PrimaryGeneratedColumn()
  id: number;

  /** `null` para mensajes del portal que aún no son de una óptica (códigos de teléfono). */
  @Index()
  @Column({ type: 'int', nullable: true })
  opticaId: number | null;

  @Column({ type: 'varchar', length: 10 })
  channel: MessageChannel;

  /** Teléfono de 10 dígitos o correo. */
  @Column()
  to: string;

  @Column({ type: 'text' })
  body: string;

  @Column({ type: 'varchar', length: 10 })
  status: MessageStatus;

  @Column({ type: 'varchar', length: 20, nullable: true })
  refType: string | null;

  @Column({ type: 'int', nullable: true })
  refId: number | null;

  @CreateDateColumn({ type: 'timestamptz' })
  createdAt: Date;
}
