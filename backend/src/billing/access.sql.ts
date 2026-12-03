import { GRACE_DAYS, TRIAL_DAYS } from './plans';

/**
 * Lo mismo que `accessOf`, en SQL: la óptica `alias` tiene prueba o plan vigente. Sin fila de
 * suscripción (nadie de la óptica ha entrado aún) cuenta su prueba desde que se registró.
 */
export const hasAccessSql = (alias: string) => `(
  EXISTS (
    SELECT 1 FROM optica_subscriptions sub
    WHERE sub."opticaId" = ${alias}.id AND (
      sub.status = 'active'
      OR (sub.status IN ('trialing', 'canceled')
          AND GREATEST(sub."trialEndsAt", COALESCE(sub."paidUntil", sub."trialEndsAt")) > now())
      OR (sub.status = 'past_due'
          AND sub."paidUntil" + interval '${GRACE_DAYS} days' > now())
    )
  )
  OR (
    NOT EXISTS (SELECT 1 FROM optica_subscriptions sub WHERE sub."opticaId" = ${alias}.id)
    AND ${alias}."createdAt" + interval '${TRIAL_DAYS} days' > now()
  )
)`;
