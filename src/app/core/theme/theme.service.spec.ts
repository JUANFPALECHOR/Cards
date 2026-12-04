import { TestBed } from '@angular/core/testing';
import { signal } from '@angular/core';
import { UserSettingsStore } from '../settings/user-settings.store';
import { ThemeService } from './theme.service';

describe('ThemeService', () => {
  const theme = signal<'light' | 'dark' | null>(null);
  const loaded = signal(true);
  const update = vi.fn().mockResolvedValue(undefined);

  beforeEach(() => {
    theme.set(null);
    update.mockClear();
    TestBed.configureTestingModule({
      providers: [{ provide: UserSettingsStore, useValue: { theme, loaded, update } }],
    });
  });

  it('usa el tema guardado en la cuenta', () => {
    theme.set('dark');
    const service = TestBed.inject(ThemeService);
    TestBed.tick();
    expect(service.theme()).toBe('dark');
    expect(document.documentElement.getAttribute('data-theme')).toBe('dark');
  });

  it('al cambiarlo lo guarda en la cuenta, no en el navegador', () => {
    const service = TestBed.inject(ThemeService);
    service.setTheme('dark');
    expect(service.theme()).toBe('dark');
    expect(update).toHaveBeenCalledWith({ theme: 'dark' });
    service.toggle();
    expect(service.theme()).toBe('light');
    expect(update).toHaveBeenLastCalledWith({ theme: 'light' });
  });
});
