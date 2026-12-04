import type { AppScreen } from '../core/services/navigation';
import { AgendaPage } from './agenda/agenda';
import { ExamPage } from './exam/exam';
import { FollowUpsPage } from './follow-ups/follow-ups';
import { NewAppointmentPage } from './new-appointment/new-appointment';
import { EditExamPage, NewExamPage } from './new-exam/new-exam';
import { NewPatientPage } from './new-patient/new-patient';
import { PatientPage } from './patient/patient';
import { PatientsPage } from './patients/patients';
import { TodayPage } from './today/today';

/** Pantallas de la óptica (inicio, pacientes, exámenes, agenda y seguimiento) con sus parámetros. */
export type ClinicParamList = {
  Today: undefined;
  /** `created`: id del paciente recién dado de alta, para recargar la lista. */
  Patients: { created?: number } | undefined;
  NewPatient: undefined;
  Patient: { id: number };
  NewExam: { patientId: number };
  Exam: { id: number };
  EditExam: { id: number };
  /** `date`: día que se abre, p. ej. el de una cita recién agendada. */
  Agenda: { date?: string } | undefined;
  NewAppointment: { patientId?: number; date?: string } | undefined;
  /** `patientId`: deja solo los seguimientos de ese paciente. */
  FollowUps: { patientId?: number } | undefined;
};

export const clinicScreens: AppScreen[] = [
  { name: 'Today', getComponent: () => TodayPage },
  { name: 'Patients', getComponent: () => PatientsPage },
  { name: 'NewPatient', getComponent: () => NewPatientPage },
  { name: 'Patient', getComponent: () => PatientPage },
  { name: 'NewExam', getComponent: () => NewExamPage },
  { name: 'Exam', getComponent: () => ExamPage },
  { name: 'EditExam', getComponent: () => EditExamPage },
  { name: 'Agenda', getComponent: () => AgendaPage },
  { name: 'NewAppointment', getComponent: () => NewAppointmentPage },
  { name: 'FollowUps', getComponent: () => FollowUpsPage },
];
