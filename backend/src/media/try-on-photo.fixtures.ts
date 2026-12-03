import sharp from 'sharp';

interface FrontOptions {
  width?: number;
  height?: number;
  background?: string;
  frame?: string;
  degrees?: number;
  scale?: number;
}

/** Armazones dibujados para las pruebas: un frente de pasta y un perfil con su varilla. */
export function frontPhoto(options: FrontOptions = {}): Promise<Buffer> {
  const width = options.width ?? 1600;
  const height = options.height ?? 1000;
  const frame = options.frame ?? '#1b1b1f';
  return render(`<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}">
    <rect width="100%" height="100%" fill="${options.background ?? '#ffffff'}"/>
    <g transform="translate(${width / 2} ${height / 2}) rotate(${options.degrees ?? 0}) scale(${options.scale ?? 1})">
      <rect x="-560" y="-150" width="480" height="300" rx="110" fill="none" stroke="${frame}" stroke-width="30"/>
      <rect x="80" y="-150" width="480" height="300" rx="110" fill="none" stroke="${frame}" stroke-width="30"/>
      <path d="M-80 -60 Q0 -110 80 -60" fill="none" stroke="${frame}" stroke-width="26"/>
      <rect x="-610" y="-120" width="60" height="40" fill="${frame}"/>
      <rect x="550" y="-120" width="60" height="40" fill="${frame}"/>
    </g>
  </svg>`);
}

export function sidePhoto(frontOnTheRight = false): Promise<Buffer> {
  return render(`<svg xmlns="http://www.w3.org/2000/svg" width="1600" height="900">
    <rect width="100%" height="100%" fill="#f4f4f2"/>
    <g transform="translate(800 450) scale(${frontOnTheRight ? -1 : 1} 1)">
      <rect x="-640" y="-160" width="50" height="320" rx="16" fill="#1b1b1f"/>
      <path d="M-600 -110 L420 -90 Q560 -80 640 110" fill="none" stroke="#1b1b1f" stroke-width="34" stroke-linecap="round"/>
    </g>
  </svg>`);
}

function render(svg: string): Promise<Buffer> {
  return sharp(Buffer.from(svg)).jpeg({ quality: 90 }).toBuffer();
}
