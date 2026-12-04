import { Injectable, computed, inject, signal } from '@angular/core';
import { AuthService } from '../../../core/auth/auth.service';
import { readPref, writePref } from '../../../shared/utils/local-prefs';
import { SavedStory, Story, StoryParams } from '../domain/story';

const KEY = 'stories';
/** Historias que se conservan (las más recientes). */
const MAX_SAVED = 12;

/** Tus historias en este navegador: releerlas o repetir el reto no gasta IA. */
@Injectable({ providedIn: 'root' })
export class StoryLibrary {
  private readonly auth = inject(AuthService);
  private readonly version = signal(0);

  readonly stories = computed((): readonly SavedStory[] => {
    this.version();
    const userId = this.auth.userId();
    return userId ? readPref<SavedStory[]>(`${KEY}:${userId}`, []) : [];
  });

  add(params: StoryParams, story: Story): SavedStory {
    const saved: SavedStory = {
      id: crypto.randomUUID(),
      createdAt: new Date().toISOString(),
      params,
      story,
    };
    this.write([saved, ...this.stories()].slice(0, MAX_SAVED));
    return saved;
  }

  remove(id: string): void {
    this.write(this.stories().filter((story) => story.id !== id));
  }

  private write(stories: readonly SavedStory[]): void {
    const userId = this.auth.userId();
    if (!userId) return;
    writePref(`${KEY}:${userId}`, stories);
    this.version.update((value) => value + 1);
  }
}
