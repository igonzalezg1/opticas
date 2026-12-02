import { mailGreeting, mailHtml, mailText } from './mail-template';

const brand = { appName: 'Nítido', appUrl: 'https://nitido.zelunko.com' };
const body = [
  mailGreeting(' Ana Rivera '),
  '',
  'Su código es:',
  '',
  '    123456',
  '',
  'Vence en 15 minutos.\nSi no lo solicitó, ignore este mensaje.',
].join('\n');

describe('plantilla de correo', () => {
  it('firma el texto plano y conserva el código', () => {
    const text = mailText(body, brand);
    expect(text.startsWith('Estimado(a) Ana Rivera:')).toBe(true);
    expect(text).toContain('Atentamente,\nEquipo de Nítido');
    expect(text).toContain('https://nitido.zelunko.com');
    expect(text.match(/\b(\d{6})\b/)?.[1]).toBe('123456');
  });

  it('pinta el código como dato destacado y los párrafos con sus saltos', () => {
    const html = mailHtml('Código de acceso', body, brand);
    expect(html).toMatch(/letter-spacing:8px[^>]*>123456<\/p>/);
    expect(html).toContain('Vence en 15 minutos.<br>Si no lo solicitó');
    expect(html).toContain('<strong>Equipo de Nítido</strong>');
    expect(html).toContain('href="https://nitido.zelunko.com"');
  });

  it('escapa lo que escribe la gente y omite el enlace si no hay dirección', () => {
    const html = mailHtml('Aviso', 'La óptica <b>A&B</b> lo aprobó.', {
      appName: 'Nítido',
      appUrl: '',
    });
    expect(html).toContain('La óptica &lt;b&gt;A&amp;B&lt;/b&gt; lo aprobó.');
    expect(html).not.toContain('<a ');
    expect(mailText('Hola', { appName: 'Nítido', appUrl: '' })).not.toContain(
      'http',
    );
  });
});
