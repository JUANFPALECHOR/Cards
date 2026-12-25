/** Monstruos del duelo: uno por checkpoint; al terminar la lista vuelven, con más vida. */
export interface Monster {
  readonly name: string;
  readonly color: string;
  readonly dark: string;
  readonly body: string;
  /** Cuernos, orejas, antenas o tentáculos, detrás del cuerpo. */
  readonly limbs: string;
  readonly eyes: readonly { readonly x: number; readonly y: number; readonly r: number }[];
  readonly mouth: { readonly y: number; readonly width: number };
}

export const MONSTERS: readonly Monster[] = [
  {
    name: 'Don Olvido',
    color: '#7ae582',
    dark: '#2f9e5b',
    body: 'M100 30C165 30 180 90 178 140C177 190 160 200 100 200C40 200 23 190 22 140C20 90 35 30 100 30Z',
    limbs:
      'M52 60C30 40 32 14 44 4C48 26 62 36 78 40ZM148 60C170 40 168 14 156 4C152 26 138 36 122 40Z',
    eyes: [{ x: 100, y: 88, r: 32 }],
    mouth: { y: 145, width: 74 },
  },
  {
    name: 'Lapsus',
    color: '#8fd3ff',
    dark: '#3a7bd5',
    body: 'M100 20C155 20 172 64 172 110V200L148 180L124 200L100 180L76 200L52 180L28 200V110C28 64 45 20 100 20Z',
    limbs:
      'M30 120C6 112 2 140 10 152C20 146 28 150 34 158ZM170 120C194 112 198 140 190 152C180 146 172 150 166 158Z',
    eyes: [
      { x: 72, y: 84, r: 20 },
      { x: 128, y: 84, r: 20 },
    ],
    mouth: { y: 132, width: 44 },
  },
  {
    name: 'Falso Amigo',
    color: '#ff6b6b',
    dark: '#b3123a',
    body: 'M100 34L132 22L146 52L180 62L170 96L190 126L164 146L160 200H40L36 146L10 126L30 96L20 62L54 52L68 22Z',
    limbs:
      'M46 54C20 44 8 20 14 0C32 14 52 18 66 34ZM154 54C180 44 192 20 186 0C168 14 148 18 134 34Z',
    eyes: [
      { x: 70, y: 92, r: 17 },
      { x: 130, y: 92, r: 24 },
    ],
    mouth: { y: 146, width: 88 },
  },
  {
    name: 'Phrasalón',
    color: '#c58bff',
    dark: '#6b2fb3',
    body: 'M100 26C150 26 186 66 186 116C186 160 170 200 100 200C30 200 14 160 14 116C14 66 50 26 100 26Z',
    limbs:
      'M20 200C-10 190 -8 150 10 140C8 168 30 170 44 186ZM180 200C210 190 208 150 190 140C192 168 170 170 156 186ZM92 34L100 -4L108 34Z',
    eyes: [
      { x: 56, y: 94, r: 17 },
      { x: 100, y: 74, r: 22 },
      { x: 144, y: 94, r: 17 },
    ],
    mouth: { y: 140, width: 96 },
  },
  {
    name: 'Gramatrón',
    color: '#ffc94d',
    dark: '#a3620b',
    body: 'M44 36H156Q178 36 178 58V200H22V58Q22 36 44 36Z',
    limbs: 'M60 40L50 6H62L72 40ZM140 40L150 6H138L128 40ZM22 90H2V140H22ZM178 90H198V140H178Z',
    eyes: [
      { x: 68, y: 88, r: 22 },
      { x: 132, y: 88, r: 22 },
    ],
    mouth: { y: 146, width: 82 },
  },
];

export function monsterFor(level: number): Monster {
  return MONSTERS[(level - 1) % MONSTERS.length];
}
