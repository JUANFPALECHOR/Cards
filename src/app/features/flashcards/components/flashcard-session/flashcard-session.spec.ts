import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { StudyCard } from '../../models/study-card';
import {
  PlaybackState,
  PronunciationPlayer,
  pronunciationKey,
} from '../../../pronunciation/state/pronunciation-player';
import { CAT_LINES } from '../../../../shared/ui/molecules/cat-mascot/cat-poses';
import { CardAnswer, FlashcardSession, REACTION_MS } from './flashcard-session';
import { SessionSummary } from '../../domain/study-session';

const cards: StudyCard[] = [
  {
    id: '1',
    term: 'run',
    translation: 'correr',
    example: null,
    pronunciation: null,
    setName: null,
  },
  {
    id: '2',
    term: 'walk',
    translation: 'caminar',
    example: null,
    pronunciation: null,
    setName: null,
  },
];

describe('FlashcardSession', () => {
  async function setup() {
    const fixture = TestBed.createComponent(FlashcardSession);
    fixture.componentRef.setInput('cards', cards);
    fixture.componentRef.setInput('direction', 'en_es');
    const answered: CardAnswer[] = [];
    let summary: SessionSummary | null = null;
    fixture.componentInstance.answered.subscribe((answer) => answered.push(answer));
    fixture.componentInstance.finished.subscribe((result) => (summary = result));
    await fixture.whenStable();
    const element = fixture.nativeElement as HTMLElement;
    const click = async (text: string) => {
      const button = [...element.querySelectorAll('button')].find((b) =>
        b.textContent?.includes(text),
      );
      button!.click();
      await fixture.whenStable();
    };
    return { fixture, element, answered, click, summary: () => summary };
  }

  it('muestra la pregunta y revela la respuesta', async () => {
    const { element, click } = await setup();

    expect(element.querySelector('.front')?.textContent).toContain('run');
    expect(element.querySelector('.scene')?.classList).not.toContain('is-flipped');

    await click('Mostrar respuesta');

    expect(element.querySelector('.scene')?.classList).toContain('is-flipped');
    expect(element.querySelector('[aria-live]')?.textContent).toContain('correr');
  });

  it('emite las tres evaluaciones, repite solo las que no sabía y termina con el resumen', async () => {
    const { answered, click, summary, element } = await setup();

    await click('Mostrar respuesta');
    await click('No la sabía');
    await click('Mostrar respuesta');
    await click('Me costó');

    // La tarjeta fallada se repite una vez, pero no se vuelve a emitir.
    expect(element.textContent).toContain('Repetición de una fallada');
    await click('Mostrar respuesta');
    await click('La sabía');

    expect(answered.map((a) => [a.card.id, a.grade])).toEqual([
      ['1', 'again'],
      ['2', 'hard'],
    ]);
    expect(summary()).toEqual({ total: 2, good: 0, hard: 1, again: 1, percent: 50 });
  });

  it('girar la tarjeta no cuenta como acierto y el teclado usa 1, 2 y 3', async () => {
    const { answered, element, fixture } = await setup();
    const press = async (key: string) => {
      element.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true }));
      await fixture.whenStable();
    };

    await press(' ');
    expect(element.querySelector('.scene')?.classList).toContain('is-flipped');
    expect(answered).toHaveLength(0);

    await press('2');
    await press(' ');
    await press('3');
    expect(answered.map((a) => a.grade)).toEqual(['hard', 'good']);
  });

  it('no permite evaluar antes de girar la tarjeta', async () => {
    const { element } = await setup();
    const labels = [...element.querySelectorAll('button')].map((b) => b.textContent?.trim());
    expect(labels.some((label) => label?.includes('La sabía'))).toBe(false);
    expect(labels).toContain('Mostrar respuesta');
  });

  it('las pistas se revelan poco a poco y convierten «La sabía» en «Me costó»', async () => {
    const { answered, element, click } = await setup();

    await click('Pista');
    expect(element.querySelector('.hints')?.textContent).toContain('c_____');
    expect(element.querySelector('.scene')?.classList).not.toContain('is-flipped');

    await click('Mostrar respuesta');
    expect(element.textContent).toContain('Usaste una pista');
    await click('La sabía');

    expect(answered.map((a) => a.grade)).toEqual(['hard']);
    // La pista no pasa a la siguiente tarjeta.
    expect(element.querySelector('.hints')).toBeNull();
  });

  describe('gato', () => {
    const mood = (element: HTMLElement) =>
      element.querySelector('app-cat-mascot')?.getAttribute('data-mood');

    it('reacciona a cada respuesta y vuelve al reposo', async () => {
      const { element, fixture, click } = await setup();
      expect(mood(element)).toBe('idle');

      vi.useFakeTimers();
      try {
        const buttons = () => [...element.querySelectorAll('button')];
        const press = (text: string) => {
          buttons()
            .find((b) => b.textContent?.includes(text))!
            .click();
          fixture.detectChanges();
        };
        press('Mostrar respuesta');
        press('No la sabía');
        expect(mood(element)).toBe('angry');
        expect(CAT_LINES.again).toContain(element.querySelector('.bubble')?.textContent);
        vi.advanceTimersByTime(REACTION_MS);
        fixture.detectChanges();
        expect(mood(element)).toBe('idle');
      } finally {
        vi.useRealTimers();
      }

      await click('Mostrar respuesta');
      await click('La sabía');
      expect(mood(element)).toBe('happy');
    });

    it('con el teclado cambia de cara sin hacer el gesto', async () => {
      const { element, fixture } = await setup();
      for (const key of [' ', '3']) {
        element.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true }));
        await fixture.whenStable();
      }
      expect(mood(element)).toBe('happy');
      expect(element.querySelector('app-cat-mascot')?.hasAttribute('data-still')).toBe(true);
    });

    it('habla solo mientras suena la palabra de la tarjeta', async () => {
      const state = signal<PlaybackState | null>(null);
      TestBed.overrideProvider(PronunciationPlayer, {
        useValue: { state, stopIfCurrent: () => undefined },
      });
      const { element, fixture } = await setup();
      const play = async (value: PlaybackState | null) => {
        state.set(value);
        await fixture.whenStable();
        return mood(element);
      };

      const key = pronunciationKey('1', 'run');
      expect(await play({ key, rate: 1, phase: 'loading' })).toBe('idle');
      expect(await play({ key, rate: 1, phase: 'playing' })).toBe('talking');
      expect(element.querySelector('.bubble')?.textContent).toBe('run');
      expect(await play({ key: 'otra', rate: 1, phase: 'playing' })).toBe('idle');
      expect(await play(null)).toBe('idle');
    });
  });
});
