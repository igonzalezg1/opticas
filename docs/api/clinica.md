# API de clínica: pacientes, exámenes, agenda, seguimiento y tablero

Todas las rutas llevan el prefijo `/api`, piden sesión (`Authorization: Bearer`) y son del personal de
una óptica. «Todo el personal» = dueño, optometrista, vendedor, caja y laboratorio. Un id de otra
óptica siempre responde 404. Quien trabaja en una sucursal (todos menos el dueño) solo ve y modifica lo de la suya;
lo de otra sucursal también responde 404 (ver [`cuentas.md`](cuentas.md)). El dueño ve todas. Fechas y horas viajan en UTC (ISO 8601); los días locales son `YYYY-MM-DD`.

Errores: `{ statusCode, message, code?, ...extras }`. Los `code` de abajo son los que el cliente debe
distinguir; una validación fallida (propiedad desconocida, tipo incorrecto) es 400 sin `code`.

```ts
interface Page<T> { items: T[]; total: number; page: number; limit: number }
type Day = string; // 'YYYY-MM-DD'
```

## Pacientes

### Forma

```ts
interface PatientHistory {
  diabetes?: boolean; hypertension?: boolean; glaucoma?: boolean; cataracts?: boolean;
  familyHistory?: string; allergies?: string; medications?: string; eyeSurgeries?: string;
  usesGlasses?: boolean; usesContactLenses?: boolean; screenHours?: number; notes?: string;
}
interface FiscalData { rfc: string; legalName: string; taxRegime: string; cfdiUse: string; postalCode: string }

interface Patient {
  id: number; opticaId: number; branchId: number | null;
  firstName: string; lastName: string; fullName: string; age: number | null;
  phone: string | null;            // 10 dígitos
  email: string | null; birthDate: Day | null;
  gender: 'female' | 'male' | 'other' | null; occupation: string | null;
  street: string | null; neighborhood: string | null; city: string | null;
  state: string | null;            // código de estado, p. ej. 'JAL'
  postalCode: string | null;
  source: 'walk_in' | 'portal' | 'referral' | 'campaign' | 'other';
  isProspect: boolean; history: PatientHistory; fiscal: FiscalData | null;
  notes: string | null; privacyAcceptedAt: string | null; marketingConsent: boolean;
  privacySignedAt: string | null;  // firmó el aviso en el sistema
  active: boolean; createdAt: string; updatedAt: string;
}
```

Cada paciente pertenece a una sola sucursal (`branchId`, la de alta): quien tiene sucursal solo lo lista, lo abre, lo edita y lo usa en
exámenes, ventas, citas, seguimientos y apartados si es de la suya; en su detalle, línea de tiempo y resumen solo cuenta lo de su sucursal.
Los prospectos del portal nacen en la sucursal donde apartaron o dejaron sus datos; si la misma persona llega a otra sucursal se
crea otro prospecto allí. Un paciente sin sucursal (`null`, solo de datos antiguos) lo ve únicamente el dueño.

### `GET /patients`
Todo el personal. Solo pacientes activos, por nombre.
Query: `q?` (nombre completo, correo o teléfono; sin acentos ni mayúsculas; el teléfono solo si `q` parece número),
`prospects?: 'true' | 'false'`, `page?`, `limit?` (1–100, omisión 20). Respuesta: `Page<Patient>`.

### `POST /patients`
Todo el personal. 201 → `Patient`.
Body: `firstName` (obligatorio), `lastName?`, `phone?`, `email?`, `birthDate?` (no futura), `gender?`, `occupation?`,
`street?`, `neighborhood?`, `city?`, `state?`, `postalCode?` (5 dígitos), `source?` (omisión `walk_in`),
`history?`, `fiscal?` (`FiscalData`), `notes?`, `marketingConsent?` (omisión `true`), `acceptPrivacy?`, `consent?`, `allowDuplicate?`,
`branchId?` (sucursal de alta; omisión la del usuario o la primera activa).
- El teléfono se normaliza a 10 dígitos (acepta `+52`, espacios, guiones). Si no es válido: 400.
- `acceptPrivacy: true` llena `privacyAcceptedAt` (si ya tenía fecha, la conserva). Es para quien firmó en papel.
- `consent: { text, signature, signatureWidth, signatureHeight, signedBy? }` guarda la firma del aviso hecha en pantalla y llena
  `privacySignedAt` (y `privacyAcceptedAt` si estaba vacío). `text` es lo que leyó el paciente (100–5000 caracteres); `signature`, el
  atributo `d` de un `<path>` SVG (solo comandos de trazo y números) sobre un lienzo de `signatureWidth` × `signatureHeight`;
  `signedBy`, el nombre del padre, madre o tutor cuando no firma el paciente.
