import { TestBed } from '@angular/core/testing';
import { ToastService } from '../../../core/feedback/toast.service';
import { PronunciationRepository } from '../../pronunciation/data/pronunciation.repository';
import {
  AUDIO_ELEMENT_FACTORY,
  PronunciationPlayer,
} from '../../pronunciation/state/pronunciation-player';
import { StoryAudio } from './story-audio';

class FakeAudio {
  src = '';
  preload = '';
  play = vi.fn().mockResolvedValue(undefined);
  pause = vi.fn();
  private readonly listeners = new Map<string, () => void>();
  addEventListener(type: string, listener: () => void): void {
    this.listeners.set(type, listener);
  }
  emit(type: string): void {
    this.listeners.get(type)?.();
  }
}

const STORY = '6704e229-8e15-40a3-9395-6046b31480f0';
const flush = () => new Promise((resolve) => setTimeout(resolve, 0));

describe('StoryAudio', () => {
  let audio: FakeAudio;
  let getStoryAudio: ReturnType<typeof vi.fn>;
  let toasts: { error: ReturnType<typeof vi.fn>; info: ReturnType<typeof vi.fn> };
  let player: StoryAudio;

  beforeEach(() => {
    audio = new FakeAudio();
    getStoryAudio = vi.fn((_: string, paragraph: number, part: number) =>
      Promise.resolve({
        url: `https://audio/${paragraph}-${part}.mp3`,
        expiresAt: Date.now() + 3_600_000,
        parts: 2,
      }),
    );
    toasts = { error: vi.fn(), info: vi.fn() };
    TestBed.configureTestingModule({
      providers: [
        StoryAudio,
        { provide: PronunciationRepository, useValue: { getStoryAudio } },
        { provide: PronunciationPlayer, useValue: { stop: vi.fn() } },
        { provide: ToastService, useValue: toasts },
        { provide: AUDIO_ELEMENT_FACTORY, useValue: () => audio as unknown as HTMLAudioElement },
      ],
    });
    player = TestBed.inject(StoryAudio);
  });

  it('reproduce las frases del párrafo en orden y pide la siguiente por adelantado', async () => {
    const done = player.toggle(STORY, 1);
    await flush();
    expect(audio.src).toBe('https://audio/1-0.mp3');
    expect(player.state()).toEqual({ paragraph: 1, phase: 'playing' });
    expect(getStoryAudio).toHaveBeenCalledWith(STORY, 1, 1);

    audio.emit('ended');
    await flush();
    expect(audio.src).toBe('https://audio/1-1.mp3');

    audio.emit('ended');
    await done;
    expect(player.state()).toBeNull();
    expect(getStoryAudio).toHaveBeenCalledTimes(2);
  });

  it('pulsar de nuevo detiene la lectura sin pedir más audio', async () => {
    const done = player.toggle(STORY, 0);
    await flush();
    await player.toggle(STORY, 0);
    await done;
    expect(audio.pause).toHaveBeenCalled();
    expect(player.state()).toBeNull();
    expect(audio.src).toBe('https://audio/0-0.mp3');
  });

  it('muestra el error del límite de audio sin seguir', async () => {
    getStoryAudio.mockRejectedValueOnce(new Error('daily-limit'));
    await player.toggle(STORY, 0);
    expect(toasts.error).toHaveBeenCalled();
    expect(player.state()).toBeNull();
  });
});
