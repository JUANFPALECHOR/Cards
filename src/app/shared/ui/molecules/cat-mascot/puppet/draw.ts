import { Pose } from './pose';

/**
 * Ventana del lienzo sobre el dibujo (1254 de ancho): deja aire arriba y a los lados para los brazos
 * y los saltos. El lienzo sobresale de su caja en la misma proporción (ver cat-mascot.scss).
 */
const VIEW = { x: -200, y: -400, size: 1654 };

const INK = '#060504';
const EYE_WHITE = '#f4eee6';

/**
 * Piezas de `public/animations/gato.webp`: recorte en la imagen (x, y, ancho, alto) y lugar que
 * ocupa en el dibujo (x, y, ancho, alto).
 */
const PIECES = {
  jacket: [0, 0, 710, 401, 60, 612, 1136, 642],
  head: [525, 405, 511, 347, 208, 116, 818, 556],
  earL: [0, 763, 212, 321, 212, -110, 340, 514],
  earR: [1234, 405, 213, 337, 720, -110, 342, 540],
  mask: [533, 763, 398, 302, 308, 162, 638, 484],
  neck: [778, 1088, 251, 182, 440, 560, 402, 292],
  collar: [0, 1381, 375, 170, 322, 612, 600, 272],
  torso: [216, 763, 313, 307, 285.2, 581.2, 707.4, 693.8],
  sleeveL: [242, 1088, 170, 259, 14, 601.5, 384.2, 585.3],
  sleeveR: [416, 1088, 184, 255, 870.5, 610.6, 415.8, 576.3],
  fistL: [379, 1381, 104, 124, -44.8, 423, 235, 280.2],
  fistR: [487, 1381, 105, 123, 1107.8, 443.3, 237.3, 278],
  bodyBent: [714, 0, 497, 363, 207.2, 689.6, 802.3, 585.3],
  forearm: [1040, 405, 190, 345, 768.8, 653.5, 306.2, 557.1],
  palm: [604, 1088, 170, 244, 690.8, 352.9, 273.5, 393.2],
  thumb: [1245, 763, 153, 292, 716.3, 314.1, 246, 470.4],
  trophy: [0, 1088, 238, 289, 659.5, 325, 384.5, 465.5],
  bodyChin: [0, 405, 521, 354, 163.8, 683.7, 840.1, 571],
  armChin: [935, 763, 306, 295, 148.6, 764.4, 493.7, 475],
  pawChin: [1033, 1088, 162, 181, 496.1, 590.1, 262.1, 292.5],
} as const;

type Piece = keyof typeof PIECES;
type Point = readonly [number, number];
type Cubic = readonly [Point, Point, Point, Point];

const HANDS: readonly Piece[] = ['palm', 'thumb', 'trophy'];

// ---------- Curvas ----------
const mix = (a: number, b: number, t: number) => a + (b - a) * t;
const mixPoint = (a: Point, b: Point, t: number): Point => [mix(a[0], b[0], t), mix(a[1], b[1], t)];

function onCubic([a, b, c, d]: Cubic, t: number): Point {
  const s = 1 - t;
  const at = (i: 0 | 1) =>
    s * s * s * a[i] + 3 * s * s * t * b[i] + 3 * s * t * t * c[i] + t * t * t * d[i];
  return [at(0), at(1)];
}

const STEPS = 22;
const alongs = Array.from({ length: STEPS + 1 }, (_, i) => i / STEPS);

// ---------- Ojos, medidos sobre el dibujo ----------
interface EyeShape {
  /** Extremos del párpado de arriba, de izquierda a derecha. */
  readonly lid: readonly [Point, Point];
  readonly bottom: readonly [Cubic, Cubic];
  /** Puntas de las pestañas, que sobresalen del ojo. */
  readonly lashes: readonly [Point, Point];
  readonly iris: Point;
  /** Arco del ojo sonriente. */
  readonly arch: Cubic;
  /** Dónde queda la nariz: a la derecha del ojo izquierdo y al revés. */
  readonly inner: 'left' | 'right';
}

const EYE_L: EyeShape = {
  lid: [
    [360, 367],
    [549, 399],
  ],
  bottom: [
    [
      [360, 367],
      [360, 415],
      [406, 451],
      [459, 451],
    ],
    [
      [459, 451],
      [512, 451],
      [549, 428],
      [549, 399],
    ],
  ],
  lashes: [
    [348, 361],
    [563, 399],
  ],
  iris: [481.5, 385],
  arch: [
    [358, 432],
    [395, 352],
    [505, 348],
    [556, 434],
  ],
  inner: 'right',
};

