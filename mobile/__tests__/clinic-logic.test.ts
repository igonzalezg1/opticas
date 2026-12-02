import { ExamPrint } from '../src/app/core/models/clinic';
import { emptyPrescription } from '../src/app/core/utils/prescription';
import { examShareText } from '../src/app/shared/components/exam-print/exam-share-text';
import {
  emptyPatientForm,
  maskBirthDate,
  patientFormErrors,
  patientFormPayload,
} from '../src/app/shared/components/patient-form/patient-form-state';
import { toggleSignText } from '../src/app/shared/components/exam-rx-input/exam-rx-texts';
import { examPayload, emptyExamForm } from '../src/app/pages/new-exam/exam-form-state';

const print = (): ExamPrint => {
  const prescription = emptyPrescription();
  prescription.od = { ...prescription.od, sphere: -1.25, cylinder: -0.5, axis: 180, add: 1.5 };
  prescription.os = { ...prescription.os, sphere: 0 };
  prescription.pdFar = 62;
  return {
    optica: { name: 'Óptica Centro', logo: null, phone: null },
    branch: {
      name: 'Sucursal Centro',
      street: 'Juárez 10',
      neighborhood: null,
      city: 'Guadalajara',
      state: 'JAL',
      postalCode: '44100',
      phone: '3312345678',
      timezone: 'America/Mexico_City',
    },
    patient: { id: 1, fullName: 'Laura Pérez', age: 34 },
    optometrist: { name: 'Ana Ruiz' },
    examinedAt: '2026-11-20T18:00:00.000Z',
    prescription,
    recommendation: 'Usar los lentes todo el día.',
    nextExamOn: '2027-11-20',
  };
};

describe('receta para compartir', () => {
  it('lleva óptica, paciente, graduación, medidas, recomendación y firma', () => {
    const message = examShareText(print(), 'Jalisco');
    expect(message).toContain('Óptica Centro');
    expect(message).toContain('Juárez 10, Guadalajara, Jalisco, 44100');
    expect(message).toContain('33 1234 5678');
    expect(message).toContain('Laura Pérez · 34 años');
    expect(message).toContain('OD: Esfera −1.25 · Cilindro −0.50 · Eje 180° · Adición +1.50');
    expect(message).toContain('OI: Esfera plano');
    expect(message).toContain('DIP lejos: 62 mm');
    expect(message).toContain('Usar los lentes todo el día.');
    expect(message).toContain('Próxima revisión:');
    expect(message).toContain('Optometrista: Ana Ruiz');
  });
});

describe('formulario de paciente', () => {
  it('exige nombre y revisa teléfono, correo, fecha y código postal', () => {
    const form = {
      ...emptyPatientForm(),
      phone: '123',
      email: 'sin-arroba',
      birthDate: '2999-01-01',
      postalCode: '123',
    };
    expect(Object.keys(patientFormErrors(form, 'all', '2026-12-01')).sort()).toEqual([
      'birthDate',
      'email',
      'firstName',
      'phone',
      'postalCode',
    ]);
  });

  it('pide completos los datos fiscales y manda el teléfono normalizado por el API', () => {
    const form = { ...emptyPatientForm(), firstName: 'Ana', withFiscal: true };
    expect(patientFormErrors(form, 'all', '2026-12-01').fiscal).toBeDefined();
    const ok = {
      ...form,
      phone: '33 1234 5678',
      acceptPrivacy: true,
      fiscal: {
        rfc: 'xaxx010101000',
        legalName: 'Ana',
        taxRegime: '612',
        cfdiUse: 'd01',
        postalCode: '44100',
      },
    };
    const payload = patientFormPayload(ok, 'all', null, true);
    expect(payload.fiscal?.rfc).toBe('XAXX010101000');
    expect(payload.fiscal?.cfdiUse).toBe('D01');
    expect(payload.acceptPrivacy).toBe(true);
    expect(payload.allowDuplicate).toBe(true);
    expect(payload.history).toMatchObject({ diabetes: false });
  });

  it('en la pestaña de antecedentes solo manda el historial', () => {
    const form = emptyPatientForm();
    form.history.diabetes = true;
    form.history.screenHours = '6,5';
    const payload = patientFormPayload(form, 'history', null, false);
    expect(payload.firstName).toBeUndefined();
    expect(payload.history).toMatchObject({ diabetes: true, screenHours: 6.5 });
  });

  it('da formato a la fecha de nacimiento mientras se teclea', () => {
    expect(maskBirthDate('19930822')).toBe('1993-08-22');
    expect(maskBirthDate('1993')).toBe('1993');
    expect(maskBirthDate('199308')).toBe('1993-08');
  });
});

describe('captura del examen', () => {
  it('cambia el signo de una dioptría', () => {
    expect(toggleSignText('+1.25')).toBe('-1.25');
    expect(toggleSignText('-1.25')).toBe('+1.25');
    expect(toggleSignText('')).toBe('-');
  });

  it('manda la próxima revisión a 12 meses por omisión y null si no hay', () => {
    const base = {
      form: emptyExamForm(),
      prescription: emptyPrescription(),
      previous: emptyPrescription(),
      showPrevious: false,
      showKeratometry: false,
      showLens: false,
      noNextExam: false,
      nextExamOn: '2027-12-01',
    };
    expect(examPayload(base).nextExamOn).toBe('2027-12-01');
    expect(examPayload({ ...base, noNextExam: true }).nextExamOn).toBeNull();
  });
});
