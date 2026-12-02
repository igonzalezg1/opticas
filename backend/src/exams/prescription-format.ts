import type { EyeRx, Prescription } from './prescription';

const signed = (value: number) => `${value > 0 ? '+' : ''}${value.toFixed(2)}`;

function describeEye(label: string, eye: EyeRx): string {
  const parts = [label];
  if (eye.sphere !== null && eye.sphere !== undefined) {
    parts.push(signed(eye.sphere));
  }
  if (eye.cylinder) parts.push(signed(eye.cylinder));
  if (eye.cylinder && eye.axis !== null && eye.axis !== undefined) {
    parts.push(`x ${eye.axis}`);
  }
  if (eye.add) parts.push(`ADD ${signed(eye.add)}`);
  return parts.join(' ');
}

export function describePrescription(prescription: Prescription): string {
  return `${describeEye('OD', prescription.od)} · ${describeEye('OS', prescription.os)}`;
}
