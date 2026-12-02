import { useEffect, useState } from 'react';
import { AccessibilityInfo, Easing } from 'react-native';

/** La única curva del sistema: `cubic-bezier(0.16, 1, 0.3, 1)`. */
export const ease = Easing.bezier(0.16, 1, 0.3, 1);

export const duration = {
  enter: 350,
  list: 400,
  stagger: 50,
  pressIn: 120,
  pressOut: 180,
  modal: 280,
  modalOut: 200,
  scrim: 200,
  confirm: 300,
  skeleton: 1400,
} as const;

/** A partir del sexto elemento la lista entra junta. */
export const MAX_STAGGERED = 6;

/** Retraso de entrada del elemento `index` de una lista escalonada. */
export function staggerDelay(index: number): number {
  return Math.min(Math.max(index, 0), MAX_STAGGERED - 1) * duration.stagger;
}

// Se lee una vez al arrancar para que la primera pantalla ya lo sepa.
let reduceMotion = false;
const listeners = new Set<(value: boolean) => void>();

AccessibilityInfo.isReduceMotionEnabled()
  .then((value) => setReduceMotion(value))
  .catch(() => undefined);
AccessibilityInfo.addEventListener?.('reduceMotionChanged', (value) => setReduceMotion(value));

function setReduceMotion(value: boolean) {
  reduceMotion = value;
  listeners.forEach((listener) => listener(value));
}

/** Valor actual de "reducir movimiento", sin suscribirse. */
export function prefersReducedMotion(): boolean {
  return reduceMotion;
}

/** `true` si el usuario pidió reducir el movimiento: todo aparece directo. */
export function useReduceMotion(): boolean {
  const [value, setValue] = useState(reduceMotion);
  useEffect(() => {
    listeners.add(setValue);
    setValue(reduceMotion);
    return () => {
      listeners.delete(setValue);
    };
  }, []);
  return value;
}
