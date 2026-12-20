import { Routes } from '@angular/router';
import { authGuard, guestGuard } from './core/auth/auth.guard';

const pageTitle = (title: string): string => `${title} · English Learning`;

/**
 * Catálogo visual del sistema de diseño: solo en desarrollo.
 * `ngDevMode` es una constante que el compilador reemplaza por `false` en producción,
 * así que la ruta y su chunk se eliminan del build final.
 */
const devRoutes: Routes =
  typeof ngDevMode !== 'undefined' && ngDevMode
    ? [
        {
          path: 'design-system',
          title: pageTitle('Sistema de diseño'),
          loadComponent: () =>
            import('./dev/design-system-page/design-system-page').then((m) => m.DesignSystemPage),
        },
      ]
    : [];

export const routes: Routes = [
  { path: '', pathMatch: 'full', redirectTo: 'inicio' },
  {
    path: 'login',
    title: pageTitle('Iniciar sesión'),
    canActivate: [guestGuard],
    data: { mode: 'login' },
    loadComponent: () =>
      import('./features/auth/pages/auth-page/auth-page').then((m) => m.AuthPage),
  },
  {
    path: 'registro',
    title: pageTitle('Crear cuenta'),
    canActivate: [guestGuard],
    data: { mode: 'register' },
    loadComponent: () =>
      import('./features/auth/pages/auth-page/auth-page').then((m) => m.AuthPage),
  },
  {
    path: '',
    canActivate: [authGuard],
    children: [
      {
        path: 'inicio',
        title: pageTitle('Inicio'),
        loadComponent: () =>
          import('./features/home/pages/home-page/home-page').then((m) => m.HomePage),
      },
      {
        path: 'estudiar',
        title: pageTitle('Estudiar'),
        loadComponent: () =>
          import('./features/study-hub/pages/study-hub-page/study-hub-page').then(
            (m) => m.StudyHubPage,
          ),
      },
      // Flashcards y cuestionario con todo el vocabulario: mismas páginas, conjunto virtual «todo».
      {
        path: 'estudiar/flashcards',
        title: pageTitle('Flashcards'),
        data: { setId: 'todo' },
        loadComponent: () =>
          import('./features/flashcards/pages/flashcards-page/flashcards-page').then(
            (m) => m.FlashcardsPage,
          ),
      },
      {
        path: 'estudiar/cuestionario',
        title: pageTitle('Cuestionario'),
        data: { setId: 'todo' },
        loadComponent: () =>
          import('./features/quizzes/pages/quiz-page/quiz-page').then((m) => m.QuizPage),
      },
      {
        path: 'estudiar/emparejar',
        title: pageTitle('Emparejar'),
        loadComponent: () =>
          import('./features/match-game/pages/match-page/match-page').then((m) => m.MatchPage),
      },
      {
        path: 'estudiar/ahorcado',
        title: pageTitle('Ahorcado'),
        loadComponent: () =>
          import('./features/games/pages/hangman-page/hangman-page').then((m) => m.HangmanPage),
      },
      {
        path: 'estudiar/lluvia',
        title: pageTitle('Lluvia de palabras'),
        loadComponent: () =>
          import('./features/games/pages/word-rain-page/word-rain-page').then(
            (m) => m.WordRainPage,
          ),
      },
      {
        path: 'estudiar/verdadero-falso',
        title: pageTitle('Verdadero o falso'),
        loadComponent: () =>
          import('./features/games/pages/true-false-page/true-false-page').then(
            (m) => m.TrueFalsePage,
          ),
      },
      {
        path: 'bandeja',
        title: pageTitle('Bandeja'),
        loadComponent: () =>
          import('./features/planning/pages/inbox-page/inbox-page').then((m) => m.InboxPage),
      },
      {
        path: 'estudiar/historia',
        title: pageTitle('Historia con tus palabras'),
        loadComponent: () =>
          import('./features/story/pages/story-page/story-page').then((m) => m.StoryPage),
      },
      {
        path: 'estudiar/musica',
        title: pageTitle('Música con letra'),
        loadComponent: () =>
          import('./features/music/pages/music-page/music-page').then((m) => m.MusicPage),
      },
      {
        path: 'sets',
        title: pageTitle('Mis palabras'),
        loadComponent: () =>
          import('./features/study-sets/pages/study-sets-page/study-sets-page').then(
            (m) => m.StudySetsPage,
          ),
      },
      // El título real (nombre del conjunto) lo fija cada página al cargar los datos.
      {
        path: 'sets/:setId',
        title: pageTitle('Conjunto'),
        loadComponent: () =>
          import('./features/study-sets/pages/study-set-detail-page/study-set-detail-page').then(
            (m) => m.StudySetDetailPage,
          ),
      },
      {
        path: 'sets/:setId/flashcards',
        title: pageTitle('Flashcards'),
        loadComponent: () =>
          import('./features/flashcards/pages/flashcards-page/flashcards-page').then(
            (m) => m.FlashcardsPage,
          ),
      },
      {
        path: 'sets/:setId/quiz',
        title: pageTitle('Cuestionario'),
        loadComponent: () =>
          import('./features/quizzes/pages/quiz-page/quiz-page').then((m) => m.QuizPage),
      },
      {
        path: 'review',
        title: pageTitle('Repasar'),
        loadComponent: () =>
          import('./features/spaced-repetition/pages/review-page/review-page').then(
            (m) => m.ReviewPage,
          ),
      },
      {
        path: 'progress',
        title: pageTitle('Progreso'),
        loadComponent: () =>
          import('./features/progress/pages/progress-page/progress-page').then(
            (m) => m.ProgressPage,
          ),
      },
      {
        path: 'progress/words',
        title: pageTitle('Avance por palabra'),
        loadComponent: () =>
          import('./features/progress/pages/word-progress-page/word-progress-page').then(
            (m) => m.WordProgressPage,
          ),
      },
      // Enlaces antiguos.
      { path: 'match', redirectTo: 'estudiar/emparejar' },
    ],
  },
  ...devRoutes,
  {
    path: '**',
    title: pageTitle('Página no encontrada'),
    loadComponent: () => import('./features/not-found/not-found-page').then((m) => m.NotFoundPage),
  },
];
