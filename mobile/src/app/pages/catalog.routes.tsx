import type { AppScreen } from '../core/services/navigation';
import { InventoryPage } from './inventory/inventory';
import { LeadsPage } from './leads/leads';
import { MovementsPage } from './movements/movements';
import { ProductPage } from './product/product';
import { ReservationPage } from './reservation/reservation';
import { ReservationChatPage } from './reservation/reservation-chat-page';
import { ReservationsPage } from './reservations/reservations';

/** Pantallas del catálogo (apartados e inventario) con sus parámetros. */
export type CatalogParamList = {
  Reservations: undefined;
  Inventory: undefined;
  /** Sin `id` es el alta de un producto. */
  Product: { id?: number } | undefined;
  /** `productId`: deja la bitácora filtrada por ese producto. */
  InventoryMovements: { productId?: number } | undefined;
  Reservation: { id: number };
  ReservationChat: { id: number };
  Leads: undefined;
};

export const catalogScreens: AppScreen[] = [
  { name: 'Reservations', component: ReservationsPage },
  { name: 'Inventory', component: InventoryPage },
  { name: 'Product', component: ProductPage },
  { name: 'InventoryMovements', component: MovementsPage },
  { name: 'Reservation', component: ReservationPage },
  { name: 'ReservationChat', component: ReservationChatPage },
  { name: 'Leads', component: LeadsPage },
];
