import { Injectable, InjectionToken, inject } from '@angular/core';
import { RandomSource } from '../../../utils/random';

/**
 * Lo que dice el gato. Al fallar se enoja con la palabra, nunca con quien respondió.
 * `{palabra}` se reemplaza por la palabra en inglés y `{n}` por la racha; las frases que los usan
 * solo salen cuando se conocen.
 */
export const CAT_LINES = {
  first: [
    'Listo, arranquemos.',
    '¿Con ganas? Yo tampoco, pero dale.',
    'Primera del día. Sin miedo.',
    'Calentemos motores.',
    'Me puse la chaqueta para esto. No me falles.',
    'A lo que vinimos.',
    'Hoy te veo cara de políglota.',
    'Vamos suave y sin tocar el diccionario.',
  ],
  question: [
    '¿Te acuerdas de esta?',
    'Esta te la sabes… creo.',
    'Piénsala bien.',
    'A ver, sorpréndeme.',
    'Sin afán, yo espero.',
    'No mires para los lados. Te estoy viendo.',
    'Esta ya la vimos, ¿no?',
    'Confía en tu primera corazonada.',
    'Dila en voz alta, que no muerdo.',
    '¿Qué dice ahí?',
    'Respira y suéltala.',
    'Yo la sé, pero no te voy a decir.',
    'Cierra los ojos y recuérdala.',
    'Imagínate usándola en una frase.',
    'Esta sale en todas las series.',
    'Te doy tres segundos. Mentira, los que quieras.',
    'Si la sabes, te respeto.',
    'Ojo con esta, que es mañosa.',
    'Uy, me gusta esta.',
    'Siguiente víctima.',
    'Una más y nos vamos por un tinto.',
    'Mi abuela felina se la sabe.',
    'Concéntrate: modo ninja.',
    '¿Fácil o te la explico con plastilina?',
  ],
  retry: [
    'Mira quién volvió…',
    'Esta nos debe una.',
    'Revancha. Ahora sí.',
    'Te dije que volvería.',
    'Segunda vuelta: esta vez cae.',
    'A esta le tengo rabia. Acábala.',
    'No te dejes de esta otra vez.',
  ],
  last: [
    'La última. Con elegancia.',
    'Una más y quedas libre.',
    'Cierra con broche de oro.',
    'Ya casi. No aflojes ahora.',
    'Última y me quito la chaqueta.',
    'El final siempre lo ganan los tercos.',
  ],
  revealed: [
    '¿Cómo te fue?',
    'Sé honesto, no le cuento a nadie.',
    '¿La tenías?',
    '¿Era esa o te hiciste el loco?',
    'La verdad ante todo.',
    '¿Sí o sí?',
    'Mírame a los ojos. ¿La sabías?',
    'Sin trampa, que aquí nadie te juzga. Bueno, yo un poquito.',
    '¿Pensaste eso mismo?',
    'Confiesa.',
  ],
  good: [
    '¡Esa ya es tuya!',
    '¡Eso es!',
    '¡Qué nivel!',
    '¡De una!',
    'Fácil, ¿no?',
    '¡Brutal!',
    'Ni la pensaste.',
    'Así, sin despeinarte.',
    'Me quito el bigote. Digo, el sombrero.',
    '¡Uy, quieto!',
    'Te estás luciendo.',
    'Shakespeare está nervioso.',
    'Con esa pides café en Londres.',
    'Tremendo. Lo admito.',
    'Una menos.',
    'Eso fue miau-ravilloso. Perdón.',
    '¡Sigue así!',
    'Impecable.',
    'Ya casi sueñas en inglés.',
    'Hasta yo me sorprendí.',
    '«{palabra}» ya no te asusta.',
    '«{palabra}», dominada.',
    'Le ganaste a «{palabra}».',
    '«{palabra}» firmó su rendición.',
  ],
  streak: [
    '¡{n} seguidas! Alguien pare a esta bestia.',
    'Van {n} al hilo. Me estás asustando.',
    '{n} en línea. Esto ya es arte.',
    '¡Racha de {n}! Me paro y aplaudo.',
    '{n} sin fallar. ¿Seguro que no eres de Texas?',
    'Con {n} seguidas ya puedes presumir.',
    '¡{n}! Esto amerita trofeo.',
    'Estás en llamas: {n} seguidas.',
  ],
  hard: [
    '¡Bien! Cada vez cuesta menos.',
    'Costó, pero salió.',
    '¡Ahí vas!',
    'Raspando, pero pasó.',
    'Uf, sudé yo por ti.',
    'Eso cuenta. Claro que cuenta.',
    'La próxima sale sola.',
    'Sufrido, pero tuyo.',
    'Ya casi se te pega.',
    'Por un bigote, pero la tenías.',
    'Ganar feo también es ganar.',
    '«{palabra}» dio pelea.',
    'A «{palabra}» le falta poquito.',
  ],
  again: [
    'Palabra terca. Ya le daremos otra vuelta.',
    'Esa palabra me cae mal.',
    '¿Quién inventó esa palabra?',
    'La próxima no se nos escapa.',
    'No eres tú, es ella.',
    'Anotada en mi lista negra.',
    'Con esa he visto caer a muchos.',
    'Así se aprende: a los golpes.',
    'Tranquilo, vuelve en un ratico.',
    'Esa se esconde. Ya la atraparemos.',
    'Equivocarse es parte del plan.',
    'Yo tampoco la sabía. No le digas a nadie.',
    'La voy a mirar feo hasta que la aprendas.',
    'El inglés es así de raro.',
    '«{palabra}»… nos volveremos a ver.',
    '¿«{palabra}»? Ni que fuera tan importante.',
    'Tú y yo contra «{palabra}».',
    '«{palabra}» ganó hoy. Solo hoy.',
  ],
  slump: [
    'Racha rara. Respira y seguimos.',
    'Van varias difíciles juntas. Es normal.',
    'Tómate un agüita. Yo cuido las tarjetas.',
    'Estas son las que más enseñan.',
    'Si fuera fácil, no tendría chaqueta.',
    'Despacio. Mejor pocas y bien.',
    'Todos los cracks tuvieron un día así.',
    'No te frustres, que las repetimos.',
  ],
  hint: [
    'Te soplo, pero no le digas a nadie.',
    'Una ayudita entre amigos.',
    'Pss… mira esto.',
    'Se me prendió el bombillo.',
    'Pista gratis. La próxima te cuesta atún.',
    'Bueno, pero solo un pedacito.',
    'Ahí te va una luz.',
    'Eso no es trampa, es estrategia.',
  ],
  waiting: [
    '¿Sigues ahí?',
    'Me estoy haciendo viejo…',
    'Ya me dio sueño.',
    'Sin presión. Bueno, un poquito.',
    '¿Pido una pista por ti?',
    'Parpadea si necesitas ayuda.',
    'Se me durmió la pata.',
    'Yo aquí, contando mis bigotes.',
    '¿Fuiste por café? Tráeme uno.',
    'Si no la sabes, no pasa nada.',
    'El silencio también es una respuesta.',
  ],
  gameReady: [
    'Calienta esos dedos.',
    'Hoy vamos por el récord.',
    'Si ganamos, el atún lo pago yo.',
    'Nací listo.',
    '¿Lista la mente? Porque yo sí.',
    'Que tiemblen.',
  ],
  gameHit: [
    '¡Toma!',
    '¡Pum!',
    'Una menos.',
    '¡Así se hace!',
    '¡Otra!',
    '¡Eso, eso!',
    'Qué puntería.',
    '¡Directo!',
    'Ni la vio venir.',
    '¡Fulminada!',
  ],
  gameCombo: [
    '¡{n} seguidas!',
    '¡Combo de {n}! No pares.',
    '{n} al hilo. ¡Estás en llamas!',
    '¡{n}! ¿Eres humano?',
    'Van {n}… y no te cansas.',
    '¡{n}! Me puse la capa.',
  ],
  gameMiss: [
    '¡Ay!',
    '¡Cuidado!',
    'Esa dolió.',
    'Concéntrate, que me pegan a mí.',
    '¡Oye!',
    'Sacúdete y seguimos.',
    'Mi chaqueta, no…',
    'Eso no estaba en el plan.',
  ],
  gameHurry: [
    '¡Rápido, rápido!',
    '¡Se acaba el tiempo!',
    '¡Dale, dale, dale!',
    '¡Últimos segundos!',
    '¡Con toda!',
  ],
  gameLevel: [
    'Esto se pone bueno.',
    'Apenas estoy calentando.',
    'Vienen más. Respira.',
    'Subió la dificultad. Yo también.',
    '¿Eso es todo lo que tienen?',
  ],
  gameOver: [
    'La revancha será terrible.',
    'Casi, casi. ¿Otra?',
    'Eso fue el calentamiento.',
    'Yo digo que hicieron trampa.',
    'Me quedé con ganas de más.',
    'Una más y nos vamos. Mentira.',
  ],
  gameRecord: [
    '¡Récord! Que lo enmarquen.',
    '¡Somos leyenda!',
    '¡Nadie nos para!',
    'Autógrafos al final, por favor.',
    '¡El mejor de la historia! Tú también.',
  ],
  rescueStart: [
    'Eh… ¿quién aprobó esta idea?',
    'Está altísimo. ¡Adivina ya!',
    'No mires abajo. No mires abajo.',
    'Confío en ti. Más o menos.',
    'Yo no sé nadar, te aviso.',
    '¿Por qué hay un tiburón ahí?',
  ],
  rescueHit: [
    '¡Esa sí va!',
    '¡Bien! Sigue así.',
    'Mis bigotes te lo agradecen.',
    'Uf, un respiro.',
    '¡Vamos subiendo! Bueno, no, pero casi.',
    'Buena letra.',
  ],
  rescuePop: [
    '¡Mi globo!',
    '¡Ese era mi favorito!',
    '¡Me voy a mojar!',
    'El tiburón me guiñó un ojo.',
    '¡Piensa, piensa, piensa!',
    'Estoy bajando… no me gusta.',
    '¡Oye, con cuidado!',
  ],
  rescueLast: [
    '¡Queda UN globo!',
    'Dile a mi mamá que la quiero.',
    '¡Este es el último, no falles!',
    'Ya siento el agua…',
  ],
  rescueSaved: [
    '¡Me salvaste!',
    '¡Eres mi héroe!',
    '¡Adiós, tiburón!',
    'Sabía que podías. Mentira, dudé.',
    '¡Sequito y con estilo!',
    'Te debo la vida. Y un atún.',
  ],
  rescueFell: [
    'Estoy empapado. Gracias.',
    'La chaqueta es solo lavado en seco…',
    'Me mordió la cola.',
    'No quiero hablar de esto.',
    'El agua está fría, por si te interesa.',
    'Me las vas a pagar.',
  ],
  bossDown: [
    '¡A dormir, feo!',
    '¿Quién sigue?',
    '¡Cayó!',
    'Le faltó vocabulario.',
    'Uno menos. Traigan al otro.',
  ],
  poke: [
    '¡Ey! ¿Qué te pasa?',
    'La chaqueta es de tela fina, no toques.',
    'Jajaja, ¡para!',
    '¿Se te perdió algo?',
    'Una caricia más y cobro.',
    'Estoy trabajando.',
    'Las respuestas están en la tarjeta, no en mi panza.',
    '¡Casi me matas del susto!',
    'Eso cuesta un atún.',
    '¿Te parezco un botón?',
    'Bueno, pero solo porque me caes bien.',
    'Procrastinar se escribe con P de «pilas».',
    'Miau. ¿Contento?',
  ],
} as const satisfies Record<string, readonly string[]>;

