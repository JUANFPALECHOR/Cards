import { Injectable, inject } from '@angular/core';
import { FunctionsFetchError, FunctionsHttpError } from '@supabase/supabase-js';
import { SessionService } from '../../../core/session/session.service';
import { AppError, AppErrorKind } from '../../../core/supabase/app-error';
import { SUPABASE } from '../../../core/supabase/supabase.client';
import { Story, StoryParams } from '../../story/domain/story';

export interface VocabularySuggestion {
  readonly translation: string;
  /** null si la IA no dio una pronunciación válida. */
  readonly pronunciation: string | null;
  readonly example: string;
  readonly note: string;
  /** Aviso sobre ambigüedad u otros significados; no se guarda. */
  readonly warning: string | null;
}

/** Códigos de error de la Edge Function `complete-vocabulary`. */
const ERROR_KINDS: Readonly<Record<string, AppErrorKind>> = {
  unauthorized: 'session',
  forbidden: 'session',
  'term-too-long': 'ai-term-too-long',
  'unknown-term': 'ai-unknown-term',
  'rate-limited': 'ai-busy',
  'provider-busy': 'ai-busy',
  'provider-credits': 'ai-credits',
  'not-configured': 'ai-config',
};

/**
 * Pide sugerencias a la Edge Function (desde aquí nunca se habla con OpenRouter ni se conoce su
 * clave). Una llamada por petición, sin reintentos, y no guarda nada.
 */
@Injectable({ providedIn: 'root' })
export class VocabularyAiRepository {
  private readonly supabase = inject(SUPABASE);
  private readonly session = inject(SessionService);

  async complete(term: string, setId: string | null): Promise<VocabularySuggestion> {
    await this.session.ensure();
    const { data, error } = await this.supabase.functions.invoke<Partial<VocabularySuggestion>>(
      'complete-vocabulary',
      { body: { term, setId } },
    );
    if (error) throw new AppError(await errorKind(error), undefined, error);

    const { translation, pronunciation, example, note, warning } = data ?? {};
    if (
      typeof translation !== 'string' ||
      typeof example !== 'string' ||
      typeof note !== 'string'
    ) {
      throw new AppError('ai-unavailable');
    }
    return {
      translation,
      pronunciation: typeof pronunciation === 'string' ? pronunciation : null,
      example,
      note,
      warning: typeof warning === 'string' ? warning : null,
    };
  }

  /** Mini-historia con las palabras elegidas (kind = story). Una llamada, sin reintentos. */
  async story(params: StoryParams): Promise<Story> {
    await this.session.ensure();
    const { data, error } = await this.supabase.functions.invoke<Partial<Story>>(
      'complete-vocabulary',
      {
        body: {
          kind: 'story',
          words: params.words.map(({ term, translation }) => ({ term, translation })),
          genre: params.genre,
          level: params.level,
          hero: params.hero,
          twist: params.twist,
        },
      },
    );
    if (error) throw new AppError(await errorKind(error), undefined, error);
    if (
      !data ||
      typeof data.title !== 'string' ||
      !Array.isArray(data.paragraphs) ||
      data.paragraphs.length === 0
    ) {
      throw new AppError('ai-unavailable');
    }
    return {
      title: data.title,
      titleEs: typeof data.titleEs === 'string' ? data.titleEs : '',
      emoji: typeof data.emoji === 'string' ? data.emoji : '📖',
      paragraphs: data.paragraphs,
      questions: Array.isArray(data.questions) ? data.questions : [],
    };
  }

  /** Truco para recordar (mnemotecnia) de una palabra ya guardada. Tampoco guarda nada. */
  async mnemonic(term: string, translation: string, setId: string | null): Promise<string> {
    await this.session.ensure();
    const { data, error } = await this.supabase.functions.invoke<{ mnemonic?: unknown }>(
      'complete-vocabulary',
      { body: { term, translation, setId, kind: 'mnemonic' } },
    );
    if (error) throw new AppError(await errorKind(error), undefined, error);
    if (typeof data?.mnemonic !== 'string' || !data.mnemonic) throw new AppError('ai-unavailable');
    return data.mnemonic;
  }
}

async function errorKind(error: unknown): Promise<AppErrorKind> {
  if (error instanceof FunctionsFetchError) return 'network';
  if (!(error instanceof FunctionsHttpError)) return 'ai-unavailable';
  const response = error.context as Response;
  const body = (await response
    .clone()
    .json()
    .catch(() => null)) as { error?: unknown; code?: unknown } | null;
  if (typeof body?.error === 'string') return ERROR_KINDS[body.error] ?? 'ai-unavailable';
  if (response.status === 401) return 'session';
  // 404 de la plataforma: la función todavía no está desplegada.
  return response.status === 404 ? 'ai-config' : 'ai-unavailable';
}
