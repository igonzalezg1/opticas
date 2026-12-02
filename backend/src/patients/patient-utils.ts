import { Patient, patientFullName } from './patient.entity';

export const blank = (value: string | null | undefined): string | null =>
  value?.trim() || null;

export function ageOn(birthDate: string | null, today: string): number | null {
  if (!birthDate) return null;
  const [birthYear, birthMonth, birthDay] = birthDate.split('-').map(Number);
  const [year, month, day] = today.split('-').map(Number);
  const age = year - birthYear;
  const hadBirthday =
    month > birthMonth || (month === birthMonth && day >= birthDay);
  return hadBirthday ? age : age - 1;
}

/** Minúsculas y sin acentos, igual que `searchableSql`. */
export const normalizeSearch = (text: string): string =>
  text.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();

export const escapeLike = (text: string): string =>
  text.replace(/[\\%_]/g, (char) => `\\${char}`);

export const searchableSql = (expression: string): string =>
  `translate(lower(${expression}), 'áéíóúüñ', 'aeiouun')`;

export function toPatientView(patient: Patient, today: string) {
  return {
    ...patient,
    fullName: patientFullName(patient),
    age: ageOn(patient.birthDate, today),
  };
}

export type PatientView = ReturnType<typeof toPatientView>;
