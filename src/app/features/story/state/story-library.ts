import { Injectable, inject, signal } from '@angular/core';
import { StoryRepository } from '../data/story.repository';
import { SavedStory, Story, StoryParams } from '../domain/story';

/** Historias que se muestran (las más recientes). */
const SHOWN = 12;

/** Tus historias guardadas en la base de datos: releerlas o repetir el reto no gasta IA. */
@Injectable({ providedIn: 'root' })
export class StoryLibrary {
  private readonly repository = inject(StoryRepository);
  readonly stories = signal<readonly SavedStory[]>([]);

  async load(): Promise<void> {
    this.stories.set(await this.repository.list(SHOWN));
  }

  async add(params: StoryParams, story: Story): Promise<SavedStory> {
    const saved = await this.repository.add(params, story);
    this.stories.update((list) => [saved, ...list].slice(0, SHOWN));
    return saved;
  }

  async remove(id: string): Promise<void> {
    await this.repository.remove(id);
    this.stories.update((list) => list.filter((story) => story.id !== id));
  }
}
