import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  ElementRef,
  afterNextRender,
  computed,
  effect,
  inject,
  input,
  signal,
  untracked,
  viewChild,
} from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { ToastService } from '../../../../core/feedback/toast.service';
import { toAppError } from '../../../../core/supabase/app-error';
import { Button } from '../../../../shared/ui/atoms/button/button';
import { Icon } from '../../../../shared/ui/atoms/icon/icon';
import { Skeleton } from '../../../../shared/ui/atoms/skeleton/skeleton';
import { CatMascot } from '../../../../shared/ui/molecules/cat-mascot/cat-mascot';
import { EmptyState } from '../../../../shared/ui/molecules/empty-state/empty-state';
import { SearchField } from '../../../../shared/ui/molecules/search-field/search-field';
import {
  SegmentOption,
  SegmentedControl,
} from '../../../../shared/ui/molecules/segmented-control/segmented-control';
import { VocabularyRepository } from '../../../vocabulary/data/vocabulary.repository';
import { ClozePanel } from '../../components/cloze-panel/cloze-panel';
import { SaveWordDialog } from '../../components/save-word-dialog/save-word-dialog';
import { WordPickBar } from '../../components/word-pick-bar/word-pick-bar';
import { WordLine, WordLyrics, WordSelection } from '../../components/word-lyrics/word-lyrics';
import { ClozeRecord } from '../../data/music.repository';
import {
  Blank,
  CLOZE_LEVELS,
  ClozeLevel,
  cleanTerm,
  hashText,
  normalizeWord,
  planBlanks,
} from '../../domain/cloze';
import { ClozeGame } from '../../state/cloze-game';
import { LyricsView } from '../../components/lyrics-view/lyrics-view';
import { PlayerControls } from '../../components/player-controls/player-controls';
import { SyncPanel } from '../../components/sync-panel/sync-panel';
import { MusicRepository } from '../../data/music.repository';
import {
  RecentSong,
  SYNC_HINTS,
  SYNC_LABELS,
  Song,
  SongSearchResult,
  SyncLevel,
  VideoCandidate,
  formatDuration,
  sourceLabel,
} from '../../domain/song';
import { TimedLine, buildTimeline, currentLineIndex, splitWords } from '../../domain/timeline';
import { MusicPlayer } from '../../state/music-player';

type SearchStatus = 'idle' | 'searching' | 'done' | 'error';
type SongStatus = 'loading' | 'ready' | 'error';
type LyricsMode = 'listen' | 'pick' | 'game';

/** Expresiones de hasta 5 palabras. */
const MAX_PICK_WORDS = 5;
/** La canción espera un poco después de la última palabra de la línea. */
const GATE_AFTER_MS = 350;
/** El juego empieza unos segundos antes de la primera línea cantada. */
const GAME_LEAD_MS = 3000;

const SAVE_DELAY_MS = 700;
/** Al repetir una línea se empieza un poco antes para no cortar la primera palabra. */
const LOOP_LEAD_MS = 250;

/**
 * Música con letra: buscas una canción, se reproduce su video de YouTube y la letra avanza sola,
 * palabra por palabra cuando la fuente lo permite. `?cancion=<id de LRCLIB>` abre una canción.
 * Cada canción se prepara una sola vez en el servidor (tabla songs) y tus ajustes (desfase y video
 * elegido) quedan en user_songs.
 */
@Component({
  selector: 'app-music-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    RouterLink,
    Button,
    Icon,
    Skeleton,
    EmptyState,
    CatMascot,
    SearchField,
    LyricsView,
    SyncPanel,
    PlayerControls,
    SegmentedControl,
    WordLyrics,
    WordPickBar,
    ClozePanel,
    SaveWordDialog,
  ],
  providers: [MusicPlayer],
  templateUrl: './music-page.html',
  styleUrl: './music-page.scss',
  host: { '(document:keydown)': 'onKey($event)' },
})
export class MusicPage {
  /** Parámetro de consulta ?cancion= (id de LRCLIB). */
  readonly cancion = input<string | undefined>(undefined);

  private readonly repository = inject(MusicRepository);
  private readonly router = inject(Router);
  private readonly toast = inject(ToastService);
  private readonly vocabulary = inject(VocabularyRepository);
  protected readonly player = inject(MusicPlayer);

