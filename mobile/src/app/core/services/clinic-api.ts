import {
  Appointment,
  AppointmentChanges,
  AppointmentList,
  AppointmentPayload,
  AppointmentQuery,
  AppointmentStatus,
  Availability,
  AvailabilityQuery,
  Birthday,
  CrmSummary,
  Dashboard,
  Day,
  Exam,
  ExamPayload,
  ExamPrint,
  FollowUp,
  FollowUpQuery,
  Patient,
  PatientConsent,
  PatientDetail,
  PatientListQuery,
  PatientPayload,
  ReminderResult,
  TimelineItem,
} from '../models/clinic';
import { Page } from '../models/models';
import { apiClient } from './api-client';

/** Pacientes, exámenes, agenda, seguimiento y tablero de inicio. */
export const clinicApi = {
  dashboard: (branchId?: number) => apiClient.get<Dashboard>('/dashboard', { branchId }),

  patients: (query: PatientListQuery = {}) =>
    apiClient.get<Page<Patient>>('/patients', { ...query }),

  patient: (id: number) => apiClient.get<PatientDetail>(`/patients/${id}`),

  createPatient: (payload: PatientPayload) => apiClient.post<Patient>('/patients', payload),

  updatePatient: (id: number, payload: PatientPayload) =>
    apiClient.patch<Patient>(`/patients/${id}`, payload),

  deletePatient: (id: number) => apiClient.delete<null>(`/patients/${id}`),

  patientConsent: (id: number) => apiClient.get<PatientConsent | null>(`/patients/${id}/consent`),

  patientTimeline: (id: number) => apiClient.get<TimelineItem[]>(`/patients/${id}/timeline`),

  patientExams: (id: number) => apiClient.get<Exam[]>(`/patients/${id}/exams`),

  exam: (id: number) => apiClient.get<Exam>(`/exams/${id}`),

  createExam: (payload: ExamPayload) => apiClient.post<Exam>('/exams', payload),

  updateExam: (id: number, payload: ExamPayload) => apiClient.patch<Exam>(`/exams/${id}`, payload),

  examPrint: (id: number) => apiClient.get<ExamPrint>(`/exams/${id}/print`),

  appointments: (query: AppointmentQuery = {}) =>
    apiClient.get<AppointmentList>('/appointments', { ...query }),

  createAppointment: (payload: AppointmentPayload) =>
    apiClient.post<Appointment>('/appointments', payload),

  updateAppointment: (id: number, changes: AppointmentChanges) =>
    apiClient.patch<Appointment>(`/appointments/${id}`, changes),

  setAppointmentStatus: (id: number, status: AppointmentStatus) =>
    apiClient.post<Appointment>(`/appointments/${id}/status`, { status }),

  availability: (query: AvailabilityQuery) =>
    apiClient.get<Availability>('/appointments/availability', { ...query }),

  remindAppointment: (id: number) => apiClient.post<ReminderResult>(`/appointments/${id}/remind`),

  followUps: (query: FollowUpQuery = {}) =>
    apiClient.get<Page<FollowUp>>('/follow-ups', { ...query }),

  createFollowUp: (body: { patientId: number; dueOn: Day; note: string }) =>
    apiClient.post<FollowUp>('/follow-ups', body),

  completeFollowUp: (id: number, result?: string) =>
    apiClient.post<FollowUp>(`/follow-ups/${id}/done`, { result }),

  dismissFollowUp: (id: number) => apiClient.post<FollowUp>(`/follow-ups/${id}/dismiss`),

  snoozeFollowUp: (id: number, dueOn: Day) =>
    apiClient.post<FollowUp>(`/follow-ups/${id}/snooze`, { dueOn }),

  birthdays: (days?: number, branchId?: number) =>
    apiClient.get<Birthday[]>('/crm/birthdays', { days, branchId }),

  crmSummary: (branchId?: number) => apiClient.get<CrmSummary>('/crm/summary', { branchId }),
};
