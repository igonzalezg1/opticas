import { t } from '../../../core/i18n/i18n';
import { LabOrderStatus, SaleStatus } from '../../../core/models/money';
import { Badge } from '../badge/badge';

const SALE_TONE = {
  quote: 'neutral',
  open: 'warning',
  paid: 'success',
  cancelled: 'danger',
} as const;

const LAB_TONE = {
  ordered: 'neutral',
  in_lab: 'info',
  beveling: 'info',
  ready: 'success',
  delivered: 'neutral',
  cancelled: 'danger',
} as const;

export function SaleStatusBadge({ status }: { status: SaleStatus }) {
  return <Badge tone={SALE_TONE[status]} label={t(`sales.status.${status}`)} />;
}

export function LabStatusBadge({ status }: { status: LabOrderStatus }) {
  return <Badge tone={LAB_TONE[status]} label={t(`lab.status.${status}`)} />;
}
