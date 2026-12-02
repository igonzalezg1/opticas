import { common } from './common';
import { nav } from './nav';
import { titles } from './titles';
import { legal } from './legal';
import { auth } from './auth';
import { notFound } from './notFound';
import { core } from './core';
import { shared } from './shared';
import { billing } from './billing';
import { account } from './account';
import { settings } from './settings';
import { portal } from './portal';
import { inventory } from './inventory';
import { reservations } from './reservations';
import { today } from './today';
import { patients } from './patients';
import { exams } from './exams';
import { agenda } from './agenda';
import { crm } from './crm';
import { sales } from './sales';
import { lab } from './lab';
import { cash } from './cash';
import { invoices } from './invoices';
import { reports } from './reports';
import { customer } from './customer';
import { admin } from './admin';
import { inbox } from './inbox';
import { realtime } from './realtime';

export const es = {
  common,
  nav,
  titles,
  legal,
  auth,
  notFound,
  core,
  shared,
  billing,
  account,
  settings,
  portal,
  inventory,
  reservations,
  today,
  patients,
  exams,
  agenda,
  crm,
  sales,
  lab,
  cash,
  invoices,
  reports,
  customer,
  admin,
  inbox,
  realtime,
};

export type Dictionary = typeof es;
