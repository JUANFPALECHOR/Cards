// Lógica pura de song-sync. Las letras de prueba son inventadas.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  candidatesFromDataApi,
  candidatesFromResultsPage,
  clockDurationMs,
  isArtistChannel,
  isoDurationMs,
  lyricsFromLrc,
  lyricsFromPlain,
  parseRequest,
  rankVideos,
  searchResults,
  wordLyricsFromLrcmux,
  wordLyricsFromLyricsfile,
} from './logic.ts';

test('parseRequest valida cada acción', () => {
  assert.deepEqual(parseRequest({ action: 'search', query: '  blue   river ' }), {
    action: 'search',
    query: 'blue river',
  });
  assert.equal(parseRequest({ action: 'search', query: '' }), 'invalid-request');
  assert.equal(parseRequest({ action: 'search', query: '!!!' }), 'invalid-request');
  assert.equal(parseRequest({ action: 'search', query: 'x'.repeat(121) }), 'invalid-request');
  assert.deepEqual(parseRequest({ action: 'load', lrclibId: 42 }), {
    action: 'load',
    lrclibId: 42,
  });
  assert.equal(parseRequest({ action: 'load', lrclibId: '42' }), 'invalid-request');
  assert.equal(parseRequest({ action: 'load', lrclibId: -1 }), 'invalid-request');
  assert.equal(
    parseRequest({ action: 'videos', songId: 'A0000000-0000-4000-8000-000000000000' }).toString(),
    '[object Object]',
  );
  assert.equal(parseRequest({ action: 'videos', songId: 'nope' }), 'invalid-request');
  assert.equal(parseRequest({ action: 'drop' }), 'invalid-request');
  assert.equal(parseRequest(null), 'invalid-request');
});

const LYRICSFILE = {
  metadata: { duration_ms: 180000, language: 'en' },
  lines: [
    {
      text: 'Paper boats tonight',
      start_ms: 1000,
      end_ms: 3000,
      words: [
        { text: 'Paper ', start_ms: 1000 },
        { text: 'boats ', start_ms: 1500 },
        { text: 'tonight', start_ms: 2100 },
      ],
    },
    {
      text: 'Sailing down the street',
      start_ms: 4000,
      words: [
        { text: 'Sailing ', start_ms: 4000, end_ms: 4500 },
        { text: 'down ', start_ms: 4500 },
        { text: 'the ', start_ms: 4800 },
        { text: 'street', start_ms: 5000 },
      ],
    },
  ],
};

test('lyricsfile: completa el fin de cada palabra y de cada línea', () => {
  const lyrics = wordLyricsFromLyricsfile(LYRICSFILE, 'lrclib');
  assert.ok(lyrics);
  assert.equal(lyrics.level, 'word');
  assert.equal(lyrics.durationMs, 180000);
  assert.equal(lyrics.language, 'en');
  const [first, second] = lyrics.lines;
  assert.deepEqual(
    first.words?.map((w) => [w.start, w.end]),
    [
      [1000, 1500],
      [1500, 2100],
      [2100, 3000],
    ],
  );
  assert.equal(first.words?.[0].text, 'Paper ');
  // La segunda línea no trae fin: termina con su última palabra.
  assert.equal(second.words?.at(-1)?.end, 5600);
  assert.equal(second.end, 5600);
});

test('lyricsfile sin tiempos por palabra no cuenta como sincronización por palabra', () => {
  const noWords = {
    lines: LYRICSFILE.lines.map(({ words: _words, ...line }) => line),
  };
  assert.equal(wordLyricsFromLyricsfile(noWords, 'lrclib'), null);
  assert.equal(wordLyricsFromLyricsfile('basura', 'lrclib'), null);
  assert.equal(wordLyricsFromLyricsfile({ lines: [] }, 'lrclib'), null);
});

test('LRCMux: convierte su JSON y conserva la portada https', () => {
  const lyrics = wordLyricsFromLrcmux({
    track: { duration: 181, cover: { medium: 'https://img.example/cover.jpg' } },
    meta: { level: 'word', source: { id: 'deezer' } },
    lines: [
      {
        text: 'Paper boats',
        start: 1000,
        end: 2000,
        words: [
          { text: 'Paper ', start: 1000, end: 1400 },
          { text: 'boats', start: 1400, end: 2000 },
        ],
      },
      { text: '', start: 2500, end: 3000, words: null },
    ],
  });
  assert.ok(lyrics);
  assert.equal(lyrics.source, 'lrcmux:deezer');
  assert.equal(lyrics.durationMs, 181000);
  assert.equal(lyrics.coverUrl, 'https://img.example/cover.jpg');
  assert.equal(lyrics.lines.length, 2);
  assert.equal(wordLyricsFromLrcmux({ meta: { level: 'line' }, lines: [], track: {} }), null);
});

