import { TestBed } from '@angular/core/testing';
import { CAT_LINES } from '../cat-mascot/cat-lines';
import { CatBanter, PATIENCE_MS, REACTION_MS } from './cat-banter';

describe('CatBanter', () => {
  let cat: CatBanter;

  beforeEach(() => {
    vi.useFakeTimers();
    TestBed.configureTestingModule({ providers: [CatBanter] });
    cat = TestBed.inject(CatBanter);
  });

  afterEach(() => vi.useRealTimers());

  it('reacciona un momento y vuelve a la pregunta', () => {
    cat.ask('question');
    cat.wrong('run');
    expect(cat.mood()).toBe('angry');
    vi.advanceTimersByTime(REACTION_MS);
    expect(cat.mood()).toBe('idle');
    expect(CAT_LINES.question).toContain(cat.text());
  });

  it('presume cada tres aciertos seguidos, y un fallo reinicia la cuenta', () => {
    const moods = ['ok', 'ok', 'ok', 'no', 'ok', 'ok', 'ok'].map((result) => {
      if (result === 'ok') cat.correct('run');
      else cat.wrong('run');
      return cat.mood();
    });
    expect(moods).toEqual(['happy', 'happy', 'proud', 'angry', 'happy', 'happy', 'proud']);
    expect(cat.text()).toContain('3');
  });

  it('a la tercera falla seguida da ánimo en vez de enojarse', () => {
    cat.wrong('a');
    cat.wrong('b');
    expect(cat.mood()).toBe('angry');
    cat.wrong('c');
    expect(cat.mood()).toBe('relieved');
    expect(CAT_LINES.slump).toContain(cat.text());
  });

  it('se impacienta una sola vez, y no si ya se respondió', () => {
    cat.ask('question');
    vi.advanceTimersByTime(PATIENCE_MS);
    expect(cat.mood()).toBe('waiting');
    vi.advanceTimersByTime(PATIENCE_MS * 3);
    expect(cat.mood()).toBe('idle');

    cat.ask('question');
    cat.rest('revealed');
    vi.advanceTimersByTime(PATIENCE_MS * 2);
    expect(cat.mood()).toBe('idle');
  });

  it('puede sostener la reacción hasta la pregunta siguiente', () => {
    cat.correct('run', { hold: true });
    vi.advanceTimersByTime(REACTION_MS * 5);
    expect(cat.mood()).toBe('happy');
    cat.settle();
    expect(cat.mood()).toBe('idle');
  });
});
