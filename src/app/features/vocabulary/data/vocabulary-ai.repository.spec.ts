import { TestBed } from '@angular/core/testing';
import { FunctionsFetchError, FunctionsHttpError } from '@supabase/supabase-js';
import { SessionService } from '../../../core/session/session.service';
import { SUPABASE } from '../../../core/supabase/supabase.client';
import { VocabularyAiRepository } from './vocabulary-ai.repository';

const httpError = (status: number, body: unknown) =>
  new FunctionsHttpError(new Response(JSON.stringify(body), { status }));

describe('VocabularyAiRepository', () => {
  const invoke = vi.fn();
  const ensure = vi.fn();

  beforeEach(() => {
    invoke.mockReset();
    ensure.mockReset().mockResolvedValue('user-1');
    TestBed.configureTestingModule({
      providers: [
        { provide: SUPABASE, useValue: { functions: { invoke } } },
        { provide: SessionService, useValue: { ensure } },
      ],
    });
  });

  const repository = () => TestBed.inject(VocabularyAiRepository);

  it('invoca la función una vez con la palabra y el conjunto', async () => {
    invoke.mockResolvedValue({
      data: { translation: 'enrutamiento', pronunciation: null, example: 'e', note: 'n' },
      error: null,
    });

    await expect(repository().complete('routing', 'set-1')).resolves.toEqual({
      translation: 'enrutamiento',
      pronunciation: null,
      example: 'e',
      note: 'n',
      warning: null,
    });
    expect(invoke).toHaveBeenCalledExactlyOnceWith('complete-vocabulary', {
      body: { term: 'routing', setId: 'set-1' },
    });
  });

  it('sin sesión no llama a la función', async () => {
    ensure.mockRejectedValue(new Error('session'));
    await expect(repository().complete('routing', null)).rejects.toThrow();
    expect(invoke).not.toHaveBeenCalled();
  });

  it.each([
    [httpError(401, { error: 'unauthorized' }), 'session'],
    [httpError(401, { code: 401, message: 'Invalid JWT' }), 'session'],
    [httpError(404, { code: 'NOT_FOUND' }), 'ai-config'],
    [httpError(503, { error: 'not-configured' }), 'ai-config'],
    [httpError(503, { error: 'provider-credits' }), 'ai-credits'],
    [httpError(429, { error: 'rate-limited' }), 'ai-busy'],
    [httpError(422, { error: 'unknown-term' }), 'ai-unknown-term'],
    [httpError(502, { error: 'invalid-response' }), 'ai-unavailable'],
    [new FunctionsFetchError(new Error('offline')), 'network'],
  ])('traduce los errores de la función (%#: %s → %s)', async (error, kind) => {
    invoke.mockResolvedValue({ data: null, error });
    await expect(repository().complete('routing', null)).rejects.toMatchObject({ kind });
    expect(invoke).toHaveBeenCalledOnce();
  });

  it('rechaza una respuesta con forma inesperada', async () => {
    invoke.mockResolvedValue({ data: { translation: 1 }, error: null });
    await expect(repository().complete('routing', null)).rejects.toMatchObject({
      kind: 'ai-unavailable',
    });
  });
});