test('LRC por línea: varias marcas, offset y pausas vacías', () => {
  const lyrics = lyricsFromLrc(
    [
      '[ar:Nobody]',
      '[offset:+500]',
      '[00:01.50]Paper boats tonight',
      '[00:04.00][00:20.00]Sailing down the street',
      '[00:08.2] ',
      '[00:10.123]Rain on the window',
    ].join('\n'),
    'lrclib',
  );
  assert.ok(lyrics);
  assert.equal(lyrics.level, 'line');
  // offset +500 adelanta la letra: cada línea aparece 500 ms antes.
  assert.deepEqual(
    lyrics.lines.map((line) => [line.start, line.text]),
    [
      [1000, 'Paper boats tonight'],
      [3500, 'Sailing down the street'],
      [7700, ''],
      [9623, 'Rain on the window'],
      [19500, 'Sailing down the street'],
    ],
  );
  // Sin fin explícito, cada línea termina donde empieza la siguiente.
  assert.equal(lyrics.lines[0].end, 3500);
  assert.ok(lyrics.lines.every((line) => line.words === null));
});

test('LRC mejorado: aprovecha las marcas por palabra', () => {
  const lyrics = lyricsFromLrc(
    '[00:01.00]<00:01.00>Paper <00:01.50>boats\n[00:03.00]<00:03.00>Rain <00:03.40>again',
    'lrclib',
  );
  assert.ok(lyrics);
  assert.equal(lyrics.level, 'word');
  assert.deepEqual(
    lyrics.lines[0].words?.map((w) => [w.start, w.end, w.text]),
    [
      [1000, 1500, 'Paper '],
      // Sin fin conocido, la última palabra dura 600 ms (no se estira hasta la línea siguiente).
      [1500, 2100, 'boats'],
    ],
  );
});

test('letra sin tiempos', () => {
  const lyrics = lyricsFromPlain('Line one\n\nLine two', 'lrclib');
  assert.equal(lyrics?.level, 'none');
  assert.equal(lyrics?.lines.length, 3);
  assert.equal(lyricsFromPlain('\n \n', 'lrclib'), null);
});

test('búsqueda: una versión por canción, la de mejor sincronización, sin instrumentales', () => {
  const base = {
    trackName: 'Paper Boats',
    artistName: 'The Nobodies',
    albumName: 'Rain',
    duration: 200,
    instrumental: false,
    plainLyrics: 'x',
  };
  const results = searchResults([
    { ...base, id: 1, hasWordSync: false, syncedLyrics: '[00:01.00]x', lyricsfile: null },
    { ...base, id: 2, hasWordSync: true, syncedLyrics: '[00:01.00]x', lyricsfile: 'lines: []' },
    {
      ...base,
      id: 3,
      trackName: 'Paper Boats (Remastered)',
      hasWordSync: false,
      syncedLyrics: null,
    },
    { ...base, id: 4, trackName: 'Silence', instrumental: true },
    { ...base, id: 5, trackName: 'Empty', plainLyrics: null, syncedLyrics: null },
    { id: 'bad' },
  ]);
  assert.deepEqual(
    results.map((r) => [r.lrclibId, r.sync, r.durationMs]),
    [[2, 'word', 200000]],
  );
});

test('duraciones de YouTube', () => {
  assert.equal(isoDurationMs('PT4M27S'), 267000);
  assert.equal(isoDurationMs('PT1H2M3S'), 3723000);
  assert.equal(isoDurationMs('P0D'), null);
  assert.equal(isoDurationMs(5), null);
  assert.equal(clockDurationMs('4:27'), 267000);
  assert.equal(clockDurationMs('1:02:03'), 3723000);
  assert.equal(clockDurationMs('LIVE'), null);
});

test('candidatos desde la Data API', () => {
  const candidates = candidatesFromDataApi(
    {
      items: [
        {
          id: { videoId: 'aaaaaaaaaaa' },
          snippet: { title: 'Rock &amp; Roll', channelTitle: 'Band' },
        },
        { id: { videoId: 'bad' }, snippet: {} },
      ],
    },
    { items: [{ id: 'aaaaaaaaaaa', contentDetails: { duration: 'PT3M' } }] },
  );
  assert.deepEqual(candidates, [
    { id: 'aaaaaaaaaaa', title: 'Rock & Roll', channel: 'Band', durationMs: 180000 },
  ]);
});

