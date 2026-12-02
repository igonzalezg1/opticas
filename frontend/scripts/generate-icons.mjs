// Genera src/app/shared/components/icon/icons.data.ts a partir de los SVG oficiales de Heroicons.
// Para agregar un ícono: añádelo a la lista y corre `npm run icons`.
import { readFileSync, writeFileSync } from 'node:fs';

const OUTLINE = [
  'adjustments-horizontal',
  'archive-box',
  'archive-box-arrow-down',
  'arrow-down-tray',
  'arrow-left',
  'arrow-path',
  'arrow-path-rounded-square',
  'arrow-right',
  'arrow-right-start-on-rectangle',
  'arrow-trending-up',
  'arrow-up-tray',
  'arrow-uturn-left',
  'arrow-uturn-right',
  'arrows-pointing-out',
  'arrows-right-left',
  'arrows-up-down',
  'backspace',
  'banknotes',
  'bars-3',
  'bars-3-bottom-left',
  'beaker',
  'bell',
  'bolt',
  'bookmark',
  'building-office-2',
  'building-storefront',
  'cake',
  'calculator',
  'calendar',
  'calendar-date-range',
  'calendar-days',
  'camera',
  'chart-bar',
  'chart-pie',
  'chat-bubble-left-right',
  'chat-bubble-oval-left',
  'check',
  'check-badge',
  'check-circle',
  'chevron-double-right',
  'chevron-down',
  'chevron-left',
  'chevron-right',
  'chevron-up',
  'clipboard',
  'clipboard-document',
  'clipboard-document-check',
  'clipboard-document-list',
  'clock',
  'cog-6-tooth',
  'cog-8-tooth',
  'credit-card',
  'cube',
  'currency-dollar',
  'device-phone-mobile',
  'document-check',
  'document-duplicate',
  'document-plus',
  'document-text',
  'ellipsis-horizontal',
  'ellipsis-vertical',
  'envelope',
  'exclamation-circle',
  'exclamation-triangle',
  'eye',
  'eye-slash',
  'face-smile',
  'folder-open',
  'funnel',
  'gift',
  'globe-alt',
  'hand-raised',
  'heart',
  'home',
  'identification',
  'inbox',
  'inbox-arrow-down',
  'information-circle',
  'link',
  'list-bullet',
  'lock-closed',
  'magnifying-glass',
  'magnifying-glass-circle',
  'magnifying-glass-minus',
  'magnifying-glass-plus',
  'map-pin',
  'microphone',
  'minus',
  'minus-circle',
  'moon',
  'no-symbol',
  'paper-airplane',
  'paper-clip',
  'pencil',
  'pencil-square',
  'phone',
  'phone-arrow-up-right',
  'photo',
  'play',
  'plus',
  'plus-circle',
  'presentation-chart-line',
  'printer',
  'qr-code',
  'question-mark-circle',
  'receipt-percent',
  'rectangle-stack',
  'scissors',
  'share',
  'shield-check',
  'shopping-bag',
  'shopping-cart',
  'signal',
  'sparkles',
  'squares-2x2',
  'star',
  'sun',
  'swatch',
  'table-cells',
  'tag',
  'ticket',
  'trash',
  'truck',
  'user',
  'user-circle',
  'user-group',
  'user-plus',
  'users',
  'view-columns',
  'viewfinder-circle',
  'wrench-screwdriver',
  'x-circle',
  'x-mark',
];
const SOLID = ['check-circle'];

const root = new URL('../node_modules/heroicons/24/', import.meta.url);

function read(variant, name) {
  const svg = readFileSync(new URL(`${variant}/${name}.svg`, root), 'utf8');
  return [...svg.matchAll(/<path\b[^>]*>/g)].map(([tag]) => {
    const d = /\sd="([^"]+)"/.exec(tag)[1];
    return tag.includes('fill-rule="evenodd"') ? { d, evenodd: true } : { d };
  });
}

const icons = {};
for (const name of OUTLINE) icons[name] = { solid: false, paths: read('outline', name) };
for (const name of SOLID) icons[`${name}-solid`] = { solid: true, paths: read('solid', name) };

const body = Object.entries(icons)
  .map(([name, icon]) => `  '${name}': ${JSON.stringify(icon)},`)
  .join('\n');

writeFileSync(
  new URL('../src/app/shared/components/icon/icons.data.ts', import.meta.url),
  `// Archivo generado por scripts/generate-icons.mjs. No editar a mano.
export interface IconPath {
  d: string;
  evenodd?: boolean;
}

export interface IconDefinition {
  solid: boolean;
  paths: IconPath[];
}

export const ICONS = {
${body}
} satisfies Record<string, IconDefinition>;

export type IconName = keyof typeof ICONS;
`,
);
console.log(`${Object.keys(icons).length} íconos generados`);