const EYE_R: EyeShape = {
  lid: [
    [714, 418],
    [901, 409],
  ],
  bottom: [
    [
      [714, 418],
      [716, 455],
      [755, 487],
      [806, 487],
    ],
    [
      [806, 487],
      [860, 487],
      [901, 455],
      [901, 409],
    ],
  ],
  lashes: [
    [701, 411],
    [915, 407],
  ],
  iris: [762, 413],
  arch: [
    [706, 462],
    [755, 376],
    [868, 376],
    [908, 456],
  ],
  inner: 'left',
};

// ---------- Boca ----------
/** Línea de los labios: 4 curvas seguidas (13 puntos). */
const LIPS_REST: readonly Point[] = [
  [520, 517],
  [527, 534],
  [548, 541],
  [571, 541],
  [593, 541],
  [602, 530],
  [622, 530],
  [645, 531],
  [655, 557],
  [685, 557],
  [700, 557],
  [711, 551],
  [717, 544],
];
const LIPS_SMILE: readonly Point[] = [
  [505, 494],
  [514, 525],
  [540, 548],
  [570, 547],
  [596, 546],
  [606, 533],
  [622, 532],
  [642, 533],
  [656, 560],
  [688, 558],
  [716, 555],
  [734, 536],
  [740, 512],
];
const LIPS_SAD: readonly Point[] = [
  [534, 572],
  [540, 556],
  [554, 546],
  [574, 542],
  [592, 538],
  [606, 535],
  [622, 535],
  [640, 535],
  [654, 539],
  [672, 544],
  [690, 549],
  [702, 560],
  [707, 576],
];

/** Boca abierta: arriba → comisura derecha → abajo → comisura izquierda → arriba (13 puntos). */
const MOUTH_OPEN: readonly Point[] = [
  [622, 530],
  [645, 533],
  [658, 552],
  [690, 556],
  [682, 595],
  [656, 640],
  [620, 640],
  [584, 640],
  [562, 593],
  [556, 541],
  [585, 541],
  [600, 532],
  [622, 530],
];
const MOUTH_ROUND: readonly Point[] = [
  [622, 532],
  [648, 532],
  [668, 560],
  [668, 579],
  [668, 607],
  [648, 628],
  [622, 628],
  [596, 628],
  [576, 607],
  [576, 579],
  [576, 560],
  [596, 532],
  [622, 532],
];
const MOUTH_SHOUT: readonly Point[] = [
  [622, 540],
  [662, 536],
  [684, 552],
  [716, 626],
  [722, 642],
  [668, 617],
  [622, 617],
  [576, 617],
  [522, 642],
  [530, 625],
  [560, 552],
  [584, 536],
  [622, 540],
];

const WHISKERS_L: readonly Cubic[] = [
  [
    [61, 476],
    [150, 452],
    [270, 452],
    [370, 478],
  ],
  [
    [77, 562],
    [165, 508],
    [275, 497],
    [368, 502],
  ],
  [
    [147, 641],
    [215, 575],
    [300, 536],
    [375, 527],
  ],
];
const WHISKERS_R: readonly Cubic[] = [
  [
    [1165, 545],
    [1060, 508],
    [960, 505],
    [871, 516],
  ],
  [
    [1140, 642],
    [1070, 575],
    [970, 544],
    [880, 541],
  ],
  [
    [1047, 692],
    [1010, 635],
    [950, 588],
    [875, 564],
  ],
];

/** Dibuja al gato en una postura. `size` es el lado del lienzo en píxeles reales. */
export type CatPainter = (pose: Pose, size: number) => void;