- Errores: 409 `PHONE_TAKEN` `{ patientId }` si ya hay un paciente activo con ese teléfono en la óptica (quien tiene sucursal, solo en la suya), salvo `allowDuplicate: true`.

### `PATCH /patients/:id`
Todo el personal. Mismo body que el alta, todo opcional y sin `branchId`. `history` se mezcla con la existente;
`fiscal: null` la borra. Cambiar el teléfono repite la validación de `PHONE_TAKEN`. 200 → `Patient`.

### `GET /patients/:id/consent`
Todo el personal. La firma más reciente del aviso de privacidad, o vacío si no ha firmado en el sistema.
```ts
interface PatientConsent {
  id: number; text: string; signature: string; signatureWidth: number; signatureHeight: number;
  signedBy: string | null; signedAt: string;
}
```

### `GET /patients/:id`
Todo el personal.
```ts
interface PatientDetail extends Patient {
  summary: {
    age: number | null;
    lastExam: { id: number; examinedAt: string; prescription: Prescription } | null;
    pendingBalance: number;        // suma de total − paid de sus ventas `open`
    salesCount: number;            // ventas `open` y `paid`
    pendingFollowUps: number;
    activeReservations: number;    // apartados `pending` o `confirmed`
    nextAppointment: { id: number; branchId: number; startsAt: string; type: AppointmentType; status: AppointmentStatus } | null;
  };
}
```

### `GET /patients/:id/timeline`
Todo el personal. Lo más reciente primero, máximo 200 elementos.
```ts
interface TimelineItem {
  type: 'exam' | 'sale' | 'lab_order' | 'reservation' | 'appointment';
  id: number; at: string; title: string; detail: string;
}
```
`at`: fecha del examen, creación de venta/orden/apartado, o inicio de la cita (las canceladas no salen).

### `DELETE /patients/:id`
Solo dueño. Baja lógica; 204. Sus seguimientos pendientes se descartan.

## Exámenes de la vista

### Forma

```ts
interface EyeRx {
  sphere: number | null; cylinder: number | null; axis: number | null; add: number | null;
  prism: number | null; prismBase: string | null; acuity: string | null;
}
interface Prescription {
  od: EyeRx; os: EyeRx;
  pdFar: number | null; pdNear: number | null; pdRight: number | null; pdLeft: number | null;
  fittingHeight: number | null;
}
interface Exam {
  id: number; patientId: number; branchId: number;
  optometrist: { id: number; name: string | null };
  examinedAt: string; reason: string | null;
  previousPrescription: Prescription | null;
  acuity: { odUncorrected?: string; osUncorrected?: string; odCorrected?: string; osCorrected?: string; bothCorrected?: string; near?: string };
  prescription: Prescription;
  keratometry: { odK1?: number; odK2?: number; odAxis?: number; osK1?: number; osK2?: number; osAxis?: number } | null;
  iopRight: number | null; iopLeft: number | null;   // mmHg
  contactLens: { od: ContactLensEye; os: ContactLensEye; replacement?: string | null; notes?: string | null } | null;
  diagnosis: string | null; recommendation: string | null;
  nextExamOn: Day | null; notes: string | null; createdAt: string; updatedAt: string;
}
interface ContactLensEye { brand?: string | null; power: number | null; cylinder?: number | null; axis?: number | null; add?: number | null; baseCurve?: number | null; diameter?: number | null }
```

Reglas de la receta (400 `INVALID_PRESCRIPTION`): esfera y cilindro múltiplos de 0.25 entre −30 y +30; eje
entero 0–180, obligatorio si hay cilindro distinto de 0; adición múltiplo de 0.25 entre 0.25 y 4; distancias
interpupilares (`pdFar`, `pdNear`, `pdRight`, `pdLeft`) entre 20 y 80 mm. En `od` y `os` los campos que no se mandan quedan en `null`.

### `POST /exams`
Optometrista y dueño. 201 → `Exam`.
Body: `patientId` y `prescription` (obligatorios); `branchId?`, `examinedAt?` (omisión ahora; no futura),
`optometristId?`, `reason?`, `previousPrescription?`, `acuity?`, `keratometry?`, `iopRight?`, `iopLeft?` (0–80),
`contactLens?`, `diagnosis?`, `recommendation?`, `nextExamOn?` (`Day`), `notes?`.
- `optometristId` omitido = quien lo crea. Solo el dueño puede mandar otro (403 si no); debe ser optometrista o dueño activo de la óptica (400 si no).
- Al guardar: el prospecto deja de serlo; `nextExamOn` omitido = 12 meses después del examen (`null` = sin siguiente revisión);
  se agenda el seguimiento `annual_exam` (refType `exam`) y se descartan las revisiones anuales pendientes de exámenes anteriores.
  Un examen con fecha anterior a otro más reciente no toca los seguimientos.

