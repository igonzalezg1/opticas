import { Global, Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { Appointment } from '../appointments/appointment.entity';
import { Branch } from '../branches/branch.entity';
import { BranchesService } from '../branches/branches.service';
import { CashMovement, CashSession } from '../cash/cash-session.entity';
import { FollowUp } from '../crm/follow-up.entity';
import { ProspectsService } from '../crm/prospects.service';
import { Exam } from '../exams/exam.entity';
import { Product } from '../inventory/product.entity';
import { Stock, StockMovement } from '../inventory/stock.entity';
import { StockService } from '../inventory/stock.service';
import { StoredFile } from '../files/stored-file.entity';
import { UserNotification } from '../inbox/user-notification.entity';
import { Invoice } from '../invoices/invoice.entity';
import { LabOrder } from '../lab/lab-order.entity';
import { Image } from '../media/image.entity';
import { MediaService } from '../media/media.service';
import { Message } from '../notifications/message.entity';
import { NotificationsService } from '../notifications/notifications.service';
import { Optica } from '../opticas/optica.entity';
import { PatientConsent } from '../patients/patient-consent.entity';
import { Patient } from '../patients/patient.entity';
import { Lead } from '../portal/lead.entity';
import { ReservationMessage } from '../portal/reservation-message.entity';
import { Reservation } from '../portal/reservation.entity';
import { RealtimeTicketUse } from '../realtime/realtime-ticket-use.entity';
import { Payment, Sale, SaleItem } from '../sales/sale.entity';
import { User } from '../users/user.entity';
import { FolioCounter } from './folio.entity';
import { FolioService } from './folio.service';

const ENTITIES = TypeOrmModule.forFeature([
  Appointment,
  Branch,
  CashMovement,
  CashSession,
  Exam,
  FolioCounter,
  FollowUp,
  Image,
  Invoice,
  LabOrder,
  Lead,
  Message,
  Optica,
  Patient,
  PatientConsent,
  Payment,
  Product,
  RealtimeTicketUse,
  Reservation,
  ReservationMessage,
  Sale,
  SaleItem,
  Stock,
  StockMovement,
  StoredFile,
  User,
  UserNotification,
]);

/**
 * Lo que comparten todos los módulos de negocio: los repositorios de todas las entidades y los
 * servicios transversales. Es global: cualquier módulo los inyecta sin importarlos.
 */
@Global()
@Module({
  imports: [ENTITIES],
  providers: [
    BranchesService,
    FolioService,
    MediaService,
    NotificationsService,
    ProspectsService,
    StockService,
  ],
  exports: [
    ENTITIES,
    BranchesService,
    FolioService,
    MediaService,
    NotificationsService,
    ProspectsService,
    StockService,
  ],
})
export class CoreModule {}