/** `framed`: recorta la base en círculo, para ponerlo sobre un fondo redondo. */
export function createPainter(
  ctx: CanvasRenderingContext2D,
  sheet: CanvasImageSource,
  framed = false,
): CatPainter {
  const paths = {
    browL: new Path2D(
      'M428 283C455 285 480 294 506 304C532 314 556 327 573 342L579 338C577 343 573 347 569 348C564 350 559 349 555 347C530 329 480 302 428 283Z',
    ),
    creaseL: new Path2D('M600 318C600 334 594 347 583 354C592 344 597 333 600 318Z'),
    browR: new Path2D(
      'M868 328C832 330 800 339 768 348C746 355 726 361 707 363C711 369 716 373 722 373C740 371 762 364 784 357C812 347 838 335 868 328Z',
    ),
    creaseR: new Path2D('M693 357C695 366 700 371 708 376C699 373 694 367 693 357Z'),
    nose: new Path2D(
      'M591 463C591 457 604 456 628 456C652 456 672 464 671 472C670 480 642 493 629 502L621 502C609 491 591 474 591 463Z',
    ),
    tongue: new Path2D('M-26 0L26 0C29 26 26 58 0 58C-26 58 -29 26 -26 0Z'),
    zed: new Path2D('M-30 -34L30 -34L-30 34L30 34'),
    heart: new Path2D(
      'M0 34C-46 4 -44 -34 -18 -34C-6 -34 0 -24 0 -18C0 -24 6 -34 18 -34C44 -34 46 4 0 34Z',
    ),
    drop: new Path2D(
      'M0 -44C16 -14 26 2 26 18C26 34 14 44 0 44C-14 44 -26 34 -26 18C-26 2 -16 -14 0 -44Z',
    ),
    spark: new Path2D(
      'M0 -44C5 -12 12 -5 40 0C12 5 5 12 0 44C-5 12 -12 5 -40 0C-12 -5 -5 -12 0 -44Z',
    ),
    vein: new Path2D(
      'M-14 -52C-14 -26 -26 -14 -52 -14M14 -52C14 -26 26 -14 52 -14M-14 52C-14 26 -26 14 -52 14M14 52C14 26 26 14 52 14',
    ),
    bulb: new Path2D('M-16 26C-16 12 -36 2 -36 -22A36 36 0 0 1 36 -22C36 2 16 12 16 26Z'),
    note: new Path2D('M0 0A16 12 -20 1 1 -1 -4L-1 -62L34 -72L34 -48L5 -40Z'),
  };

  // ---------- Herramientas ----------
  /** Dibuja con las piezas giradas y escaladas alrededor de un punto del dibujo. */
  const around = (
    [px, py]: Point,
    move: { x?: number; y?: number; r?: number; sx?: number; sy?: number },
    draw: () => void,
  ) => {
    ctx.save();
    ctx.translate(px + (move.x ?? 0), py + (move.y ?? 0));
    if (move.r) ctx.rotate(move.r);
    ctx.scale(move.sx ?? 1, move.sy ?? 1);
    ctx.translate(-px, -py);
    draw();
    ctx.restore();
  };

  /** Dibuja un símbolo centrado en el origen. */
  const place = (
    x: number,
    y: number,
    r: number,
    scale: number,
    alpha: number,
    draw: () => void,
  ) => {
    if (alpha <= 0 || scale <= 0) return;
    ctx.save();
    ctx.globalAlpha = Math.min(1, alpha);
    ctx.translate(x, y);
    ctx.rotate(r);
    ctx.scale(scale, scale);
    draw();
    ctx.restore();
  };

  const piece = (name: Piece) => {
    const [sx, sy, sw, sh, x, y, w, h] = PIECES[name];
    ctx.drawImage(sheet, sx, sy, sw, sh, x, y, w, h);
  };

  const fill = (color: string, path: Path2D) => {
    ctx.fillStyle = color;
    ctx.fill(path);
  };

  const stroke = (width: number, color: string, path: Path2D) => {
    ctx.lineWidth = width;
    ctx.strokeStyle = color;
    ctx.stroke(path);
  };

  /** Silueta rellena con contorno, para los efectos. */
  const sticker = (path: Path2D, color: string, outline = 14) => {
    stroke(outline, INK, path);
    fill(color, path);
  };

  const trace = (points: readonly Point[], path = new Path2D()) => {
    points.forEach(([x, y], i) => (i === 0 ? path.moveTo(x, y) : path.lineTo(x, y)));
    return path;
  };

  /** Recorre curvas encadenadas que comparten extremos (1 + 3n puntos). */
  const chain = (points: readonly Point[]) => {
    const path = new Path2D();
    path.moveTo(...points[0]);
    for (let i = 1; i + 2 < points.length; i += 3) {
      path.bezierCurveTo(...points[i], ...points[i + 1], ...points[i + 2]);
    }
    return path;
  };

  /** Línea de tinta de grosor variable. `side`: 0 centrada, -1 crece hacia arriba, 1 hacia abajo. */
  const ink = (points: readonly Point[], width: (along: number) => number, side = 0) => {
    const upper: Point[] = [];
    const lower: Point[] = [];
    points.forEach(([x, y], i) => {
      const before = points[Math.max(0, i - 1)];
      const after = points[Math.min(points.length - 1, i + 1)];
      const dx = after[0] - before[0];
      const dy = after[1] - before[1];
      const length = Math.hypot(dx, dy) || 1;
      const w = width(i / (points.length - 1));
      const up = (w * (1 - side)) / 2;
      const down = (w * (1 + side)) / 2;
      upper.push([x + (dy / length) * up, y - (dx / length) * up]);
      lower.push([x - (dy / length) * down, y + (dx / length) * down]);
    });
    fill(INK, trace([...upper, ...lower.reverse()]));
  };

  // ---------- Partes ----------
  const eye = (shape: EyeShape, p: Pose, open: number, smile: number) => {
    const inner = (u: number) => (shape.inner === 'right' ? u : 1 - u);
    const bulge = (u: number) => 4 * u * (1 - u);
    const shut = Math.max(0, 1 - open);
    const lift = Math.max(0, open - 1);

    const top: Point[] = [];
    const bottom: Point[] = [];
    for (const u of alongs) {
      const floor = u < 0.5 ? onCubic(shape.bottom[0], u * 2) : onCubic(shape.bottom[1], u * 2 - 1);
      const line = mixPoint(shape.lid[0], shape.lid[1], u);
      // La línea del ojo cerrado queda un poco más arriba que el fondo del ojo abierto.
      const closed: Point = [floor[0], line[1] + (floor[1] - line[1]) * 0.78];
      const raised = line[1] - lift * (16 + 50 * bulge(u) ** 0.8) + p['eyes.slant'] * inner(u);
      const lidY = mix(raised, closed[1], shut);
      const floorY = mix(floor[1] - p['eyes.squint'] * bulge(u), closed[1], shut);
      const x = mix(line[0], floor[0], Math.max(shut, 0.35 * lift));
      const arch = onCubic(shape.arch, u);
      bottom.push(mixPoint([floor[0], floorY], arch, smile));
      top.push(mixPoint([x, Math.min(lidY, floorY)], arch, smile));
    }

    const thin = Math.max(shut, smile);
    if (thin < 0.97) {
      const white = trace([...top, ...[...bottom].reverse()]);
      ctx.save();
      ctx.clip(white);
      fill(EYE_WHITE, white);
      const [ix, iy] = shape.iris;
      const x = ix + p['gaze.x'];
      const y = iy + p['gaze.y'] - lift * 4;
      const s = p['pupils.s'];
      const iris = new Path2D();
      iris.ellipse(x, y, 38 * mix(1, s, 0.4), 50 * mix(1, s, 0.4), 0, 0, Math.PI * 2);
      const shade = trace([
        ...top.map(([a, b]): Point => [a, b - 30]),
        ...[...top].reverse().map(([a, b]): Point => [a, b + 12]),
      ]);
      fill('rgb(40 28 20 / 0.2)', shade);
      fill('#3d516c', iris);
      ctx.save();
      ctx.clip(iris);
      fill('rgb(6 8 12 / 0.6)', shade);
      ctx.restore();
      const pupil = new Path2D();
      pupil.ellipse(x, y, 28 * s, 41 * s, 0, 0, Math.PI * 2);
      fill('#050505', pupil);
      if (p['eyes.shine'] > 0) {
        ctx.globalAlpha = p['eyes.shine'];
        const shine = new Path2D();
        shine.ellipse(x - 11, y + 2, 9, 11, 0, 0, Math.PI * 2);
        shine.moveTo(x + 18, y + 22);
        shine.ellipse(x + 13, y + 22, 5, 6, 0, 0, Math.PI * 2);
        fill('#fff', shine);
        ctx.globalAlpha = 1;
      }
      ctx.restore();
      ink(bottom, (u) => (2.5 + 4.5 * bulge(u)) * (1 - thin), 1);
    }

    // Pestañas: gruesas en el centro y en punta a los lados, como en el dibujo.
    const reach = 1 - thin;
    const lash = [
      mixPoint(
        top[0],
        [shape.lashes[0][0], shape.lashes[0][1] + top[0][1] - shape.lid[0][1]],
        reach,
      ),
      ...top,
      mixPoint(
        top[STEPS],
        [shape.lashes[1][0], shape.lashes[1][1] + top[STEPS][1] - shape.lid[1][1]],
        reach,
      ),
    ];
    const heavy = mix(12.5, 15, smile);
    ink(lash, (u) => 1 + heavy * Math.min(1, bulge(u) * 1.9) ** 0.8, mix(-0.85, 0, thin));
  };

  const mouth = (p: Pose) => {
    const curve = p['mouth.curve'];
    const round = p['mouth.round'];
    const shout = p['mouth.shout'];
    const wide = p['mouth.wide'];
    const open = p['mouth.open'];
    const shift = p['mouth.x'];
    const lips = LIPS_REST.map((point, i) => {
      const [x, y] = mixPoint(
        point,
        (curve > 0 ? LIPS_SMILE : LIPS_SAD)[i],
        Math.min(1.2, Math.abs(curve)),
      );
      return [622 + (x - 622) * mix(1, 0.5, round) * mix(1, 0.72, shout) + shift, y] as const;
    });

    if (open > 0.02) {
      const hole = chain(
        MOUTH_OPEN.map((point, i) => {
          const [x, y] = mixPoint(mixPoint(point, MOUTH_ROUND[i], round), MOUTH_SHOUT[i], shout);
          const pinned = (1 - round) * (1 - shout);
          // Las comisuras siguen a los labios; lo demás se abre hacia abajo.
          const top = mix(532, i === 3 ? 556 : i === 9 ? 541 : y < 560 ? y : 532, pinned);
          return [622 + (x - 622) * wide + shift, top + (y - top) * open] as const;
        }),
      );
      ctx.save();
      ctx.clip(hole);
      fill('#4f1512', hole);
      const floor = 532 + (mix(mix(640, 628, round), 617, shout) - 532) * open;
      const tongue = new Path2D();
      tongue.ellipse(622 + shift, floor + 6, 52 * wide, 54 * Math.min(1, open), 0, 0, Math.PI * 2);
      fill('#df6a60', tongue);
      if (shout > 0.3) {
        const fangs = new Path2D(
          'M570 540L583 578L602 536ZM642 536L661 578L674 540ZM552 650L570 608L590 640ZM654 640L674 608L692 650Z',
        );
        fill('#f8f2ea', fangs);
      }
      ctx.restore();
      stroke(8, INK, hole);
    }
    if (p.tongue > 0.02) {
      ctx.save();
      ctx.translate(652 + shift, 548 + curve * 4);
      ctx.scale(1, p.tongue);
      fill('#df6a60', paths.tongue);
      stroke(7, INK, paths.tongue);
      ctx.restore();
    }
    const lipAlpha = 1 - Math.max(round, shout);
    if (lipAlpha > 0.02 || open <= 0.02) {
      ctx.globalAlpha = open <= 0.02 ? 1 : lipAlpha;
      stroke(7.5, INK, chain(lips));
      ctx.globalAlpha = 1;
    }
    stroke(
      7.5,
      INK,
      trace([
        [625, 498],
        [622 + shift * 0.5, 531],
      ]),
    );
    fill(INK, paths.nose);
  };

  const face = (p: Pose) => {
    if (p['fx.blush'] > 0) {
      ctx.globalAlpha = 0.55 * p['fx.blush'];
      const cheeks = new Path2D();
      cheeks.ellipse(418, 498, 48, 22, 0.1, 0, Math.PI * 2);
      cheeks.moveTo(900, 522);
      cheeks.ellipse(852, 522, 48, 22, -0.1, 0, Math.PI * 2);
      fill('#d9665a', cheeks);
      ctx.globalAlpha = 1;
    }
    eye(EYE_L, p, p['eyeL.open'], p['eyeL.smile']);
    eye(EYE_R, p, p['eyeR.open'], p['eyeR.smile']);
    around([505, 318], { y: p['browL.y'], r: p['browL.r'] }, () => {
      fill(INK, paths.browL);
      // La arruga del ceño se borra al levantar la ceja.
      ctx.globalAlpha = Math.max(0, Math.min(1, 1 + p['browL.y'] / 14));
      fill(INK, paths.creaseL);
      ctx.globalAlpha = 1;
    });
    around([787, 350], { y: p['browR.y'], r: p['browR.r'] }, () => {
      fill(INK, paths.browR);
      ctx.globalAlpha = Math.max(0, Math.min(1, 1 + p['browR.y'] / 14));
      fill(INK, paths.creaseR);
      ctx.globalAlpha = 1;
    });
    mouth(p);
  };

  const whiskers = (hairs: readonly Cubic[], pivot: Point, r: number) =>
    around(pivot, { r }, () => {
      for (const hair of hairs) {
        ink(
          alongs.map((u) => onCubic(hair, u)),
          (u) => 0.8 + 5 * Math.sin(Math.PI * u ** 0.7),
        );
      }
    });

  const head = (p: Pose) =>
    around(
      [640, 690],
      { x: p['head.x'], y: p['head.y'], r: p['head.r'], sx: p['head.sx'], sy: p['head.sy'] },
      () => {
        around([775, 150], { r: p['earR.r'], x: p['face.x'] * -0.25 }, () => piece('earR'));
        around([500, 150], { r: p['earL.r'], x: p['face.x'] * -0.25 }, () => piece('earL'));
        piece('head');
        around([0, 0], { x: p['face.x'] * 0.4, y: p['face.y'] * 0.4 }, () => piece('mask'));
        whiskers(WHISKERS_L, [250, 480], p['whiskersL.r']);
        whiskers(WHISKERS_R, [1000, 530], p['whiskersR.r']);
        around([0, 0], { x: p['face.x'], y: p['face.y'] }, () => face(p));
        veil(p);
      },
    );

  /** Lo que va pegado a la cabeza: vena de rabia y gota de sudor. */
  const veil = (p: Pose) => {
    const pulse = 1 + 0.12 * Math.sin(p['fx.t'] * Math.PI * 8);
    place(355, 235, -0.15, p['fx.vein'] * 0.95 * pulse, p['fx.vein'], () => {
      stroke(30, INK, paths.vein);
      stroke(17, '#dc2323', paths.vein);
    });
    place(990, 250 + 90 * p['fx.t'], 0.15, 0.95, p['fx.sweat'], () =>
      sticker(paths.drop, '#7cc4f2', 12),
    );
  };

  const effects = (p: Pose) => {
    const t = p['fx.t'];
    if (p['fx.sparks'] > 0) {
      const spots = [
        [120, 170, 1, 0],
        [1150, 90, 1.25, 0.3],
        [1190, 420, 0.8, 0.55],
        [60, 470, 0.75, 0.75],
        [640, -190, 0.9, 0.45],
      ] as const;
      for (const [x, y, s, offset] of spots) {
        const twinkle = 0.55 + 0.45 * Math.sin((t * 3 + offset) * Math.PI * 2);
        place(x, y, t * 0.5, s * twinkle * p['fx.sparks'], p['fx.sparks'], () =>
          sticker(paths.spark, '#ffc83d', 13),
        );
      }
    }
    if (p['fx.notes'] > 0) {
      for (const [x, offset, s] of [
        [1080, 0, 1],
        [1180, 0.45, 0.8],
        [90, 0.7, 0.85],
      ] as const) {
        const rise = (t * 2 + offset) % 1;
        const alpha = Math.min(1, rise * 5, (1 - rise) * 3) * p['fx.notes'];
        place(
          x + 26 * Math.sin(rise * 9),
          330 - 380 * rise,
          0.2 * Math.sin(rise * 8),
          s * 1.15,
          alpha,
          () => sticker(paths.note, '#ffc83d', 15),
        );
      }
    }
    place(1130, -30, 0.14, p['fx.idea'] * 1.35, p['fx.idea'], () => {
      sticker(paths.bulb, '#ffd84f', 14);
      ctx.fillStyle = INK;
      ctx.fillRect(-17, 28, 34, 8);
      ctx.fillRect(-13, 40, 26, 8);
      ctx.lineWidth = 9;
      ctx.strokeStyle = '#ffb000';
      const rays = new Path2D(
        'M-70 -30L-54 -28M70 -30L54 -28M-50 -76L-38 -64M50 -76L38 -64M0 -92L0 -76',
      );
      ctx.stroke(rays);
    });
    if (p['fx.heart'] > 0) {
      const drift = (offset: number) => Math.max(0, Math.min(1, t * 1.25 - offset));
      for (const [offset, s] of [
        [0, 1.5],
        [0.16, 1],
        [0.3, 0.75],
      ] as const) {
        const d = drift(offset);
        const alpha = Math.min(1, d * 8, (1 - d) * 4) * p['fx.heart'];
        place(
          700 + 460 * d,
          560 - 640 * d + 40 * Math.sin(d * 9 + offset * 9),
          0.25 * Math.sin(d * 7),
          s * (0.5 + 0.7 * d),
          alpha,
          () => sticker(paths.heart, '#f2647b', 13),
        );
      }
    }
    for (const [x, y, s, key] of [
      [1090, 160, 0.85, 'zed1'],
      [1170, 20, 1.15, 'zed2'],
      [1260, -140, 1.45, 'zed3'],
    ] as const) {
      const z = p[`${key}.t`];
      place(
        x + 14 * Math.sin(z * 6),
        y + 40 - 90 * z,
        -0.12 + 0.2 * Math.sin(z * 5),
        s,
        p[`${key}.o`],
        () => {
          stroke(38, INK, paths.zed);
          stroke(18, '#ffc83d', paths.zed);
        },
      );
    }
  };

  /** Cuello, cabeza y solapas: van por delante del cuerpo y por detrás del brazo que gesticula. */
  const bust = (p: Pose) => {
    piece('neck');
    head(p);
    piece('collar');
  };

  const figure = (p: Pose) => {
    switch (Math.round(p.arms)) {
      case 1: {
        const raised = () => {
          around([947, 1000], { r: p['armR.r'], sx: p['armR.s'], sy: p['armR.s'] }, () => {
            around([1196, 734], { r: p['fistR.r'] }, () => piece('fistR'));
            piece('sleeveR');
          });
          around([337, 1000], { r: p['armL.r'], sx: p['armL.s'], sy: p['armL.s'] }, () => {
            around([111, 723], { r: p['fistL.r'] }, () => piece('fistL'));
            piece('sleeveL');
          });
        };
        const beside = p['armL.r'] > 0.12;
        ctx.save();
        if (beside) {
          // Con los brazos hacia adentro, la costura del hombro asomaría por debajo del torso.
          const upper = new Path2D();
          upper.rect(VIEW.x, VIEW.y, VIEW.size, 1110 - VIEW.y);
          ctx.clip(upper);
        }
        raised();
        ctx.restore();
        piece('torso');
        bust(p);
        // Con los puños junto a la cara, tapan la cabeza; los hombros siguen detrás del torso.
        if (beside) {
          ctx.save();
          const above = new Path2D();
          above.rect(VIEW.x, VIEW.y, VIEW.size, 770 - VIEW.y);
          ctx.clip(above);
          raised();
          ctx.restore();
        }
        break;
      }
      case 2:
        piece('bodyBent');
        bust(p);
        around([945, 1165], { r: p['arm.r'], y: p['arm.y'] }, () => {
          around([868, 712], { r: p['hand.r'] }, () => piece(HANDS[Math.round(p.hand)]));
          piece('forearm');
        });
        break;
      case 3:
        piece('bodyChin');
        bust(p);
        around([330, 1190], { r: p['arm.r'], y: p['arm.y'] }, () => {
          around([560, 805], { r: p['hand.r'] }, () => piece('pawChin'));
          piece('armChin');
        });
        break;
      default:
        piece('neck');
        head(p);
        piece('jacket');
    }
  };

  return (p, size) => {
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, size, size);
    ctx.scale(size / VIEW.size, size / VIEW.size);
    ctx.translate(-VIEW.x, -VIEW.y);
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';

    ctx.save();
    if (framed) {
      // Los brazos en alto sí pueden salirse del círculo; el cuerpo, no.
      const free = Math.round(p.arms) === 1 ? 1000 : 664;
      const circle = new Path2D();
      circle.rect(VIEW.x, VIEW.y, VIEW.size, free - VIEW.y);
      circle.arc(627, 664, 590, 0, Math.PI);
      ctx.clip(circle);
    }
    // Todo se estira desde la base, que es lo que tapa la tarjeta o el círculo.
    around(
      [627, 1254],
      { x: p['body.x'], y: p['body.y'], r: p['body.r'], sx: p['body.sx'], sy: p['body.sy'] },
      () => figure(p),
    );
    ctx.restore();
    effects(p);
  };
}
