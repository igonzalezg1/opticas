import { NotificationsService } from '../notifications/notifications.service';
import type { FollowUpType } from './follow-up.entity';

export interface WhatsappSuggestion {
  body: string;
  link: string;
}

/** Los que son una invitación a comprar o volver; los demás avisan de algo que ya existe. */
const PROMOTIONAL_TYPES: FollowUpType[] = [
  'annual_exam',
  'contact_lens_refill',
  'portal_lead',
  'custom',
];

export const isPromotional = (type: FollowUpType | 'birthday'): boolean =>
  type === 'birthday' || PROMOTIONAL_TYPES.includes(type);

interface Recipient {
  firstName: string;
  phone: string | null;
  marketingConsent: boolean;
}

function suggest(
  body: string,
  opticaName: string,
  phone: string | null,
): WhatsappSuggestion | null {
  if (!phone) return null;
  const signed = `${body}\n— ${opticaName}`;
  return {
    body: signed,
    link: NotificationsService.whatsappLink(phone, signed),
  };
}

export function followUpWhatsapp(
  type: FollowUpType,
  patient: Recipient,
  opticaName: string,
  note: string | null,
): WhatsappSuggestion | null {
  if (isPromotional(type) && !patient.marketingConsent) return null;
  const name = patient.firstName;
  const texts: Record<FollowUpType, string> = {
    annual_exam: `Hola ${name}, ya toca tu revisión anual de la vista. ¿Te agendamos una cita?`,
    contact_lens_refill: `Hola ${name}, es buen momento de reponer tus lentes de contacto. ¿Te los dejamos listos?`,
    warranty: `Hola ${name}, la garantía de tus lentes está por vencer. Si quieres que los revisemos, pasa a la óptica.`,
    portal_lead: `Hola ${name}, vimos que te interesó uno de nuestros modelos. ¿Te ayudamos con tu compra?`,
    reservation: `Hola ${name}, tienes un apartado esperándote. ¿Cuándo pasas por él?`,
    pickup: `Hola ${name}, tus lentes ya están listos. Puedes recogerlos en la óptica.`,
    custom: `Hola ${name}, te escribimos de ${opticaName}.${note ? ` ${note}` : ''}`,
  };
  return suggest(texts[type], opticaName, patient.phone);
}

export function birthdayWhatsapp(
  patient: Recipient,
  opticaName: string,
): WhatsappSuggestion | null {
  if (!patient.marketingConsent) return null;
  return suggest(
    `¡Feliz cumpleaños, ${patient.firstName}! Te deseamos un excelente día.`,
    opticaName,
    patient.phone,
  );
}