test('candidatos desde la página de resultados', () => {
  const data = {
    contents: {
      list: [
        {
          videoRenderer: {
            videoId: 'bbbbbbbbbbb',
            title: { runs: [{ text: 'Paper Boats' }, { text: ' (Audio)' }] },
            ownerText: { runs: [{ text: 'The Nobodies' }] },
            lengthText: { simpleText: '3:20' },
          },
        },
        { channelRenderer: { title: 'x' } },
      ],
    },
  };
  const html = `<script>var ytInitialData = ${JSON.stringify(data)};</script>`;
  assert.deepEqual(candidatesFromResultsPage(html), [
    {
      id: 'bbbbbbbbbbb',
      title: 'Paper Boats (Audio)',
      channel: 'The Nobodies',
      durationMs: 200000,
    },
  ]);
  assert.deepEqual(candidatesFromResultsPage('<html></html>'), []);
  assert.deepEqual(candidatesFromResultsPage('ytInitialData = {roto;</script>'), []);
});

test('ranking: duración parecida y audio del artista ganan; versiones en vivo pierden', () => {
  const video = (id: string, title: string, channel: string, seconds: number | null) => ({
    id: id.padEnd(11, 'x'),
    title,
    channel,
    durationMs: seconds === null ? null : seconds * 1000,
  });
  const ranked = rankVideos(
    [
      video('live', 'Paper Boats (Live at Somewhere)', 'The Nobodies', 200),
      video('clip', 'Paper Boats (Official Video)', 'The Nobodies', 241),
      video('fan', 'paper boats lyrics', 'Random Lyrics', 201),
      video('topic', 'Paper Boats', 'The Nobodies - Topic', 200),
      video('fan', 'duplicate', 'x', 200),
    ],
    'The Nobodies',
    'Paper Boats',
    200_000,
  );
  // La copia de un fan suele estar bloqueada fuera de YouTube: va después del videoclip oficial.
  assert.deepEqual(
    ranked.map((v) => v.id.replace(/x+$/, '')),
    ['topic', 'clip', 'fan', 'live'],
  );
});

test('canal del artista: reconoce VEVO y variantes, no copias de fans', () => {
  assert.ok(isArtistChannel('Adele', 'Adele'));
  assert.ok(isArtistChannel('EdSheeranVEVO', 'Ed Sheeran'));
  assert.ok(isArtistChannel('Queen Official', 'Queen'));
  assert.ok(isArtistChannel('EminemMusic', 'Eminem'));
  assert.ok(isArtistChannel('BeatlesVEVO', 'The Beatles'));
  assert.ok(isArtistChannel('Rihanna', 'Rihanna feat. Calvin Harris'));
  assert.ok(isArtistChannel('Mumford & Sons', 'Mumford & Sons'));
  assert.ok(!isArtistChannel('Taylor Swift Audios', 'Taylor Swift'));
  assert.ok(!isArtistChannel('7clouds', 'Adele'));
  assert.ok(!isArtistChannel('Adele', ''));
});

test('ranking: el video oficial va antes que las copias, aunque dure más; otra canción no', () => {
  const ranked = rankVideos(
    [
      { id: 'aaaaaaaaaaa', title: 'Paper Boats (Audio)', channel: 'Fan HQ', durationMs: 200_000 },
      { id: 'bbbbbbbbbbb', title: 'Other Song', channel: 'NobodiesVEVO', durationMs: 200_000 },
      {
        id: 'ccccccccccc',
        title: 'Paper Boats (Official Music Video)',
        channel: 'NobodiesVEVO',
        durationMs: 272_000,
      },
    ],
    'Nobodies',
    'Paper Boats',
    200_000,
  );
  assert.deepEqual(
    ranked.map((v) => v.id[0]),
    ['c', 'a', 'b'],
  );
});

test('ranking: si la canción es en vivo, no castiga los videos en vivo', () => {
  const ranked = rankVideos(
    [
      { id: 'aaaaaaaaaaa', title: 'Other song', channel: 'x', durationMs: null },
      { id: 'bbbbbbbbbbb', title: 'Paper Boats Live', channel: 'x', durationMs: null },
    ],
    'The Nobodies',
    'Paper Boats (Live)',
    null,
  );
  assert.equal(ranked[0].id, 'bbbbbbbbbbb');
});
