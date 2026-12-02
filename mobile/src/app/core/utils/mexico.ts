/** Deja el teléfono en 10 dígitos (México); `null` si no lo es. */
export function normalizePhone(raw: string | null | undefined): string | null {
  const digits = (raw ?? '').replace(/\D/g, '');
  const local =
    digits.length === 12 && digits.startsWith('52')
      ? digits.slice(2)
      : digits.length === 13 && digits.startsWith('521')
        ? digits.slice(3)
        : digits;
  return local.length === 10 ? local : null;
}

/** `3312345678` → `33 1234 5678`. */
export function formatPhone(phone: string | null | undefined): string {
  const digits = normalizePhone(phone);
  if (!digits) return phone ?? '';
  return `${digits.slice(0, 2)} ${digits.slice(2, 6)} ${digits.slice(6)}`;
}

/** Enlace para abrir WhatsApp con un texto ya escrito. */
export function whatsappLink(phone: string, text = ''): string {
  const digits = normalizePhone(phone) ?? phone.replace(/\D/g, '');
  return `https://wa.me/52${digits}${text ? `?text=${encodeURIComponent(text)}` : ''}`;
}

const PESOS = new Intl.NumberFormat('es-MX', {
  style: 'currency',
  currency: 'MXN',
  minimumFractionDigits: 2,
});

/** `1234.5` → `$1,234.50`. */
export const pesos = (amount: number | null | undefined) => PESOS.format(amount ?? 0);

/** Domicilio en una línea con lo que haya. */
export function addressLine(place: {
  street?: string | null;
  neighborhood?: string | null;
  city?: string | null;
  state?: string | null;
  postalCode?: string | null;
}): string {
  return [place.street, place.neighborhood, place.city, place.state, place.postalCode]
    .filter(Boolean)
    .join(', ');
}
