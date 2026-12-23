import { TestBed } from '@angular/core/testing';
import { CHEER_EVERY_MS, CatMascot, babble } from './cat-mascot';
import { CAT_STAGE, CatStage } from './cat-stage';

describe('CatMascot', () => {
  const stage = {
    setActivity: vi.fn(),
    setMouth: vi.fn(),
    react: vi.fn(),
    resize: vi.fn(),
    setVisible: vi.fn(),
    dispose: vi.fn(),
  } satisfies CatStage;
  const create = vi.fn();

  /** El lienzo se considera visible en cuanto se observa. */
  class VisibleNow {
    constructor(private readonly notify: (entries: { isIntersecting: boolean }[]) => void) {}
    observe(): void {
      this.notify([{ isIntersecting: true }]);
    }
    disconnect(): void {}
  }

  beforeEach(() => {
    vi.clearAllMocks();
    create.mockResolvedValue(stage);
    vi.stubGlobal('IntersectionObserver', VisibleNow);
    vi.stubGlobal('ResizeObserver', class extends VisibleNow {});
    vi.stubGlobal('matchMedia', () => ({ matches: false }));
    TestBed.configureTestingModule({ providers: [{ provide: CAT_STAGE, useValue: create }] });
  });

  afterEach(() => vi.unstubAllGlobals());

  async function setup(inputs: Record<string, unknown> = {}) {
    const fixture = TestBed.createComponent(CatMascot);
    const set = async (values: Record<string, unknown>) => {
      for (const [name, value] of Object.entries(values))
        fixture.componentRef.setInput(name, value);
      await fixture.whenStable();
    };
    await set(inputs);
    await vi.waitFor(() => expect(fixture.nativeElement.classList).toContain('is-ready'));
    return { fixture, set };
  }

  it('repite la reacción en el turno siguiente aunque el ánimo no cambie', async () => {
    const { set } = await setup({ mood: 'happy', turn: 1 });
    expect(stage.react.mock.calls).toEqual([['happy']]);
    await set({ turn: 2 });
    expect(stage.react).toHaveBeenCalledTimes(2);
    await set({ mood: 'angry', turn: 3 });
    expect(stage.react).toHaveBeenLastCalledWith('angry');
  });

  it('abre la boca con el audio mientras habla y la cierra al callar', async () => {
    const { set } = await setup({ mood: 'talking', voice: () => 73 });
    expect(stage.setActivity).toHaveBeenLastCalledWith('talking');
    await vi.waitFor(() => expect(stage.setMouth).toHaveBeenCalledWith(73));
    await set({ mood: 'idle' });
    expect(stage.setActivity).toHaveBeenLastCalledWith('idle');
    expect(stage.setMouth).toHaveBeenLastCalledWith(0);
  });

  it('orgulloso celebra varias veces y para al cambiar de ánimo', async () => {
    const { set } = await setup();
    vi.useFakeTimers();
    try {
      const change = set({ mood: 'proud' });
      TestBed.tick();
      vi.advanceTimersByTime(CHEER_EVERY_MS * 2);
      expect(stage.react).toHaveBeenCalledTimes(3);
      await change;
      const back = set({ mood: 'sleeping' });
      TestBed.tick();
      vi.advanceTimersByTime(CHEER_EVERY_MS * 2);
      expect(stage.react).toHaveBeenCalledTimes(3);
      expect(stage.setActivity).toHaveBeenLastCalledWith('sleeping');
      await back;
    } finally {
      vi.useRealTimers();
    }
  });

  it('con movimiento reducido pide un gato quieto', async () => {
    await setup();
    expect(create.mock.lastCall?.[1]).toEqual({ still: false, framed: false });
    vi.stubGlobal('matchMedia', () => ({ matches: true }));
    await setup();
    expect(create.mock.lastCall?.[1]).toEqual({ still: true, framed: false });
  });

  it('reacciona y avisa cuando lo tocan', async () => {
    const { fixture } = await setup();
    const poked = vi.fn();
    fixture.componentInstance.poked.subscribe(poked);
    fixture.nativeElement.querySelector('.touch').click();
    expect(stage.react).toHaveBeenLastCalledWith('poke');
    expect(poked).toHaveBeenCalledOnce();
  });

  it('se libera al destruirse', async () => {
    const { fixture } = await setup();
    fixture.destroy();
    expect(stage.dispose).toHaveBeenCalledOnce();
  });

  it('si no se puede cargar, no rompe la pantalla', async () => {
    create.mockRejectedValue(new Error('sin red'));
    const fixture = TestBed.createComponent(CatMascot);
    await fixture.whenStable();
    expect(fixture.nativeElement.classList).not.toContain('is-ready');
  });

  it('el ritmo inventado siempre es una apertura válida', () => {
    const values = Array.from({ length: 500 }, (_, i) => babble(i * 16));
    expect(Math.min(...values)).toBeGreaterThanOrEqual(0);
    expect(Math.max(...values)).toBeLessThanOrEqual(100);
  });
});