  // ---------- Búsqueda ----------
  protected readonly query = signal('');
  protected readonly searchStatus = signal<SearchStatus>('idle');
  protected readonly searchError = signal<string | null>(null);
  protected readonly results = signal<readonly SongSearchResult[]>([]);
  protected readonly recent = signal<readonly RecentSong[] | null>(null);
  private searchToken = 0;

  // ---------- Canción ----------
  protected readonly songStatus = signal<SongStatus>('loading');
  protected readonly songError = signal<string | null>(null);
  protected readonly song = signal<Song | null>(null);
  protected readonly candidates = signal<readonly VideoCandidate[]>([]);
  protected readonly videoId = signal<string | null>(null);
  protected readonly offsetMs = signal(0);
  protected readonly follow = signal(true);
  protected readonly calibrating = signal(false);
  protected readonly loopLine = signal<number | null>(null);
  protected readonly showSettings = signal(false);
  protected readonly refreshing = signal(false);
  /** Videos que YouTube no dejó reproducir aquí: no se ofrecen ni se vuelven a probar. */
  private readonly failedVideos = signal<ReadonlySet<string>>(new Set());
  protected readonly playableCandidates = computed(() =>
    this.candidates().filter((video) => !this.failedVideos().has(video.id)),
  );
  /** Ya se buscaron videos nuevos porque fallaron todos (una vez por canción). */
  private searchedAgain = false;
  /** Video que el usuario eligió a mano: si falla, se le avisa. */
  private pickedVideo: string | null = null;
  private loadToken = 0;
  private saveTimer: ReturnType<typeof setTimeout> | null = null;

  private readonly lyrics = viewChild(LyricsView);
  private readonly videoHost = viewChild<ElementRef<HTMLElement>>('videoHost');
  private mounted = false;

  // ---------- Guardar palabras y juego ----------
  protected readonly lyricsMode = signal<LyricsMode>('listen');
  protected readonly knownTerms = signal<ReadonlySet<string>>(new Set());
  protected readonly selection = signal<WordSelection | null>(null);
  protected readonly saveOpen = signal(false);
  protected readonly saveTerm = signal('');
  protected readonly saveExample = signal<string | null>(null);
  protected readonly game = new ClozeGame();
  protected readonly records = signal<ReadonlyMap<ClozeLevel, ClozeRecord>>(new Map());
  protected readonly recordsFailed = signal(false);
  protected readonly waiting = signal(false);
  protected readonly improved = signal(false);
  private waitLine = -1;
  private rememberedVideo: string | null = null;
  private savedGame = false;

  protected readonly syncLabels = SYNC_LABELS;
  protected readonly syncHints = SYNC_HINTS;
  protected readonly duration = formatDuration;
  protected readonly source = sourceLabel;

  protected readonly lrclibId = computed(() => {
    const id = Number(this.cancion());
    return Number.isSafeInteger(id) && id > 0 ? id : null;
  });

  protected readonly timeline = computed<readonly TimedLine[]>(() => {
    const song = this.song();
    return song ? buildTimeline(song.lines, song.syncLevel) : [];
  });
  protected readonly synced = computed(() => this.timeline().length > 0);
  protected readonly syncLevel = computed<SyncLevel>(() =>
    this.synced() ? (this.song()?.syncLevel ?? 'none') : 'none',
  );

  protected readonly modeOptions = computed((): SegmentOption<LyricsMode>[] => [
    { value: 'listen', label: 'Escuchar' },
    { value: 'pick', label: 'Guardar' },
    { value: 'game', label: 'Completar', disabled: !this.synced() },
  ]);

  /** La letra dividida en palabras: la línea de tiempo si hay, si no la letra tal cual. */
  protected readonly wordLines = computed<readonly WordLine[]>(() => {
    const timeline = this.timeline();
    if (timeline.length) {
      return timeline.map((line) => ({
        index: line.index,
        words: line.words.map((word) => word.text),
        gap: line.gap,
      }));
    }
    return (this.song()?.lines ?? []).map((line, index) => ({
      index,
      words: splitWords(line.text),
      gap: !line.text.trim(),
    }));
  });

