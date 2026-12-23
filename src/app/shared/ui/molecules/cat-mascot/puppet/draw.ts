import { Pose } from './pose';

/** Lado del escenario en píxeles del dibujo: deja aire arriba y a los lados para los brazos. */
const STAGE = 1440;
const INK = '#0b0706';
const FUR = '#5a3025';

/** Recortes de `public/animations/gato.webp`: x, y, ancho y alto (a la mitad del tamaño original). */
const PIECES = {
  torso: [0, 0, 313, 307],
  crossed: [317, 0, 364, 297],
  head: [685, 0, 364, 274],
  sleeveL: [0, 311, 170, 259],
  sleeveR: [174, 311, 184, 255],
  earR: [362, 311, 161, 244],
  mask: [527, 311, 282, 237],
  earL: [813, 311, 160, 234],
  handL: [977, 311, 104, 124],
  handR: [0, 574, 105, 123],
} as const;

const EYE = { rx: 89, ry: 58 };

/** Dibuja al gato en una postura. `size` es el lado del lienzo en píxeles reales. */
export type CatPainter = (pose: Pose, size: number) => void;

export function createPainter(ctx: CanvasRenderingContext2D, sheet: CanvasImageSource): CatPainter {
  const paths = {
    browL: new Path2D(
      'M-84 -24C-84 -24 -35.7 -29.7 -2 -17C31.7 -4.3 80 24 80 24L72 37C72 37 25 9.9 -6 -4C-37 -17.9 -84 -24 -84 -24Z',
    ),
    browR: new Path2D(
      'M84 -24C84 -24 35.7 -29.7 2 -17C-31.7 -4.3 -80 24 -80 24L-72 37C-72 37 -25 9.9 6 -4C37 -17.9 84 -24 84 -24Z',
    ),
    smileL: new Path2D(
      'M-93 24C-93 24 -50 -40 0 -40C50 -40 93 30 93 30C93 30 46 -17 0 -17C-46 -17 -93 24 -93 24Z',
    ),
    smileR: new Path2D(
      'M-93 30C-93 30 -50 -40 0 -40C50 -40 93 24 93 24C93 24 46 -17 0 -17C-46 -17 -93 30 -93 30Z',
    ),
    nose: new Path2D('M598 480L658 480L628 511Z'),
    mouth: new Path2D(
      'M0 -4C0 -4 40.3 3.9 66 8C55.7 65.1 34 152 0 152C-34 152 -55.6 65.1 -66 8C-40.3 3.9 0 -4 0 -4Z',
    ),
    whiskersL: new Path2D(
      'M165 463C165 463 236 463.3 295 474C354 484.7 418 512 418 512C418 512 353 492.6 294 482C235 471.4 165 463 165 463Z M192 555C192 555 248 530.6 302 529C356 527.4 424 539 424 539C424 539 356 535.3 302 537C248 538.7 192 555 192 555Z M240 625C240 625 284.9 586.2 328 570C371.1 553.8 430 559 430 559C430 559 374 561.7 331 578C288 594.3 240 625 240 625Z',
    ),
    whiskersR: new Path2D(
      'M1058 515C1058 515 995.8 504.4 940 509C884.2 513.6 812 543 812 543C812 543 885.2 521.5 941 517C996.8 512.5 1058 515 1058 515Z M1042 603C1042 603 981.3 574.4 930 566C878.7 557.6 812 567 812 567C812 567 877.7 565.7 929 574C980.3 582.3 1042 603 1042 603Z M991 685C991 685 951.9 641.9 912 619C872.1 596.1 805 588 805 588C805 588 868.1 603.1 908 626C947.9 648.9 991 685 991 685Z',
    ),
    zed: new Path2D('M-30 -34L30 -34L-30 34L30 34'),
  };

  /** Dibuja dentro de un grupo desplazado, girado y escalado. */
  const group = (x: number, y: number, r: number, sx: number, sy: number, draw: () => void) => {
    ctx.save();
    ctx.translate(x, y);
    if (r) ctx.rotate(r);
    if (sx !== 1 || sy !== 1) ctx.scale(sx, sy);
    draw();
    ctx.restore();
  };

  const piece = (name: keyof typeof PIECES, centerX: number, centerY: number) => {
    const [x, y, width, height] = PIECES[name];
    ctx.drawImage(
      sheet,
      x,
      y,
      width,
      height,
      centerX - width,
      centerY - height,
      width * 2,
      height * 2,
    );
  };

  const fill = (path: Path2D, color: string) => {
    ctx.fillStyle = color;
    ctx.fill(path);
  };

  const stroke = (width: number, color: string, path?: Path2D) => {
    ctx.lineWidth = width;
    ctx.strokeStyle = color;
    if (path) ctx.stroke(path);
    else ctx.stroke();
  };

  const ellipse = (x: number, y: number, rx: number, ry: number) => {
    ctx.beginPath();
    ctx.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2);
  };

  const fillEllipse = (x: number, y: number, rx: number, ry: number, color: string) => {
    ellipse(x, y, rx, ry);
    ctx.fillStyle = color;
    ctx.fill();
  };

  const eye = (
    x: number,
    y: number,
    pupilX: number,
    pupilY: number,
    lidY: number,
    lidR: number,
    curve: number,
  ) =>
    group(x, y, 0, 1, 1, () => {
      ctx.save();
      ellipse(0, 0, EYE.rx, EYE.ry);
      ctx.clip();
      ctx.fillStyle = '#faf6f5';
      ctx.fillRect(-EYE.rx, -EYE.ry, EYE.rx * 2, EYE.ry * 2);
      fillEllipse(pupilX, pupilY, 37, 43, '#3a5f85');
      fillEllipse(pupilX + 3, pupilY, 26, 33, '#0a0d14');
      fillEllipse(pupilX + 13, pupilY + 4, 6.5, 8, '#fff');
      // Sombra que el párpado proyecta sobre el ojo.
      group(0, lidY, lidR, 1, 1, () => {
        ctx.fillStyle = 'rgb(53 26 51 / 0.22)';
        ctx.fillRect(-110, -8, 220, 30);
      });
      ctx.restore();
      ellipse(0, 0, EYE.rx, EYE.ry);
      stroke(10, INK);

      // Al cerrarse, la línea de pestañas se acorta con el ojo: si no, llegaría hasta la boca.
      const half = 95 - Math.max(0, lidY - 5) * 0.55;
      const lash = () => {
        ctx.moveTo(-half, 0);
        ctx.bezierCurveTo(-half, 0, -half / 2, curve, 0, curve);
        ctx.bezierCurveTo(half / 2, curve, half, 0, half, 0);
      };
      ctx.save();
      ellipse(0, 0, 103, 71);
      ctx.clip();
      group(0, lidY, lidR, 1, 1, () => {
        ctx.beginPath();
        lash();
        ctx.lineTo(112, 0);
        ctx.lineTo(112, -130);
        ctx.lineTo(-112, -130);
        ctx.lineTo(-112, 0);
        ctx.closePath();
        ctx.fillStyle = FUR;
        ctx.fill();
      });
      ctx.restore();
      group(0, lidY, lidR, 1, 1, () => {
        ctx.beginPath();
        lash();
        stroke(13, INK);
      });
    });

  const arms = (p: Pose) => {
    group(890, 940, p['armR.r'], p['armR.sx'], p['armR.sy'], () => {
      group(220, -235, p['handR.r'], 1, 1, () => piece('handR', 24, -61));
      piece('sleeveR', 116, -19);
    });
    group(350, 940, p['armL.r'], p['armL.sx'], p['armL.sy'], () => {
      group(-200, -245, p['handL.r'], 1, 1, () => piece('handL', -30, -68));
      piece('sleeveL', -116, -23);
    });
    piece('torso', 622, 947);
  };

  const face = (p: Pose) => {
    if (p['mouth.sy'] > 0.01) {
      group(626, 540, 0, p['mouth.sx'], p['mouth.sy'], () => {
        ctx.save();
        ctx.clip(paths.mouth);
        fill(paths.mouth, '#5c1712');
        fillEllipse(0, 118, 59, 65, '#ee7166');
        ctx.restore();
        stroke(11, INK, paths.mouth);
      });
    }

    ctx.beginPath();
    ctx.moveTo(546, p['lip0.y']);
    ctx.bezierCurveTo(546, p['lip0.y'], 563, p['lip1.y'] - 1.1, 582, p['lip1.y']);
    ctx.bezierCurveTo(601, p['lip1.y'] + 1.1, 627, p['lip2.y'], 627, p['lip2.y']);
    ctx.bezierCurveTo(627, p['lip2.y'], 655, p['lip3.y'] + 1.3, 676, p['lip3.y']);
    ctx.bezierCurveTo(697, p['lip3.y'] - 1.3, 716, p['lip4.y'], 716, p['lip4.y']);
    ctx.moveTo(627, 512);
    ctx.lineTo(627, p['lip2.y']);
    stroke(9, INK);
    fill(paths.nose, INK);
    stroke(15, INK, paths.nose);

    if (p['eyeL.o'] > 0.5) {
      eye(472, 456, p['pupilL.x'], p['pupilL.y'], p['lidL.y'], p['lidL.r'], p['lidL.c']);
    }
    if (p['eyeR.o'] > 0.5) {
      eye(784, 466, p['pupilR.x'], p['pupilR.y'], p['lidR.y'], p['lidR.r'], p['lidR.c']);
    }
    for (const [path, x, y, sy, opacity] of [
      [paths.smileL, 472, 450, p['smileL.sy'], p['smileL.o']],
      [paths.smileR, 784, 460, p['smileR.sy'], p['smileR.o']],
    ] as const) {
      if (opacity <= 0.5) continue;
      group(x, y, 0, 1, sy, () => {
        fill(path, INK);
        stroke(4, INK, path);
      });
    }
    for (const [path, x, y, r] of [
      [paths.browL, 500, p['browL.y'], p['browL.r']],
      [paths.browR, 757, p['browR.y'], p['browR.r']],
    ] as const) {
      group(x, y, r, 1, 1, () => {
        fill(path, INK);
        stroke(4, INK, path);
      });
    }
  };

  const head = (p: Pose) => {
    group(752, 245, p['earR.r'], 1, 1, () => piece('earR', 108, 21));
    group(490, 245, p['earL.r'], 1, 1, () => piece('earL', -106, 9));
    piece('head', 618, 478);
    group(p['mask.x'], p['mask.y'], 0, 1, 1, () => piece('mask', 620, 485));
    for (const [path, x, y, r] of [
      [paths.whiskersR, 965, 560, p['whiskersR.r']],
      [paths.whiskersL, 275, 545, p['whiskersL.r']],
    ] as const) {
      group(x, y, r, 1, 1, () => {
        ctx.translate(-x, -y);
        fill(path, INK);
      });
    }
    group(p['face.x'], p['face.y'], 0, 1, 1, () => face(p));
  };

  return (p, size) => {
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, size, size);
    ctx.scale(size / STAGE, size / STAGE);
    ctx.translate(93, 186);
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';

    // Todo se estira desde la base, que es lo que tapa la tarjeta o el círculo.
    group(622, 1254, p['body.r'], p['body.sx'], p['body.sy'], () => {
      ctx.translate(-622, -1254);
      if (p['armsUp.o'] > 0.5) arms(p);
      if (p['armsCrossed.o'] > 0.5) piece('crossed', 604, 968);
      group(622 + p['head.x'], 1254 + p['head.y'], p['head.r'], p['head.sx'], p['head.sy'], () => {
        ctx.translate(-622, -760);
        head(p);
      });
    });

    for (const [x, y, r, scale, opacity] of [
      [1150, p['zed1.y'], p['zed1.r'], 0.7, p['zed1.o']],
      [1210, p['zed2.y'], p['zed2.r'], 0.95, p['zed2.o']],
      [1275, p['zed3.y'], p['zed3.r'], 1.2, p['zed3.o']],
    ]) {
      if (opacity <= 0) continue;
      ctx.globalAlpha = opacity;
      group(x, y, r, scale, scale, () => {
        stroke(38, INK, paths.zed);
        stroke(18, '#ffc83d', paths.zed);
      });
      ctx.globalAlpha = 1;
    }
  };
}
