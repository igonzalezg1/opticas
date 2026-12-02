import type { CookieOptions, Request, Response } from 'express';

/**
 * Las webs mandan este encabezado en cada petición para decir cuál es. Solo con él se acepta la
 * cookie: una página ajena no puede ponerlo sin pasar por CORS, así que también frena el CSRF.
 */
export const SESSION_HEADER = 'x-session';

// El portal, `/panel` y `/admin` viven en el mismo dominio: cada uno con su cookie para no
// mezclar sesiones.
const COOKIE_NAMES = {
  panel: 'nitido_session',
  admin: 'nitido_admin_session',
  portal: 'nitido_portal_session',
} as const;

export type WebClient = keyof typeof COOKIE_NAMES;

export function webClientOf(req: Request): WebClient | null {
  const value = req.headers[SESSION_HEADER];
  return typeof value === 'string' && Object.hasOwn(COOKIE_NAMES, value)
    ? (value as WebClient)
    : null;
}

export function tokenFromCookie(req: Request): string | null {
  const client = webClientOf(req);
  if (!client) return null;
  const prefix = `${COOKIE_NAMES[client]}=`;
  const pair = (req.headers.cookie ?? '')
    .split(';')
    .map((part) => part.trim())
    .find((part) => part.startsWith(prefix));
  return pair ? pair.slice(prefix.length) : null;
}

const baseOptions = (secure: boolean): CookieOptions => ({
  httpOnly: true,
  secure,
  sameSite: 'strict',
  path: '/api',
});

/** Sin `maxAgeMs` la cookie es de sesión: el navegador la borra al cerrarse. */
export function setSessionCookie(
  res: Response,
  client: WebClient,
  token: string,
  secure: boolean,
  maxAgeMs?: number,
): void {
  res.cookie(COOKIE_NAMES[client], token, {
    ...baseOptions(secure),
    ...(maxAgeMs === undefined ? {} : { maxAge: maxAgeMs }),
  });
}

export function clearSessionCookie(
  res: Response,
  client: WebClient,
  secure: boolean,
): void {
  res.clearCookie(COOKIE_NAMES[client], baseOptions(secure));
}