  protected readonly selectedTerm = computed(() => {
    const selection = this.selection();
    const line = selection ? this.wordLines()[selection.line] : null;
    return line && selection ? cleanTerm(line.words.slice(selection.from, selection.to + 1)) : '';
  });
  protected readonly selectedKnown = computed(() => {
    const term = this.selectedTerm();
    return !!term && this.knownTerms().has(normalizeWord(term));
  });

  private readonly gameSeed = computed(() => hashText(this.song()?.id ?? ''));
  /** Cuántas palabras ocultaría cada nivel en esta canción. */
  protected readonly clozeCounts = computed(() => {
    const timeline = this.timeline();
    const known = this.knownTerms();
    const seed = this.gameSeed();
    return CLOZE_LEVELS.map((info) => planBlanks(timeline, info.level, { known, seed }).length);
  });

  /** Posición en la letra: la del video menos el desfase. */
  protected readonly lyricsMs = computed(() => this.player.videoMs() - this.offsetMs());
  protected readonly currentIndex = computed(() =>
    currentLineIndex(this.timeline(), this.lyricsMs()),
  );

  constructor() {
    const destroyRef = inject(DestroyRef);
    destroyRef.onDestroy(() => this.flushSave());

    // Abrir la canción del parámetro (o volver a la búsqueda).
    effect(() => {
      const id = this.lrclibId();
      untracked(() => (id ? this.openSong(id) : this.showBrowse()));
    });

    // Crear el reproductor cuando exista su contenedor; después solo se cambia de video.
    effect(() => {
      const host = this.videoHost()?.nativeElement;
      const id = this.videoId();
      if (!host || !id) return;
      untracked(() => {
        if (!this.mounted) {
          this.mounted = true;
          void this.player.mount(host, id);
        } else {
          this.player.load(id);
        }
      });
    });

    // Repetir la línea: al terminar, vuelve a su inicio.
    effect(() => {
      const index = this.loopLine();
      if (index === null) return;
      const line = this.timeline()[index];
      const time = this.lyricsMs();
      if (!line) return;
      if (time >= line.end + 150 || time < line.start - 2000) {
        untracked(() => this.player.seek(line.start - LOOP_LEAD_MS + this.offsetMs()));
      }
    });

    // Juego: si termina la línea del hueco activo sin completarlo, la canción espera.
    effect(() => {
      if (this.lyricsMode() !== 'game' || this.game.phase() !== 'playing') return;
      const active = this.game.active();
      const line = active ? this.timeline()[active.line] : null;
      if (!active || !line) return;
      const gate = gateFor(line);
      const time = this.lyricsMs();
      if (time < gate) return;
      untracked(() => {
        if (this.player.playing()) this.player.pause();
        if (this.waiting()) return;
        this.waiting.set(true);
        this.waitLine = active.line;
        // Si se saltó varias líneas de golpe, vuelve al final de la que falta.
        if (time > gate + 2500) this.player.seek(gate + this.offsetMs());
      });
    });

    // Completó lo que faltaba de esa línea: la canción sigue.
    effect(() => {
      const active = this.game.active();
      untracked(() => {
        if (!this.waiting()) return;
        if (!active || active.line !== this.waitLine) {
          this.waiting.set(false);
          this.player.play();
        }
      });
    });

    // Un video que lleva unos segundos sonando funciona: se recuerda para esta canción.
    effect((onCleanup) => {
      const id = this.videoId();
      const song = this.song();
      if (!this.player.playing() || !id || !song || id === this.rememberedVideo) return;
      const timer = setTimeout(() => {
        this.rememberedVideo = id;
        this.repository.savePreferences(song.id, { videoId: id }).catch(() => undefined);
      }, 4000);
      onCleanup(() => clearTimeout(timer));
    });

    // Fin de la partida: guardar el resultado.
    effect(() => {
      if (this.game.phase() !== 'done') return;
      untracked(() => void this.saveGame());
    });

    this.player.onError = (code) => this.onVideoError(code);

    afterNextRender(() => {
      if (!this.lrclibId()) void this.loadRecent();
    });
  }

  // ---------- Búsqueda ----------

