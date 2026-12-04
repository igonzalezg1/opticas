import { inject, Injectable } from '@angular/core';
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
import { ApiClient } from './api-client';

/** Pacientes, exámenes, agenda, seguimiento y tablero de inicio. */
@Injectable({ providedIn: 'root' })
export class ClinicApi {
  private readonly client = inject(ApiClient);

  readonly dashboard = (branchId?: number) =>
    this.client.get<Dashboard>('/dashboard', { branchId });

  readonly patients = (query: PatientListQuery = {}) =>
    this.client.get<Page<Patient>>('/patients', { ...query });

  readonly patient = (id: number) => this.client.get<PatientDetail>(`/patients/${id}`);

  readonly createPatient = (payload: PatientPayload) =>
    this.client.post<Patient>('/patients', payload);

  readonly updatePatient = (id: number, payload: PatientPayload) =>
    this.client.patch<Patient>(`/patients/${id}`, payload);

  readonly deletePatient = (id: number) => this.client.delete<null>(`/patients/${id}`);

  readonly patientConsent = (id: number) =>
    this.client.get<PatientConsent | null>(`/patients/${id}/consent`);

  readonly patientTimeline = (id: number) =>
    this.client.get<TimelineItem[]>(`/patients/${id}/timeline`);

  readonly patientExams = (id: number) => this.client.get<Exam[]>(`/patients/${id}/exams`);

  readonly exam = (id: number) => this.client.get<Exam>(`/exams/${id}`);

  readonly createExam = (payload: ExamPayload) => this.client.post<Exam>('/exams', payload);

  readonly updateExam = (id: number, payload: ExamPayload) =>
    this.client.patch<Exam>(`/exams/${id}`, payload);

  readonly examPrint = (id: number) => this.client.get<ExamPrint>(`/exams/${id}/print`);

  readonly appointments = (query: AppointmentQuery = {}) =>
    this.client.get<AppointmentList>('/appointments', { ...query });

  readonly createAppointment = (payload: AppointmentPayload) =>
    this.client.post<Appointment>('/appointments', payload);

  readonly updateAppointment = (id: number, changes: AppointmentChanges) =>
    this.client.patch<Appointment>(`/appointments/${id}`, changes);

  readonly setAppointmentStatus = (id: number, status: AppointmentStatus) =>
    this.client.post<Appointment>(`/appointments/${id}/status`, { status });

  readonly availability = (query: AvailabilityQuery) =>
    this.client.get<Availability>('/appointments/availability', { ...query });

  readonly remindAppointment = (id: number) =>
    this.client.post<ReminderResult>(`/appointments/${id}/remind`);

  readonly followUps = (query: FollowUpQuery = {}) =>
    this.client.get<Page<FollowUp>>('/follow-ups', { ...query });

  readonly createFollowUp = (body: { patientId: number; dueOn: Day; note: string }) =>
    this.client.post<FollowUp>('/follow-ups', body);

  readonly completeFollowUp = (id: number, result?: string) =>
    this.client.post<FollowUp>(`/follow-ups/${id}/done`, { result });

  readonly dismissFollowUp = (id: number) =>
    this.client.post<FollowUp>(`/follow-ups/${id}/dismiss`);

  readonly snoozeFollowUp = (id: number, dueOn: Day) =>
    this.client.post<FollowUp>(`/follow-ups/${id}/snooze`, { dueOn });

  readonly birthdays = (days?: number, branchId?: number) =>
    this.client.get<Birthday[]>('/crm/birthdays', { days, branchId });

  readonly crmSummary = (branchId?: number) =>
    this.client.get<CrmSummary>('/crm/summary', { branchId });
}
