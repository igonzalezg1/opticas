import { useT } from '../../core/i18n/use-t';
import { ReservationStatus } from '../../core/models/portal';
import { Badge } from '../../shared/components/badge/badge';

const TONES = {
  pending: 'warning',
  confirmed: 'success',
  fulfilled: 'success',
  rejected: 'danger',
  cancelled: 'neutral',
  expired: 'neutral',
} as const;

export function ReservationStatusBadge({ status }: { status: ReservationStatus }) {
  const t = useT();
  return <Badge label={t(`reservations.status.${status}`)} tone={TONES[status]} />;
}