  protected async search(event?: Event): Promise<void> {
    event?.preventDefault();
    const query = this.query().trim();
    if (query.length < 2) return;
    const token = ++this.searchToken;
    this.searchStatus.set('searching');
    this.searchError.set(null);
    try {
      const results = await this.repository.search(query);
      if (token !== this.searchToken) return;
      this.results.set(results);
      this.searchStatus.set('done');
    } catch (error) {
      if (token !== this.searchToken) return;
      this.searchError.set(toAppError(error).message);
      this.searchStatus.set('error');
    }
  }

  protected onQuery(value: string): void {
    this.query.set(value);
    if (!value.trim()) {
      this.searchToken++;
      this.results.set([]);
      this.searchStatus.set('idle');
    }
  }

  protected async forget(song: RecentSong, event: Event): Promise<void> {
    event.preventDefault();
    event.stopPropagation();
    const before = this.recent();
    this.recent.set((before ?? []).filter((item) => item.songId !== song.songId));
    try {
      await this.repository.forget(song.songId);
    } catch (error) {
      this.recent.set(before);
      this.toast.error(toAppError(error).message);
    }
  }

  private async loadRecent(): Promise<void> {
    try {
      this.recent.set(await this.repository.recent());
    } catch {
      this.recent.set([]);
    }
  }

  private showBrowse(): void {
    this.loadToken++;
    this.flushSave();
    this.song.set(null);
    this.videoId.set(null);
    this.mounted = false;
    this.loopLine.set(null);
    this.calibrating.set(false);
    this.leaveGame();
    this.lyricsMode.set('listen');
    if (this.recent() === null || this.recent()?.length === 0) void this.loadRecent();
  }

  // ---------- Canción ----------

  protected async openSong(lrclibId: number): Promise<void> {
    const token = ++this.loadToken;
    this.songStatus.set('loading');
    this.songError.set(null);
    this.song.set(null);
    this.failedVideos.set(new Set());
    this.searchedAgain = false;
    this.pickedVideo = null;
    this.loopLine.set(null);
    this.calibrating.set(false);
    this.follow.set(true);
    this.leaveGame();
    this.lyricsMode.set('listen');
    this.selection.set(null);
    this.records.set(new Map());
    this.recordsFailed.set(false);
    try {
      const song = await this.repository.load(lrclibId);
      if (token !== this.loadToken) return;
      const preferences = await this.repository.open(song.id).catch(() => null);
      if (token !== this.loadToken) return;
      this.song.set(song);
      this.candidates.set(song.videoCandidates);
      this.offsetMs.set(preferences?.offsetMs ?? 0);
      this.videoId.set(preferences?.videoId ?? song.videoCandidates[0]?.id ?? null);
      this.songStatus.set('ready');
      this.player.setRate(1);
      void this.loadKnownTerms();
      void this.loadRecords(song.id);
    } catch (error) {
      if (token !== this.loadToken) return;
      this.songError.set(toAppError(error).message);
      this.songStatus.set('error');
    }
  }

  protected retry(): void {
    const id = this.lrclibId();
    if (id) void this.openSong(id);
  }

  protected setOffset(ms: number): void {
    this.offsetMs.set(ms);
    this.scheduleSave();
  }

  /** Línea tocada: en modo calibrar fija el desfase; si no, salta a ella. */
  protected onPick(line: TimedLine): void {
    if (this.calibrating()) {
      this.setOffset(Math.round(this.player.videoMs() - line.start));
      this.toast.info('Listo: la letra se ajustó a ese momento.');
      return;
    }
    this.player.seek(line.start - LOOP_LEAD_MS + this.offsetMs());
    this.player.play();
    this.resumeFollow();
    if (this.loopLine() !== null) this.loopLine.set(line.index);
  }

  protected toggleLoop(): void {
    if (this.loopLine() !== null) {
      this.loopLine.set(null);
      return;
    }
    const index = Math.max(0, this.currentIndex());
    const line = this.timeline()[index];
    if (line?.gap) {
      const next = this.timeline().find((item) => item.index > index && !item.gap);
      this.loopLine.set(next?.index ?? null);
    } else {
      this.loopLine.set(index);
    }
  }

  protected resumeFollow(): void {
    this.follow.set(true);
    this.lyrics()?.recenter();
  }

