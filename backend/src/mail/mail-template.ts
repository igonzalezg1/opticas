export interface MailBrand {
  appName: string;
  /** Dirección pública de la web; vacía = el correo no lleva enlace. */
  appUrl: string;
}

const SIGN_OFF = 'Atentamente,';
const AUTOMATED =
  'Este es un mensaje automático; por favor no responda a este correo.';

const escapeHtml = (value: string) =>
  value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');

/** "Estimado(a) Ana Rivera:", el saludo de todos los correos. */
export const mailGreeting = (name: string) => `Estimado(a) ${name.trim()}:`;

/** El cuerpo que redacta cada servicio, con la firma y el aviso de la plataforma. */
export function mailText(body: string, brand: MailBrand): string {
  return [
    body.trimEnd(),
    '',
    SIGN_OFF,
    `Equipo de ${brand.appName}`,
    '',
    '—',
    AUTOMATED,
    ...(brand.appUrl ? [brand.appUrl] : []),
  ].join('\n');
}

const FONT = `font-family:-apple-system,'Segoe UI',Helvetica,Arial,sans-serif`;

/**
 * Versión HTML del mismo cuerpo. Cada bloque separado por una línea en blanco es un párrafo; un
 * bloque con sangría de cuatro espacios (los códigos de acceso) se pinta como dato destacado.
 * Solo tablas y estilos en línea, y sin imágenes: así se ve igual en Gmail, Outlook y Apple Mail.
 */
export function mailHtml(
  subject: string,
  body: string,
  brand: MailBrand,
): string {
  const blocks = body
    .trimEnd()
    .split(/\n{2,}/)
    .map((block) =>
      block.startsWith('    ')
        ? `<p style="margin:0 0 20px;padding:18px 12px;background:#e8f4fe;border:1px solid #cfe6fb;border-radius:12px;text-align:center;font-family:'SF Mono',Menlo,Consolas,monospace;font-size:30px;line-height:36px;font-weight:700;letter-spacing:8px;color:#06214a;">${escapeHtml(block.trim())}</p>`
        : `<p style="margin:0 0 16px;">${escapeHtml(block).replace(/\n/g, '<br>')}</p>`,
    )
    .join('\n');
  const name = escapeHtml(brand.appName);
  const link = brand.appUrl
    ? `<br><a href="${escapeHtml(brand.appUrl)}" style="color:#0b66b8;text-decoration:none;">${escapeHtml(brand.appUrl.replace(/^https?:\/\//, ''))}</a>`
    : '';
  return `<!doctype html>
<html lang="es-MX">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="color-scheme" content="light">
<title>${escapeHtml(subject)}</title>
</head>
<body style="margin:0;padding:0;background:#f4f8fc;">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#f4f8fc;">
<tr><td align="center" style="padding:32px 16px;">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:560px;">
<tr><td style="background:#06214a;border-radius:16px 16px 0 0;padding:22px 32px;${FONT};font-size:22px;line-height:28px;font-weight:800;letter-spacing:-0.3px;color:#ffffff;">${name}</td></tr>
<tr><td style="background:#ffffff;border:1px solid #e1e8f1;border-top:0;padding:32px 32px 24px;${FONT};font-size:16px;line-height:26px;color:#0b1a2e;">
${blocks}
<p style="margin:28px 0 0;">${SIGN_OFF}<br><strong>Equipo de ${name}</strong></p>
</td></tr>
<tr><td style="background:#ffffff;border:1px solid #e1e8f1;border-top:0;border-radius:0 0 16px 16px;padding:18px 32px;${FONT};font-size:12px;line-height:18px;color:#536479;">
${AUTOMATED}${link}
</td></tr>
<tr><td align="center" style="padding:18px 16px 0;${FONT};font-size:12px;line-height:18px;color:#8796ab;">${name} · Un producto de Zelunko</td></tr>
</table>
</td></tr>
</table>
</body>
</html>`;
}
