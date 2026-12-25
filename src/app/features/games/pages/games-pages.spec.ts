import { Type, signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { UserSettingsStore } from '../../../core/settings/user-settings.store';
import { MatchPage } from '../../match-game/pages/match-page/match-page';
import { LearningRepository } from '../../spaced-repetition/data/learning.repository';
import { GameSounds } from '../kit/game-sounds';
import { HangmanPage } from './hangman-page/hangman-page';
import { TrueFalsePage } from './true-false-page/true-false-page';
import { WordRainPage } from './word-rain-page/word-rain-page';

const WORDS = [
  ['dog', 'perro'],
  ['house', 'casa'],
  ['water', 'agua'],
  ['bridge', 'puente'],
  ['knife', 'cuchillo'],
  ['cheap', 'barato'],
];
const TRANSLATION = new Map(WORDS.map(([term, translation]) => [term, translation]));
const TERM = new Map(WORDS.map(([term, translation]) => [translation, term]));

describe('partidas de los juegos', () => {
  const recordGame = vi.fn(() => ({ best: 0, isNew: true }));

  beforeEach(() => {
    vi.useFakeTimers();
    recordGame.mockClear();
    TestBed.configureTestingModule({
      providers: [
        provideRouter([]),
        {
          provide: LearningRepository,
          useValue: {
            getWords: async () =>
              WORDS.map(([term, translation], i) => ({
                itemId: `${i}`,
                setId: 's',
                setName: 'Básico',
                term,
                translation,
              })),
            getOverview: async () => {
              throw new Error('sin datos');
            },
          },
        },
        { provide: UserSettingsStore, useValue: { gameRecords: signal({}), recordGame } },
        { provide: GameSounds, useValue: { muted: signal(false), play: vi.fn(), toggle: vi.fn() } },
      ],
    });
  });

  afterEach(() => {
    TestBed.resetTestingModule();
    vi.useRealTimers();
  });

  async function open<T>(page: Type<T>) {
    const fixture = TestBed.createComponent(page);
    const root = fixture.nativeElement as HTMLElement;
    await wait(fixture, 0);
    root.querySelector<HTMLElement>('.big-button')!.click();
    await wait(fixture, 0);
    return {
      fixture,
      root,
      text: (selector: string) => root.querySelector(selector)?.textContent?.trim(),
    };
  }

  async function wait(fixture: ComponentFixture<unknown>, ms: number): Promise<void> {
    fixture.detectChanges();
    await vi.advanceTimersByTimeAsync(ms);
    fixture.detectChanges();
  }

  const press = (key: string) =>
    document.body.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true }));

  it('ahorcado: fallar revienta globos, acertar lo salva y al final guarda el récord', async () => {
    const { fixture, root, text } = await open(HangmanPage);
    const balloons = () => root.querySelectorAll('.balloon:not(.is-popped)').length;
    expect(balloons()).toBe(6);
    press('z');
    await wait(fixture, 0);
    expect(balloons()).toBe(5);

    for (let round = 0; round < WORDS.length; round++) {
      for (const letter of TERM.get(text('.clue')!)!) press(letter);
      await wait(fixture, 0);
      expect(text('.outcome')).toContain('¡Salvado!');
      press('Enter');
      await wait(fixture, 0);
    }
    expect(recordGame).toHaveBeenCalledExactlyOnceWith('hangman', expect.any(Number));
    expect(text('#result-title')).toBeTruthy();
  });

  it('ahorcado: con seis fallos cae al agua y muestra la palabra', async () => {
    const { fixture, root, text } = await open(HangmanPage);
    const word = TERM.get(text('.clue')!)!;
    for (const letter of [...'zxqjvymtl'].filter((l) => !word.includes(l)).slice(0, 6))
      press(letter);
    await wait(fixture, 2000);
    expect(text('.outcome')).toContain(word);
    expect(root.querySelector('.wet')).not.toBeNull();
  });

  it('verdadero o falso: no acepta respuestas en la cuenta regresiva y corrige los fallos', async () => {
    const { fixture, text } = await open(TrueFalsePage);
    const isTrue = () => TRANSLATION.get(text('.term')!) === text('.shown');
    press(isTrue() ? 'v' : 'f');
    await wait(fixture, 0);
    expect(text('.score strong')).toBe('0');

    await wait(fixture, 3000);
    press(isTrue() ? 'v' : 'f');
    await wait(fixture, 400);
    expect(text('.score strong')).toBe('10');

    press(isTrue() ? 'f' : 'v');
    await wait(fixture, 0);
    expect(text('.truth')).toBeTruthy();
    await wait(fixture, 61_000);
    expect(recordGame).toHaveBeenCalledExactlyOnceWith('true-false', 10);
  });

  it('emparejar: las parejas le bajan la vida al monstruo hasta vencerlo', async () => {
    const { fixture, root, text } = await open(MatchPage);
    await wait(fixture, 3000);
    // Seis palabras: dos tandas de tres. La quinta seguida pega doble y lo termina.
    const free = () => [...root.querySelectorAll<HTMLElement>('.tile:not(.is-done)')];
    for (let i = 0; i < 5; i++) {
      expect(free()).toHaveLength(i < 3 ? 6 - 2 * i : 6 - 2 * (i - 3));
      const term = free()[0];
      const pair = TRANSLATION.get(term.textContent!.trim());
      term.click();
      free()
        .find((tile) => tile.textContent!.trim() === pair)!
        .click();
      await wait(fixture, i === 2 ? 600 : 0);
    }
    expect(root.querySelector('.health')!.getAttribute('aria-valuenow')).toBe('0');
    await wait(fixture, 2000);
    expect(text('#cleared-title')).toContain('Don Olvido');
  });

  it('emparejar: al acabarse el tiempo guarda el récord', async () => {
    const { fixture, text } = await open(MatchPage);
    await wait(fixture, 3000);
    await wait(fixture, 56_000);
    expect(recordGame).toHaveBeenCalledExactlyOnceWith('match', 0);
    expect(text('#result-title')).toBe('Se acabó el tiempo');
  });

  it('lluvia: escribir la traducción destruye la palabra y suma puntos', async () => {
    const { fixture, root, text } = await open(WordRainPage);
    await wait(fixture, 3500);
    const input = root.querySelector<HTMLInputElement>('#rain-answer')!;
    input.value = TRANSLATION.get(text('.drop')!)!;
    input.dispatchEvent(new Event('input'));
    fixture.detectChanges();
    expect(root.querySelector('.fall[data-state="caught"]')).not.toBeNull();
    expect(Number(text('.score strong'))).toBeGreaterThan(10);
    expect(input.value).toBe('');
  });
});
