import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { ToastService } from '../../../../core/feedback/toast.service';
import { VocabularyRepository } from '../../../vocabulary/data/vocabulary.repository';
import { MusicRepository } from '../../data/music.repository';
import { Song, VideoCandidate } from '../../domain/song';
import { PlayerCallbacks, YoutubePlayerFactory } from '../../state/youtube-player';
import { MusicPage } from './music-page';

const video = (id: string): VideoCandidate => ({
  id,
  title: `Video ${id}`,
  channel: 'Canal',
  durationMs: 200_000,
});

function setup(options: {
  candidates: string[];
  blocked: string[];
  refreshed?: string[];
  saved?: string;
}) {
  const song: Song = {
    id: 'song-1',
    lrclibId: 7,
    title: 'Paper Boats',
    artist: 'The Nobodies',
    album: null,
    durationMs: 200_000,
    language: 'en',
    syncLevel: 'none',
    lyricsSource: 'lrclib',
    lines: [],
    coverUrl: null,
    videoId: null,
    videoCandidates: options.candidates.map(video),
  };
  const repository = {
    load: vi.fn().mockResolvedValue(song),
    open: vi.fn().mockResolvedValue({ offsetMs: 0, videoId: options.saved ?? null }),
    refreshVideos: vi.fn().mockResolvedValue((options.refreshed ?? []).map(video)),
    clozeRecords: vi.fn().mockResolvedValue([]),
    savePreferences: vi.fn().mockResolvedValue(undefined),
    recent: vi.fn().mockResolvedValue([]),
  };
  const toast = { info: vi.fn(), error: vi.fn(), success: vi.fn() };
  const tried: string[] = [];
  // Como YouTube: el error 150 llega al cargar el video, sin darle a reproducir.
  const factory = {
    create: async (_: HTMLElement, first: string, callbacks: PlayerCallbacks) => {
      const cue = (id: string) => {
        tried.push(id);
        if (options.blocked.includes(id)) queueMicrotask(() => callbacks.onError(150));
      };
      const player = {
        cueVideoById: cue,
        loadVideoById: cue,
        setPlaybackRate: () => undefined,
        getCurrentTime: () => 0,
        getDuration: () => 0,
        getPlayerState: () => 5,
        destroy: () => undefined,
      };
      callbacks.onReady(player as never);
      cue(first);
      return player as never;
    },
  };
  TestBed.configureTestingModule({
    providers: [
      provideRouter([]),
      { provide: MusicRepository, useValue: repository },
      { provide: VocabularyRepository, useValue: { listTerms: async () => [] } },
      { provide: YoutubePlayerFactory, useValue: factory },
      { provide: ToastService, useValue: toast },
    ],
  });
  const fixture = TestBed.createComponent(MusicPage);
  fixture.componentRef.setInput('cancion', '7');
  fixture.autoDetectChanges();
  return { fixture, repository, toast, tried };
}

describe('MusicPage: videos bloqueados', () => {
  it('pasa en silencio al siguiente video que sí se puede reproducir', async () => {
    const { tried, toast, repository } = setup({
      candidates: ['a', 'b', 'c'],
      blocked: ['a', 'b'],
    });
    await vi.waitFor(() => expect(tried).toEqual(['a', 'b', 'c']));
    expect(repository.refreshVideos).not.toHaveBeenCalled();
    expect(toast.info).not.toHaveBeenCalled();
    expect(toast.error).not.toHaveBeenCalled();
  });

  it('si fallan todos busca otros una vez y sigue con los nuevos', async () => {
    const { tried, toast, repository } = setup({
      candidates: ['a'],
      blocked: ['a'],
      refreshed: ['a', 'd'],
    });
    await vi.waitFor(() => expect(tried).toEqual(['a', 'd']));
    expect(repository.refreshVideos).toHaveBeenCalledTimes(1);
    expect(toast.error).not.toHaveBeenCalled();
  });

  it('avisa una sola vez cuando tampoco sirven los nuevos', async () => {
    const { tried, toast, repository } = setup({
      candidates: ['a'],
      blocked: ['a', 'd'],
      refreshed: ['a', 'd'],
    });
    await vi.waitFor(() => expect(toast.error).toHaveBeenCalledTimes(1));
    expect(tried).toEqual(['a', 'd']);
    expect(repository.refreshVideos).toHaveBeenCalledTimes(1);
  });

  it('un video guardado que ahora está bloqueado cede el paso a los candidatos', async () => {
    const { tried } = setup({ candidates: ['a'], blocked: ['z'], saved: 'z' });
    await vi.waitFor(() => expect(tried).toEqual(['z', 'a']));
  });
});
