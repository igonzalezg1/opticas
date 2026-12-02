import { describe, expect, it } from 'vitest';
import {
  describeEye,
  describePrescription,
  diopterInputText,
  emptyPrescription,
  formatDiopter,
  parseDiopter,
  prescriptionProblems,
  stepField,
  transposeCylinder,
} from './prescription';

describe('prescription', () => {
  it('formatea dioptrías con signo y dos decimales', () => {
    expect(formatDiopter(-2.25)).toBe('−2.25');
    expect(formatDiopter(1.5)).toBe('+1.50');
    expect(formatDiopter(0)).toBe('plano');
    expect(formatDiopter(null)).toBe('—');
    expect(diopterInputText(-0.5)).toBe('-0.50');
    expect(diopterInputText(2)).toBe('+2.00');
  });

  it('lee lo que escribe el personal', () => {
    expect(parseDiopter('−2.25')).toBe(-2.25);
    expect(parseDiopter('+1,5')).toBe(1.5);
    expect(parseDiopter('plano')).toBe(0);
    expect(parseDiopter('  ')).toBeNull();
    expect(parseDiopter('2.2.1')).toBeNaN();
  });

  it('describe la graduación en una línea', () => {
    const rx = emptyPrescription();
    rx.od = { ...rx.od, sphere: -2.25, cylinder: -0.75, axis: 180 };
    rx.os = { ...rx.os, sphere: 1.5, add: 2 };
    expect(describeEye(rx.od)).toBe('−2.25 −0.75 × 180°');
    expect(describePrescription(rx)).toBe('OD −2.25 −0.75 × 180° · OI +1.50 ADD +2.00');
  });

  it('avanza con las flechas en pasos de 0.25', () => {
    expect(stepField('sphere', null, 1)).toBe(0.25);
    expect(stepField('sphere', -2, -1)).toBe(-2.25);
    expect(stepField('sphere', 1, 1, true)).toBe(2);
    expect(stepField('sphere', 30, 1)).toBe(30);
    expect(stepField('add', null, 1)).toBe(0.25);
    expect(stepField('add', 0.25, -1)).toBeNull();
    expect(stepField('axis', 180, 1)).toBe(180);
    expect(stepField('axis', 90, -1, true)).toBe(80);
  });

  it('transpone el cilindro', () => {
    const eye = { ...emptyPrescription().od, sphere: -2, cylinder: -1, axis: 10 };
    expect(transposeCylinder(eye)).toMatchObject({ sphere: -3, cylinder: 1, axis: 100 });
    expect(transposeCylinder({ ...eye, axis: 90 }).axis).toBe(180);
    expect(transposeCylinder({ ...eye, axis: 180 }).axis).toBe(90);
    expect(transposeCylinder({ ...eye, cylinder: null })).toEqual({ ...eye, cylinder: null });
  });

  it('detecta lo que el API rechazaría', () => {
    const rx = emptyPrescription();
    expect(prescriptionProblems(rx)).toEqual({});
    rx.od = { ...rx.od, sphere: -2.3, cylinder: -1 };
    rx.os = { ...rx.os, sphere: 31, axis: 200 };
    rx.pdFar = 90;
    expect(prescriptionProblems(rx)).toEqual({
      'od.sphere': 'step',
      'od.axis': 'axisRequired',
      'os.sphere': 'range',
      'os.axis': 'axisRange',
      pdFar: 'pupil',
    });
  });
});