  protected chooseVideo(id: string): void {
    this.failedVideos.update((failed) => new Set([...failed].filter((item) => item !== id)));
    this.pickedVideo = id;
    this.videoId.set(id);
    const song = this.song();
    if (!song) return;
    if (!this.candidates().some((video) => video.id === id)) {
      this.candidates.update((list) => [
        { id, title: 'Video elegido por ti', channel: 'Enlace pegado', durationMs: null },
        ...list,
      ]);
    }
    this.repository
      .savePreferences(song.id, { videoId: id })
      .catch((error) => this.toast.error(toAppError(error).message));
  }

  protected async refreshVideos(): Promise<void> {
    const song = this.song();
    if (!song) return;
    this.refreshing.set(true);
    try {
      const candidates = await this.repository.refreshVideos(song.id);
      if (this.song()?.id !== song.id) return;
      this.candidates.set(candidates);
      if (this.playableCandidates().length)
        this.toast.info('Encontramos otros videos. Elige uno de la lista.');
      else this.toast.info('No encontramos más videos. Pega un enlace de YouTube.');
    } catch (error) {
      this.toast.error(toAppError(error).message);
    } finally {
      this.refreshing.set(false);
    }
  }

  /**
   * YouTube no deja reproducir el video aquí (o no existe). Lo avisa al cargarlo, antes de darle a
   * reproducir, así que se pasa al siguiente sin molestar. Si fallan todos se buscan otros una vez.
   */
  private onVideoError(code: number): void {
    const current = this.videoId();
    if (!current) return;
    this.failedVideos.update((failed) => new Set([...failed, current]));
    if (current === this.pickedVideo) {
      this.pickedVideo = null;
      this.toast.info('Ese video no permite reproducirse aquí. Probamos con otro.');
    }
    if (this.tryNextVideo()) return;
    if (this.searchedAgain) this.noPlayableVideo(code);
    else void this.searchAgain(code);
  }

  private tryNextVideo(): boolean {
    const next = this.playableCandidates()[0];
    if (next) this.videoId.set(next.id);
    return !!next;
  }

  private async searchAgain(code: number): Promise<void> {
    const song = this.song();
    if (!song) return;
    this.searchedAgain = true;
    this.refreshing.set(true);
    const failed = this.videoId();
    try {
      const candidates = await this.repository.refreshVideos(song.id);
      // Cambió de canción o eligió un video mientras se buscaba.
      if (this.song()?.id !== song.id) return;
      if (candidates.length) this.candidates.set(candidates);
      if (this.videoId() !== failed) return;
    } catch {
      if (this.song()?.id !== song.id || this.videoId() !== failed) return;
    } finally {
      this.refreshing.set(false);
    }
    if (!this.tryNextVideo()) this.noPlayableVideo(code);
  }

  private noPlayableVideo(code: number): void {
    this.showSettings.set(true);
    this.toast.error(
      code === 101 || code === 150
        ? 'Ninguno de los videos encontrados permite reproducirse fuera de YouTube. Pega otro enlace.'
        : 'No se pudo reproducir el video. Busca otros o pega un enlace.',
    );
  }

  // ---------- Modos de la letra ----------

  protected setMode(mode: LyricsMode): void {
    if (mode === this.lyricsMode()) return;
    if (this.lyricsMode() === 'game') this.leaveGame();
    this.selection.set(null);
    this.calibrating.set(false);
    this.loopLine.set(null);
    this.lyricsMode.set(mode);
    this.resumeFollow();
  }

  /** Toca una palabra: la elige; otra de la misma línea amplía la selección (expresiones). */
  protected onWordPick({ line, word }: { line: number; word: number }): void {
    const current = this.selection();
    if (current && current.line === line) {
      if (current.from === word && current.to === word) {
        this.selection.set(null);
        return;
      }
      const from = Math.min(current.from, word);
      const to = Math.max(current.to, word);
      if (to - from < MAX_PICK_WORDS && (word < current.from || word > current.to)) {
        this.selection.set({ line, from, to });
        return;
      }
    }
    this.selection.set({ line, from: word, to: word });
  }

  protected saveSelection(): void {
    const selection = this.selection();
    const line = selection ? this.wordLines()[selection.line] : null;
    if (!line) return;
    this.openSave(this.selectedTerm(), line.words.join('').trim());
  }

