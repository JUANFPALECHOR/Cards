// Las letras de estas pruebas son inventadas.
import { describe, expect, it } from 'vitest';
import { PlaybackClock } from './playback-clock';
import { formatDuration, formatOffset, parseYoutubeId, sourceLabel } from './song';
import {
  buildTimeline,
  currentLineIndex,
  estimateWords,
  nextSungLine,
  splitWords,
  syllables,
  wordProgress,
} from './timeline';

describe('syllables', () => {
  it('cuenta grupos de vocales con la e muda final', () => {
    expect(syllables('paper')).toBe(2);
    expect(syllables('boats')).toBe(1);
    expect(syllables('time')).toBe(1);
    expect(syllables('little')).toBe(2);
    expect(syllables('tonight,')).toBe(2);
    expect(syllables('canción')).toBe(2);
    expect(syllables('2024')).toBe(4);
    expect(syllables('...')).toBe(0);
  });
});

describe('estimateWords', () => {
  it('reparte la línea según las sílabas y conserva los espacios', () => {
    const words = estimateWords('Paper boats tonight', 1000, 3000);
    expect(words.map((w) => w.text)).toEqual(['Paper ', 'boats ', 'tonight']);
    expect(words[0].start).toBe(1000);
    // «Paper» (2 sílabas) dura más que «boats» (1).
    expect(words[0].end - words[0].start).toBeGreaterThan(words[1].end - words[1].start);
    words.slice(1).forEach((word, i) => expect(word.start).toBe(words[i].end));
  });

  it('no estira una línea corta durante un solo instrumental largo', () => {
    const words = estimateWords('Rain again', 0, 20_000);
    expect(words.at(-1)!.end).toBeLessThan(3000);
  });

  it('línea vacía: sin palabras', () => {
    expect(estimateWords('   ', 0, 1000)).toEqual([]);
    expect(splitWords('')).toEqual([]);
  });
});

describe('buildTimeline', () => {
  it('usa las palabras reales cuando existen', () => {
    const timeline = buildTimeline(
      [
        {
          start: 1000,
          end: 2000,
          text: 'Paper boats',
          words: [
            { start: 1000, end: 1400, text: 'Paper ' },
            { start: 1400, end: 2000, text: 'boats' },
          ],
        },
      ],
      'word',
    );
    expect(timeline[0].estimated).toBe(false);
    expect(timeline[0].words).toHaveLength(2);
  });

  it('estima palabras en líneas sin ellas y marca las pausas', () => {
    const timeline = buildTimeline(
      [
        { start: 1000, end: null, text: 'Paper boats tonight', words: null },
        { start: 4000, end: null, text: '', words: null },
        { start: 9000, end: null, text: 'Rain again', words: null },
        { start: null, end: null, text: 'sin tiempo', words: null },
      ],
      'line',
    );
    expect(timeline).toHaveLength(3);
    expect(timeline[0]).toMatchObject({ estimated: true, gap: false, end: 4000 });
    expect(timeline[0].words.at(-1)!.end).toBeLessThanOrEqual(4000);
    expect(timeline[1]).toMatchObject({ gap: true, estimated: false });
    expect(timeline[1].words).toEqual([]);
    // La última línea sin final conocido dura unos segundos.
    expect(timeline[2].end).toBe(13_000);
  });

  it('sin sincronización no hay línea de tiempo', () => {
    expect(buildTimeline([{ start: null, end: null, text: 'x', words: null }], 'none')).toEqual([]);
  });
});

describe('currentLineIndex y wordProgress', () => {
  const timeline = buildTimeline(
    [
      { start: 1000, end: 2000, text: 'one', words: null },
      { start: 5000, end: 6000, text: 'two', words: null },
      { start: 9000, end: 9500, text: 'three', words: null },
    ],
    'line',
  );

  it('devuelve la última línea que ya empezó', () => {
    expect(currentLineIndex(timeline, 0)).toBe(-1);
    expect(currentLineIndex(timeline, 1000)).toBe(0);
    expect(currentLineIndex(timeline, 3000)).toBe(0);
    expect(currentLineIndex(timeline, 5000)).toBe(1);
    expect(currentLineIndex(timeline, 99_000)).toBe(2);
    expect(currentLineIndex([], 1000)).toBe(-1);
  });

  it('calcula el avance de una palabra', () => {
    const word = { start: 1000, end: 2000, text: 'x' };
    expect(wordProgress(word, 500)).toBe(0);
    expect(wordProgress(word, 1500)).toBe(0.5);
    expect(wordProgress(word, 2500)).toBe(1);
  });

  it('encuentra la próxima línea cantada', () => {
    expect(nextSungLine(timeline, 1500)?.text).toBe('two');
    expect(nextSungLine(timeline, 9500)).toBeNull();
  });
});

describe('PlaybackClock', () => {
  it('extrapola entre informes mientras reproduce', () => {
    const clock = new PlaybackClock();
    clock.update(10_000, 0, true);
    expect(clock.time(100)).toBe(10_100);
    // Mismo informe repetido: no re-ancla.
    clock.update(10_000, 150, true);
    expect(clock.time(200)).toBe(10_200);
  });

  it('no retrocede por un informe un poco atrasado', () => {
    const clock = new PlaybackClock();
    clock.update(10_000, 0, true);
    clock.update(10_150, 250, true); // lo extrapolado era 10 250
    expect(clock.time(250)).toBe(10_250);
  });

  it('aplica al instante un salto grande y respeta la pausa', () => {
    const clock = new PlaybackClock();
    clock.update(10_000, 0, true);
    clock.update(60_000, 100, true);
    expect(clock.time(100)).toBe(60_000);
    clock.update(60_500, 600, false);
    expect(clock.time(5000)).toBe(60_500);
  });

  it('tiene en cuenta la velocidad', () => {
    const clock = new PlaybackClock();
    clock.update(0, 0, true, 0.5);
    expect(clock.time(1000)).toBe(500);
  });

  it('jump fija la posición sin esperar al reproductor', () => {
    const clock = new PlaybackClock();
    clock.update(0, 0, true);
    clock.jump(30_000, 10);
    expect(clock.time(110)).toBe(30_100);
  });
});

describe('utilidades', () => {
  it('lee enlaces de YouTube', () => {
    expect(parseYoutubeId('https://www.youtube.com/watch?v=abcdefghijk&t=10')).toBe('abcdefghijk');
    expect(parseYoutubeId('youtu.be/abcdefghijk')).toBe('abcdefghijk');
    expect(parseYoutubeId('https://music.youtube.com/watch?v=abcdefghijk')).toBe('abcdefghijk');
    expect(parseYoutubeId('https://youtube.com/shorts/abcdefghijk')).toBe('abcdefghijk');
    expect(parseYoutubeId('abcdefghijk')).toBe('abcdefghijk');
    expect(parseYoutubeId('https://example.com/watch?v=abcdefghijk')).toBeNull();
    expect(parseYoutubeId('hola')).toBeNull();
  });

  it('formatea duraciones, desfases y fuentes', () => {
    expect(formatDuration(187_000)).toBe('3:07');
    expect(formatDuration(null)).toBe('');
    expect(formatOffset(0)).toBe('0 s');
    expect(formatOffset(1250)).toBe('+1,25 s');
    expect(formatOffset(-500)).toBe('−0,5 s');
    expect(sourceLabel('lrclib')).toBe('LRCLIB');
    expect(sourceLabel('lrcmux:deezer')).toBe('Deezer vía LRCMux');
  });
});
