import { t } from '../../../core/i18n/i18n';
import { AppointmentStatus } from '../../../core/models/clinic';
import { Badge } from '../badge/badge';

const TONES = {
  scheduled: 'neutral',
  confirmed: 'info',
  arrived: 'warning',
  done: 'success',
  cancelled: 'neutral',
  no_show: 'danger',
} as const;

export function ClinicStatusBadge({ status }: { status: AppointmentStatus }) {
  return <Badge tone={TONES[status]} label={t(`agenda.status.${status}`)} />;
}