  protected saveBlank(blank: Blank): void {
    const line = this.wordLines()[blank.line];
    this.openSave(cleanTerm([blank.answer]), line ? line.words.join('').trim() : null);
  }

  protected onWordSaved(term: string): void {
    this.knownTerms.update((terms) => new Set([...terms, normalizeWord(term)]));
    this.selection.set(null);
  }

  private openSave(term: string, example: string | null): void {
    if (!term) return;
    this.saveTerm.set(term);
    this.saveExample.set(example);
    this.saveOpen.set(true);
  }

  private async loadKnownTerms(): Promise<void> {
    try {
      const terms = await this.vocabulary.listTerms();
      this.knownTerms.set(new Set(terms.map(normalizeWord).filter(Boolean)));
    } catch {
      this.knownTerms.set(new Set());
    }
  }

  // ---------- Juego «Completa la letra» ----------

  protected startGame(level: ClozeLevel): void {
    this.waiting.set(false);
    this.improved.set(false);
    this.savedGame = false;
    this.loopLine.set(null);
    if (!this.game.start(level, this.timeline(), this.knownTerms(), this.gameSeed())) {
      this.toast.info('Esta canción no tiene palabras para ese nivel.');
      return;
    }
    const first = this.timeline().find((line) => !line.gap);
    this.player.seek(Math.max(0, (first?.start ?? 0) - GAME_LEAD_MS) + this.offsetMs());
    this.player.play();
    this.resumeFollow();
  }

  protected replayLine(): void {
    const active = this.game.active();
    const index = active?.line ?? Math.max(0, this.currentIndex());
    const line = this.timeline()[index];
    if (!line) return;
    this.waiting.set(false);
    this.player.seek(line.start - LOOP_LEAD_MS - 1000 + this.offsetMs());
    this.player.play();
  }

  protected exitGame(): void {
    this.setMode('listen');
  }

  private leaveGame(): void {
    this.game.reset();
    this.waiting.set(false);
  }

  private async loadRecords(songId: string): Promise<void> {
    try {
      const records = await this.repository.clozeRecords(songId);
      this.records.set(new Map(records.map((record) => [record.level, record])));
    } catch {
      this.recordsFailed.set(true);
    }
  }

  private async saveGame(): Promise<void> {
    const song = this.song();
    if (!song || this.savedGame) return;
    this.savedGame = true;
    try {
      const { record, improved } = await this.repository.saveCloze(
        song.id,
        this.game.level(),
        this.game.summary(),
      );
      this.improved.set(improved);
      this.records.update((records) => new Map(records).set(record.level, record));
    } catch {
      this.toast.error('No se pudo guardar tu puntaje. Tu partida sí cuenta para practicar.');
    }
  }

  protected onKey(event: KeyboardEvent): void {
    if (!this.song() || event.altKey || event.ctrlKey || event.metaKey) return;
    const target = event.target as HTMLElement | null;
    if (target?.closest('input, textarea, select, [contenteditable="true"]')) return;
    if (event.key === ' ' && !target?.closest('button, a')) {
      event.preventDefault();
      this.player.toggle();
    } else if (event.key === 'ArrowLeft' && !target?.closest('[role="region"]')) {
      this.player.seekBy(-5000);
    } else if (event.key === 'ArrowRight' && !target?.closest('[role="region"]')) {
      this.player.seekBy(5000);
    }
  }

  private scheduleSave(): void {
    if (this.saveTimer) clearTimeout(this.saveTimer);
    this.saveTimer = setTimeout(() => this.flushSave(), SAVE_DELAY_MS);
  }

  private flushSave(): void {
    if (!this.saveTimer) return;
    clearTimeout(this.saveTimer);
    this.saveTimer = null;
    const song = this.song();
    if (!song) return;
    this.repository
      .savePreferences(song.id, { offsetMs: this.offsetMs() })
      .catch((error) => this.toast.error(toAppError(error).message));
  }

  protected back(): void {
    void this.router.navigate(['/estudiar/musica']);
  }
}

/** Momento en que la canción espera: poco después de la última palabra de la línea. */
function gateFor(line: TimedLine): number {
  const lastWord = line.words.at(-1)?.end ?? line.end;
  return Math.min(line.end, lastWord + GATE_AFTER_MS);
}