### `GET /patients/:id/exams`
Todo el personal. `Exam[]`, el más reciente primero.

### `GET /exams/:id`
Todo el personal. → `Exam`.

### `PATCH /exams/:id`
Optometrista y dueño. Mismo body que el alta, todo opcional y sin `patientId`/`branchId`. `prescription` se reemplaza completa y se revalida.
Si cambia `nextExamOn` y es el examen más reciente del paciente, su seguimiento se mueve (o se descarta con `null`).

### `GET /exams/:id/print`
Todo el personal.
```ts
interface ExamPrint {
  optica: { name: string; logo: { id: string; url: string } | null; phone: string | null };
  branch: { name: string; street: string | null; neighborhood: string | null; city: string | null;
            state: string | null; postalCode: string | null; phone: string | null; timezone: string };
  patient: { id: number; fullName: string; age: number | null };   // edad al día del examen
  optometrist: { name: string } | null;
  examinedAt: string; prescription: Prescription;
  recommendation: string | null; nextExamOn: Day | null;
}
```

## Agenda

```ts
type AppointmentType = 'exam' | 'pickup' | 'adjustment' | 'contact_lens' | 'other';
type AppointmentStatus = 'scheduled' | 'confirmed' | 'arrived' | 'done' | 'cancelled' | 'no_show';
interface Appointment {
  id: number; branchId: number;
  patient: { id: number; fullName: string; phone: string | null } | null;
  customerName: string | null; customerPhone: string | null;     // cuando no es paciente
  optometrist: { id: number; name: string | null } | null;
  startsAt: string; endsAt: string; type: AppointmentType; status: AppointmentStatus;
  notes: string | null; reservationId: number | null; reminderSentAt: string | null; createdAt: string;
}
```

### `GET /appointments`
Todo el personal. Query: `branchId?`, `from?`, `to?` (`Day` locales de la sucursal; omisión: hoy; máximo 62 días),
`optometristId?`, `status?`. Orden por hora.
```ts
{ branchId: number; timezone: string; from: Day; to: Day; items: Appointment[] }
```

### `POST /appointments`
Todo el personal. 201 → `Appointment`.
Body: `startsAt` (obligatorio, ISO); `patientId` **o** `customerName` + `customerPhone` (uno de los dos grupos es obligatorio);
`branchId?`, `optometristId?` (optometrista o dueño activo), `durationMinutes?` (5–480, omisión 30), `type?` (omisión `exam`),
`notes?`, `reservationId?`, `force?`.
- 400 `PAST_DATE` si empieza antes de ahora.
- 400 `CLOSED_DAY` u `OUTSIDE_HOURS` si la sucursal tiene horario (`Branch.schedule`) y la cita no cabe completa en un tramo
  de ese día. `force` no lo salta.
- 409 `SLOT_TAKEN` `{ appointmentId }`: con optometrista, si ya tiene una cita no cancelada que se traslapa (en cualquier sucursal de la óptica);
  sin optometrista, si la sucursal ya tiene una cita no cancelada con la misma hora de inicio. `force: true` la agenda de todos modos.

### `PATCH /appointments/:id`
Todo el personal. Body (todo opcional): `startsAt`, `durationMinutes`, `type`, `notes`, `optometristId` (`null` = cualquiera), `force`.
Reagendar, cambiar duración u optometrista repite la validación de `SLOT_TAKEN` y `PAST_DATE`; cambiar hora o duración,
también la del horario de la sucursal (`CLOSED_DAY`, `OUTSIDE_HOURS`); al cambiar `startsAt` se reinicia `reminderSentAt`.
Solo citas `scheduled` o `confirmed` (409 `NOT_EDITABLE`).

### `POST /appointments/:id/status`
Todo el personal. Body `{ status: AppointmentStatus }`. 200 → `Appointment`.
`done` y `cancelled` son finales: cambiarlas a otro estado es 409 `INVALID_STATUS`.

### `GET /appointments/availability`
Todo el personal. Query: `date` (obligatorio, `Day` local), `branchId?`, `optometristId?`, `durationMinutes?` (omisión 30).
Huecos cada 30 min dentro del horario de la sucursal (`Branch.schedule`) que terminan a más tardar al cierre de su tramo; si la
sucursal no tiene horario, entre 09:00 y 19:00. Sin los pasados ni los ocupados (misma regla de choque que `SLOT_TAKEN`).
`closed` es `true` si la sucursal tiene horario y ese día no atiende.
```ts
{ branchId: number; timezone: string; date: Day; durationMinutes: number; closed: boolean; slots: { startsAt: string; time: string /* 'HH:mm' local */ }[] }
```