export type CatLine = keyof typeof CAT_LINES;

export interface CatLineDetails {
  readonly word?: string;
  readonly count?: number;
}

export const CAT_RANDOM = new InjectionToken<RandomSource>('CAT_RANDOM', {
  providedIn: 'root',
  factory: () => Math.random,
});

/** Una palabra muy larga no cabe bien dentro de una frase. */
const MAX_WORD = 24;

/** Elige frases al azar, en toda la app, sin repetir las que dijo hace poco. */
@Injectable({ providedIn: 'root' })
export class CatLines {
  private readonly random = inject(CAT_RANDOM);
  private readonly recent = new Map<CatLine, readonly string[]>();

  pick(kind: CatLine, { word, count }: CatLineDetails = {}): string {
    const usable = CAT_LINES[kind].filter(
      (line: string) =>
        (!line.includes('{palabra}') || (!!word && word.length <= MAX_WORD)) &&
        (!line.includes('{n}') || count !== undefined),
    );
    const recent = this.recent.get(kind) ?? [];
    const pool = usable.filter((line) => !recent.includes(line));
    const line = pool[Math.floor(this.random() * pool.length)];
    // Recuerda la mitad de las frases: así no vuelven hasta que hayan pasado varias.
    this.recent.set(kind, [line, ...recent].slice(0, Math.floor(usable.length / 2)));
    return line.replace('{palabra}', word ?? '').replace('{n}', String(count ?? ''));
  }
}
