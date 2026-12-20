import { ChangeDetectionStrategy, Component, computed, inject, input, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { ToastService } from '../../../../core/feedback/toast.service';
import { toAppError } from '../../../../core/supabase/app-error';
import { Button } from '../../../../shared/ui/atoms/button/button';
import { Icon } from '../../../../shared/ui/atoms/icon/icon';
import { Skeleton } from '../../../../shared/ui/atoms/skeleton/skeleton';
import { EmptyState } from '../../../../shared/ui/molecules/empty-state/empty-state';
import { formatDate } from '../../../../shared/utils/dates';
import { PlanningStore } from '../../../planning/state/planning.store';
import { LearningRepository, WordEntry } from '../../../spaced-repetition/data/learning.repository';
import { LearningRecorder } from '../../../spaced-repetition/state/learning-recorder';
import { VocabularyAiRepository } from '../../../vocabulary/data/vocabulary-ai.repository';
import { ClozeResult, StoryCloze } from '../../components/story-cloze/story-cloze';
import { StoryQuiz } from '../../components/story-quiz/story-quiz';
import { StoryReader } from '../../components/story-reader/story-reader';
import { StoryResult } from '../../components/story-result/story-result';
import { StorySetup } from '../../components/story-setup/story-setup';
import { StoryWriting } from '../../components/story-writing/story-writing';
import {
  GENRES,
  STORY_MIN_WORDS,
  SavedStory,
  Story,
  StoryParams,
  starsFor,
  storyPoints,
  usedWords,
} from '../../domain/story';
import { StoryLibrary } from '../../state/story-library';

type PageStatus = 'loading' | 'ready' | 'error';
type Phase = 'setup' | 'writing' | 'read' | 'cloze' | 'quiz' | 'result';

/**
 * Historia con tus palabras: eliges palabras y género, la IA escribe una mini-historia que las
 * usa, la lees (con audio y traducción) y luego juegas a devolver cada palabra a su sitio.
 * Las historias se guardan en este navegador para releerlas sin gastar IA.
 */
@Component({
  selector: 'app-story-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    RouterLink,
    Button,
    Icon,
    Skeleton,
    EmptyState,
    StorySetup,
    StoryWriting,
    StoryReader,
    StoryCloze,
    StoryQuiz,
    StoryResult,
  ],
  templateUrl: './story-page.html',
  styleUrl: './story-page.scss',
  host: { '[class.is-wide]': "phase() === 'setup'" },
})
export class StoryPage {
  /** ?plan=1: empieza con las palabras del plan de hoy. */
  readonly plan = input<string | undefined>(undefined);

  private readonly learning = inject(LearningRepository);
  private readonly recorder = inject(LearningRecorder);
  private readonly ai = inject(VocabularyAiRepository);
  private readonly planning = inject(PlanningStore);
  private readonly toast = inject(ToastService);
  protected readonly library = inject(StoryLibrary);

  protected readonly status = signal<PageStatus>('loading');
  protected readonly loadError = signal<string | null>(null);
  protected readonly words = signal<readonly WordEntry[]>([]);
  protected readonly phase = signal<Phase>('setup');
  protected readonly aiError = signal<string | null>(null);
  protected readonly current = signal<SavedStory | null>(null);
  protected readonly pending = signal<StoryParams | null>(null);
  protected readonly cloze = signal<ClozeResult | null>(null);
  protected readonly quizRight = signal(0);
  protected readonly minWords = STORY_MIN_WORDS;

  protected readonly preselected = computed(() => (this.plan() ? this.planning.planIds() : []));
  protected readonly genre = computed(() => {
    const id = this.current()?.params.genre ?? this.pending()?.genre;
    return GENRES.find((genre) => genre.id === id) ?? GENRES[0];
  });
  protected readonly story = computed((): Story | null => this.current()?.story ?? null);
  protected readonly storyWords = computed(() => this.current()?.params.words ?? []);
  protected readonly stars = computed(() => {
    const cloze = this.cloze();
    const first = cloze?.results.filter((result) => result.firstTry).length ?? 0;
    return starsFor(
      first,
      cloze?.results.length ?? 0,
      this.quizRight(),
      this.story()?.questions.length ?? 0,
    );
  });
  protected readonly points = computed(() => {
    const cloze = this.cloze();
    if (!cloze) return 0;
    const first = cloze.results.filter((result) => result.firstTry).length;
    return storyPoints(first, cloze.results.length, this.quizRight(), cloze.bestCombo);
  });

  constructor() {
    void this.load();
  }

  protected async removeStory(id: string): Promise<void> {
    try {
      await this.library.remove(id);
    } catch (error) {
      this.toast.error(toAppError(error).message);
    }
  }

  protected reload(): void {
    void this.load();
  }

  protected dateLabel(saved: SavedStory): string {
    return formatDate(saved.createdAt);
  }

  protected genreOf(saved: SavedStory) {
    return GENRES.find((genre) => genre.id === saved.params.genre) ?? GENRES[0];
  }

  protected async create(params: StoryParams): Promise<void> {
    this.pending.set(params);
    this.aiError.set(null);
    this.phase.set('writing');
    scrollTop();
    try {
      const story = await this.ai.story(params);
      if (usedWords(story, params.words).length === 0) throw new Error('Historia sin palabras.');
      this.open(await this.library.add(params, story));
    } catch (error) {
      this.aiError.set(toAppError(error).message);
      this.phase.set('setup');
    }
  }

  protected open(saved: SavedStory): void {
    this.current.set(saved);
    this.cloze.set(null);
    this.quizRight.set(0);
    this.phase.set('read');
    scrollTop();
  }

  protected startCloze(): void {
    this.phase.set('cloze');
    scrollTop();
  }

  protected onCloze(result: ClozeResult): void {
    this.cloze.set(result);
    // Cada palabra del reto cuenta como práctica: a la primera = «La sabía», si no = «No la sabía».
    for (const { word, firstTry } of result.results) {
      this.recorder
        .record({
          itemId: word.itemId,
          grade: firstTry ? 'good' : 'again',
          kind: 'multiple_choice',
          direction: 'es_en',
          source: 'quiz',
          mode: 'practice',
        })
        .catch(() => undefined);
    }
    const hasQuiz = (this.story()?.questions.length ?? 0) > 0;
    this.phase.set(hasQuiz ? 'quiz' : 'result');
    scrollTop();
  }

  protected onQuiz(right: number): void {
    this.quizRight.set(right);
    this.phase.set('result');
    scrollTop();
  }

  protected backToSetup(): void {
    this.current.set(null);
    this.phase.set('setup');
    scrollTop();
  }

  protected retry(): void {
    this.cloze.set(null);
    this.quizRight.set(0);
    this.startCloze();
  }

  private async load(): Promise<void> {
    this.status.set('loading');
    this.loadError.set(null);
    try {
      const [words] = await Promise.all([this.learning.getWords(), this.library.load()]);
      words.forEach((word) => this.recorder.remember(word.itemId, word.state));
      this.words.set(words);
      this.status.set('ready');
    } catch (error) {
      this.loadError.set(toAppError(error).message);
      this.status.set('error');
    }
  }
}

function scrollTop(): void {
  if (typeof window !== 'undefined') window.scrollTo({ top: 0, behavior: 'smooth' });
}