### `POST /appointments/:id/remind`
Todo el personal. Manda el recordatorio por correo al paciente con fecha y hora de la sucursal. Si el paciente no tiene correo (o la cita es de alguien sin expediente), no se envía nada (`sent: false`) y solo regresa `whatsappLink` para que el personal lo mande desde su WhatsApp. `whatsappLink` es `null` si no hay teléfono. 200:
```ts
{ sent: boolean; reminderSentAt: string | null; body: string; whatsappLink: string | null }
```
Errores: 400 `NO_CONTACT` (sin correo ni teléfono); 409 `NOT_REMINDABLE` (la cita no está `scheduled` ni `confirmed`).
Además el API avisa solo, cada 30 minutos, de las citas `scheduled`/`confirmed` que empiezan en las próximas 24 h y no tienen recordatorio.

## Seguimiento de clientes

```ts
type FollowUpType = 'annual_exam' | 'contact_lens_refill' | 'warranty' | 'portal_lead' | 'reservation' | 'pickup' | 'custom';
interface FollowUp {
  id: number; type: FollowUpType; status: 'pending' | 'done' | 'dismissed';
  dueOn: Day; note: string | null; result: string | null;
  refType: string | null; refId: number | null; branchId: number | null;
  doneAt: string | null; createdAt: string;
  patient: { id: number; fullName: string; phone: string | null; marketingConsent: boolean } | null;
  whatsapp: { body: string; link: string } | null;
}
```
`whatsapp` es el texto sugerido (firmado con el nombre de la óptica) y su enlace `wa.me`. Es `null` si el paciente no tiene teléfono o si
no acepta mensajes (`marketingConsent: false`) y el tipo es promocional (`annual_exam`, `contact_lens_refill`, `portal_lead`, `custom`).
Los avisos de algo que ya existe (`warranty`, `reservation`, `pickup`) salen siempre.

### `GET /follow-ups`
Todo el personal. Query: `status?` (`pending` | `done` | `dismissed` | `all`; omisión `pending`),
`type?`, `due?` (`today` | `overdue` | `upcoming` | `all`; omisión: con `status` pendiente, vencidos y de hoy; con otro, todos),
`branchId?` (muestra los de esa sucursal y los sin sucursal; quien tiene sucursal solo ve los de la suya), `patientId?`, `page?`, `limit?`. «Hoy» es el de la sucursal resuelta.
Orden por fecha. Respuesta: `Page<FollowUp>`. Los de pacientes dados de baja no salen.

### `POST /follow-ups`
Todo el personal. Body: `patientId`, `dueOn` (no anterior a hoy), `note` (1–200) obligatorios; `type?: 'custom'`. 201 → `FollowUp`.

### `POST /follow-ups/:id/done`
Body `{ result?: string }`. 200 → `FollowUp`.

### `POST /follow-ups/:id/dismiss`
Sin body. 200 → `FollowUp`.

### `POST /follow-ups/:id/snooze`
Body `{ dueOn: Day }` (no anterior a hoy). 200 → `FollowUp`.

Las tres acciones solo sirven con seguimientos pendientes: si no, 409 `NOT_PENDING`.

### `GET /crm/birthdays`
Todo el personal. Query: `days?` (0–60, omisión 7), `branchId?` (define «hoy»). Pacientes activos con cumpleaños de hoy a `days` días,
cruzando el fin de año; quien nació un 29 de febrero cumple el 28 en años no bisiestos.
```ts
{ date: Day; daysUntil: number; turns: number;
  patient: { id: number; fullName: string; phone: string | null; birthDate: Day; marketingConsent: boolean };
  whatsapp: { body: string; link: string } | null }[]
```

### `GET /crm/summary`
Todo el personal. Query: `branchId?`.
```ts
{ followUpsToday: number; overdue: number; birthdaysThisWeek: number; uncontactedProspects: number }
```
`uncontactedProspects`: prospectos activos que aún no tienen ningún seguimiento terminado.

## Tablero de inicio

### `GET /dashboard`
Todo el personal. Query: `branchId?`. Solo lectura; «hoy» es el día local de la sucursal.
```ts
interface Dashboard {
  date: Day; timezone: string; branch: { id: number; name: string };
  appointments: { count: number;      // citas de hoy no canceladas
                  items: { id: number; startsAt: string; endsAt: string; type: AppointmentType; status: AppointmentStatus; patientName: string | null }[] }; // las primeras 10
  sales: { count: number;             // ventas de hoy (abiertas y pagadas)
           collected: number | null } // pagos no anulados de hoy; null salvo dueño y caja
  reservationsToConfirm: number;      // apartados del portal pendientes
  lab: { ready: number; overdue: number };        // listas para entregar; atrasadas (promisedOn pasada sin entregar)
  followUps: { today: number; overdue: number };  // pendientes
  restock: { count: number; items: { productId: number; name: string; available: number; minQuantity: number }[] }; // los 5 más escasos
  cash: { open: boolean; openedAt: string | null };
}
```
