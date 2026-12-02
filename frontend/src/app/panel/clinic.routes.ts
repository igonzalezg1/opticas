import { Routes } from '@angular/router';

export const clinicRoutes: Routes = [
  {
    path: '',
    pathMatch: 'full',
    title: 'today',
    loadComponent: () => import('./today/today').then((m) => m.TodayPage),
  },
  {
    path: 'patients',
    title: 'patients',
    loadComponent: () => import('./patients/patients').then((m) => m.PatientsPage),
  },
  {
    path: 'patients/new',
    title: 'newPatient',
    loadComponent: () => import('./patients/patient-new').then((m) => m.PatientNewPage),
  },
  {
    path: 'patients/:id',
    title: 'patient',
    loadComponent: () => import('./patients/patient-detail').then((m) => m.PatientDetailPage),
  },
  {
    path: 'patients/:id/exams/new',
    title: 'newExam',
    loadComponent: () => import('./exams/exam-form').then((m) => m.ExamFormPage),
  },
  {
    path: 'exams/:id',
    title: 'exam',
    loadComponent: () => import('./exams/exam-detail').then((m) => m.ExamDetailPage),
  },
  {
    path: 'exams/:id/edit',
    title: 'exam',
    data: { mode: 'edit' },
    loadComponent: () => import('./exams/exam-form').then((m) => m.ExamFormPage),
  },
  {
    path: 'agenda',
    title: 'agenda',
    loadComponent: () => import('./agenda/agenda').then((m) => m.AgendaPage),
  },
  {
    path: 'agenda/new',
    title: 'newAppointment',
    loadComponent: () => import('./agenda/appointment-new').then((m) => m.AppointmentNewPage),
  },
  {
    path: 'follow-ups',
    title: 'followUps',
    loadComponent: () => import('./follow-ups/follow-ups').then((m) => m.FollowUpsPage),
  },
];
