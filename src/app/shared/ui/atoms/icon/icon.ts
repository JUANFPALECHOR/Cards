import { ChangeDetectionStrategy, Component, booleanAttribute, input } from '@angular/core';

export type IconName =
  | 'stack'
  | 'repeat'
  | 'chart'
  | 'sun'
  | 'moon'
  | 'search'
  | 'close'
  | 'plus'
  | 'check'
  | 'alert'
  | 'info'
  | 'edit'
  | 'trash'
  | 'arrow-left'
  | 'cards'
  | 'quiz'
  | 'flame'
  | 'target'
  | 'clock'
  | 'book'
  | 'logout'
  | 'mail'
  | 'volume'
  | 'stop'
  | 'calendar'
  | 'chevron-down'
  | 'chevron-left'
  | 'chevron-right'
  | 'brain'
  | 'languages'
  | 'bulb'
  | 'check-circle'
  | 'more-vertical'
  | 'play'
  | 'wave'
  | 'star'
  | 'bolt'
  | 'sparkles'
  | 'lock'
  | 'eye'
  | 'eye-off'
  | 'login'
  | 'user-plus'
  | 'home'
  | 'rocket'
  | 'smile'
  | 'ghost'
  | 'compass'
  | 'wand'
  | 'heart'
  | 'mask'
  | 'trophy'
  | 'puzzle'
  | 'shuffle'
  | 'feather'
  | 'twist'
  | 'music'
  | 'pause'
  | 'link'
  | 'cloud'
  | 'gallows'
  | 'user'
  | 'dice'
  | 'book-open';

/**
 * Iconos SVG inline (trazo de 24px, sin dependencias). Decorativos por defecto:
 * el control que los contiene debe aportar el nombre accesible.
 */
@Component({
  selector: 'app-icon',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    'aria-hidden': 'true',
    '[style.width.px]': 'size()',
    '[style.height.px]': 'size()',
  },
  styles: `
    :host {
      display: inline-flex;
      flex-shrink: 0;
    }
    svg {
      width: 100%;
      height: 100%;
    }
  `,
  template: `
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      stroke-width="2"
      stroke-linecap="round"
      stroke-linejoin="round"
      focusable="false"
      [attr.fill]="filled() ? 'currentColor' : 'none'"
    >
      @switch (name()) {
        @case ('lock') {
          <rect x="5" y="10" width="14" height="11" rx="2" />
          <path d="M8 10V7a4 4 0 0 1 8 0v3M12 15v2" />
        }
        @case ('eye') {
          <path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7-10-7-10-7Z" />
          <circle cx="12" cy="12" r="3" />
        }
        @case ('eye-off') {
          <path
            d="m3 3 18 18M10.6 5.1 12 5c6.5 0 10 7 10 7a18 18 0 0 1-3.2 4M6.3 6.3A18 18 0 0 0 2 12s3.5 7 10 7a11 11 0 0 0 5.7-1.7M9.9 9.9a3 3 0 0 0 4.2 4.2"
          />
        }
        @case ('login') {
          <path d="M10 4h8a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2h-8M3 12h11m-4-4 4 4-4 4" />
        }
        @case ('user-plus') {
          <circle cx="9" cy="7" r="4" />
          <path d="M2 21v-2a6 6 0 0 1 6-6h2a6 6 0 0 1 6 6v2H2ZM19 7v6M16 10h6" />
        }
        @case ('user') {
          <circle cx="12" cy="7.5" r="4" />
          <path d="M4.5 21v-1.5a6 6 0 0 1 6-6h3a6 6 0 0 1 6 6V21z" />
        }
        @case ('book-open') {
          <path
            d="M12 6.5C10 4.8 6.5 4.5 2.5 5v13.5c4-.5 7.500 0 9.500 1.500 2-1.500 5.500-2 9.500-1.500V5c-4-.5-7.500-.2-9.500 1.500zM12 6.500V20"
          />
        }
        @case ('dice') {
          <path d="M12 2.5 20.5 7v10L12 21.5 3.5 17V7zM3.5 7l8.5 4.5L20.5 7M12 11.5v10" />
          <path d="M12 7h.01M7 12.5h.01M8.8 16.5h.01M17 12.5h.01M15.2 16.5h.01" />
        }
        @case ('home') {
          <path d="M3 10.5 12 3l9 7.5" />
          <path d="M5 9v10a2 2 0 0 0 2 2h3v-6h4v6h3a2 2 0 0 0 2-2V9" />
        }
        @case ('stack') {
          <rect x="3" y="8" width="13" height="13" rx="3" />
          <path d="M8 4h9a3 3 0 0 1 3 3v9" />
        }
        @case ('repeat') {
          <path d="M20 12a8 8 0 0 1-14 5.3" />
          <path d="M4 12a8 8 0 0 1 14-5.3" />
          <path d="M18 3v4h-4" />
          <path d="M6 21v-4h4" />
        }
        @case ('chart') {
          <path d="M5 20v-6" />
          <path d="M12 20V5" />
          <path d="M19 20v-10" />
        }
        @case ('sun') {
          <circle cx="12" cy="12" r="4" />
          <path
            d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"
          />
        }
        @case ('moon') {
          <path d="M20.5 14.1A8.5 8.5 0 1 1 9.9 3.5a6.6 6.6 0 0 0 10.6 10.6z" />
        }
        @case ('search') {
          <circle cx="11" cy="11" r="7" />
          <path d="M20 20l-3.9-3.9" />
        }
        @case ('close') {
          <path d="M18 6L6 18M6 6l12 12" />
        }
        @case ('plus') {
          <path d="M12 5v14M5 12h14" />
        }
        @case ('check') {
          <path d="M5 12.5l4.5 4.5L19 7.5" />
        }
        @case ('alert') {
          <circle cx="12" cy="12" r="9" />
          <path d="M12 7.5v5.5M12 16.5h.01" />
        }
        @case ('info') {
          <circle cx="12" cy="12" r="9" />
          <path d="M12 11v5.5M12 7.5h.01" />
        }
        @case ('edit') {
          <path d="M4 20h4L19 9a2.8 2.8 0 0 0-4-4L4 16v4z" />
          <path d="M13.5 6.5l4 4" />
        }
        @case ('trash') {
          <path d="M4 7h16" />
          <path d="M10 11v6M14 11v6" />
          <path d="M6 7l1 12a2 2 0 0 0 2 2h6a2 2 0 0 0 2-2l1-12" />
          <path d="M9 7V4h6v3" />
        }
        @case ('arrow-left') {
          <path d="M19 12H5" />
          <path d="M11 18l-6-6 6-6" />
        }
        @case ('cards') {
          <rect x="8" y="3" width="13" height="15" rx="2.5" />
          <path d="M4 7.5V18a3 3 0 0 0 3 3h9" />
        }
        @case ('quiz') {
          <path d="M3.5 6.5L5 8l3-3" />
          <path d="M3.5 13.5L5 15l3-3" />
          <path d="M12 6.5h8.5M12 13.5h8.5M4 20h16.5" />
        }
        @case ('flame') {
          <path
            d="M12 22c4 0 7-2.7 7-6.8 0-3.6-2.5-6-4.5-8.2-.4 2-1.5 3.3-3 3.8C12 7.5 10.5 4.5 8 2.5 8 6.5 5 9 5 15.2 5 19.3 8 22 12 22z"
          />
        }
        @case ('target') {
          <circle cx="12" cy="12" r="9" />
          <circle cx="12" cy="12" r="5" />
          <circle cx="12" cy="12" r="1" />
        }
        @case ('clock') {
          <circle cx="12" cy="12" r="9" />
          <path d="M12 7v5l3 2" />
        }
        @case ('book') {
          <path d="M4 19V5a2 2 0 0 1 2-2h14v14H6a2 2 0 0 0-2 2z" />
          <path d="M4 19a2 2 0 0 0 2 2h14" />
        }
        @case ('logout') {
          <path d="M9 21H6a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h3" />
          <path d="M16 17l5-5-5-5" />
          <path d="M21 12H9" />
        }
        @case ('mail') {
          <rect x="3" y="5" width="18" height="14" rx="3" />
          <path d="M4 7l8 6 8-6" />
        }
        @case ('volume') {
          <path d="M4 9.5v5h3.5L12 19V5L7.5 9.5H4z" />
          <path d="M15.5 9a4.2 4.2 0 0 1 0 6" />
          <path d="M18.5 6.5a8 8 0 0 1 0 11" />
        }
        @case ('stop') {
          <rect x="7" y="7" width="10" height="10" rx="2" />
        }
        @case ('calendar') {
          <rect x="3" y="5" width="18" height="16" rx="2" />
          <path d="M16 3v4M8 3v4M3 11h18M8 16l2 2 4-4" />
        }
        @case ('chevron-down') {
          <path d="m6 9 6 6 6-6" />
        }
        @case ('chevron-left') {
          <path d="m15 6-6 6 6 6" />
        }
        @case ('chevron-right') {
          <path d="m9 6 6 6-6 6" />
        }
        @case ('brain') {
          <path
            d="M12 5a3 3 0 0 0-5.8-1A4 4 0 0 0 3 10a4 4 0 0 0 1 7.5A4 4 0 0 0 12 19V5Zm0 0a3 3 0 0 1 5.8-1A4 4 0 0 1 21 10a4 4 0 0 1-1 7.5A4 4 0 0 1 12 19"
          />
          <path d="M7 8a3 3 0 0 1 1 5M5 17a3 3 0 0 0 3-3M17 8a3 3 0 0 0-1 5M19 17a3 3 0 0 1-3-3" />
        }
        @case ('languages') {
          <rect x="2" y="4" width="20" height="16" rx="2" />
          <path d="m5 16 3-8 3 8M6 13h4M19 10a3 3 0 1 0 0 5" />
        }
        @case ('bulb') {
          <path d="M9 18h6M9 21h6M8.5 15.5a7 7 0 1 1 7 0L15 18H9l-.5-2.5ZM12 17v-5m-2-2 2 2 2-2" />
        }
        @case ('check-circle') {
          <circle cx="12" cy="12" r="9" />
          <path d="m7.5 12 3 3 6-6" />
        }
        @case ('more-vertical') {
          <circle cx="12" cy="5" r="1" />
          <circle cx="12" cy="12" r="1" />
          <circle cx="12" cy="19" r="1" />
        }
        @case ('play') {
          <path d="m7 3 14 9-14 9z" />
        }
        @case ('wave') {
          <path d="M3 12c2.5-4.5 5.5-4.5 8 0s5.5 4.5 8 0" />
        }
        @case ('star') {
          <path d="M12 3.5l2.6 5.3 5.9.9-4.3 4.1 1 5.8-5.2-2.8-5.2 2.8 1-5.8-4.3-4.1 5.9-.9z" />
        }
        @case ('bolt') {
          <path d="M13 2.5 4.5 13.5h7l-1 8 8.5-11h-7z" />
        }
        @case ('sparkles') {
          <path d="M11 4l1.8 4.7 4.7 1.8-4.7 1.8L11 17l-1.8-4.7-4.7-1.8 4.7-1.8z" />
          <path d="M18.5 15v5M16 17.5h5" />
        }
        @case ('rocket') {
          <path d="M5 15c-1.5 1.3-2 5-2 5s3.7-.5 5-2c.7-.8.7-2.1-.1-2.9a2.2 2.2 0 0 0-2.9-.1Z" />
          <path
            d="m12 15-3-3a22 22 0 0 1 2-4A12.9 12.9 0 0 1 22 2c0 2.7-.8 7.5-6 11a22.4 22.4 0 0 1-4 2Z"
          />
          <path d="M9 12H4s.6-3 2-4c1.6-1.1 5 0 5 0M12 15v5s3-.6 4-2c1.1-1.6 0-5 0-5" />
        }
        @case ('smile') {
          <circle cx="12" cy="12" r="9" />
          <path d="M8 14s1.5 2.5 4 2.5 4-2.5 4-2.5M9 9h.01M15 9h.01" />
        }
        @case ('ghost') {
          <path d="M5 21V10a7 7 0 0 1 14 0v11l-2.3-2-2.4 2-2.3-2-2.3 2-2.4-2L5 21Z" />
          <path d="M9.5 10h.01M14.5 10h.01" />
        }
        @case ('compass') {
          <circle cx="12" cy="12" r="9" />
          <path d="m15.5 8.5-2.1 4.9-4.9 2.1 2.1-4.9 4.9-2.1Z" />
        }
        @case ('wand') {
          <path
            d="m3 21 12-12M14 4V2M14 10V8M18 6h2M8 6h2M16.5 3.5 18 2M11.5 8.5 10 10M16.5 8.5 18 10"
          />
        }
        @case ('heart') {
          <path
            d="M12 20s-7.5-4.6-9.2-9.3C1.7 7.5 4 4.5 7.2 4.5c2 0 3.4 1.1 4.8 2.9 1.4-1.8 2.8-2.9 4.8-2.9 3.2 0 5.5 3 4.4 6.2C19.5 15.4 12 20 12 20Z"
          />
        }
        @case ('mask') {
          <path d="M3 5c3 1.3 6 1.3 9 0 3 1.3 6 1.3 9 0v6a9 9 0 0 1-18 0V5Z" />
          <path
            d="M7.5 10.5c.8-.7 2.2-.7 3 0M13.5 10.5c.8-.7 2.2-.7 3 0M9 15.5c1.8 1.3 4.2 1.3 6 0"
          />
        }
        @case ('trophy') {
          <path d="M8 21h8M12 17v4M7 4h10v5a5 5 0 0 1-10 0V4Z" />
          <path d="M17 5h3v2a3 3 0 0 1-3 3M7 5H4v2a3 3 0 0 0 3 3" />
        }
        @case ('puzzle') {
          <path
            d="M10 3.5a2 2 0 1 1 4 0V5h4a1 1 0 0 1 1 1v4h-1.5a2 2 0 1 0 0 4H19v4a1 1 0 0 1-1 1h-4v-1.5a2 2 0 1 0-4 0V19H6a1 1 0 0 1-1-1v-4h1.5a2 2 0 1 0 0-4H5V6a1 1 0 0 1 1-1h4V3.5Z"
          />
        }
        @case ('shuffle') {
          <path
            d="M3 6h3.5c4.5 0 5.5 12 10 12H21M3 18h3.5c1.8 0 3-1.9 4-4.2M13.5 10.2c1-2.3 2.2-4.2 4-4.2H21"
          />
          <path d="m18 3 3 3-3 3M18 15l3 3-3 3" />
        }
        @case ('feather') {
          <path d="M20 4c-6 0-12 4-13.5 13.5L5 20M6.5 17.5H14C18 15 20 10 20 4Z" />
          <path d="M9 14h7" />
        }
        @case ('music') {
          <path d="M9 18V5l11-2v13" />
          <circle cx="6" cy="18" r="3" />
          <circle cx="17" cy="16" r="3" />
        }
        @case ('cloud') {
          <path d="M7 18a4 4 0 0 1-.6-7.96A6 6 0 0 1 18 9a4.5 4.5 0 0 1-.5 9H7z" />
        }
        @case ('gallows') {
          <path d="M4 21h10M7 21V3h9v3M7 7l4-4" />
          <circle cx="16" cy="9" r="2.2" />
          <path d="M16 11.2V15" />
        }
        @case ('pause') {
          <rect x="6" y="5" width="4" height="14" rx="1" />
          <rect x="14" y="5" width="4" height="14" rx="1" />
        }
        @case ('link') {
          <path d="M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1" />
          <path d="M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1" />
        }
        @case ('twist') {
          <path d="M12 12a2 2 0 1 1 2 2 4 4 0 1 1-4-4 6 6 0 1 1-6 6" />
        }
      }
    </svg>
  `,
})
export class Icon {
  readonly name = input.required<IconName>();
  readonly size = input(20);
  /** Relleno sólido (p. ej. estrellas obtenidas o vidas). */
  readonly filled = input(false, { transform: booleanAttribute });
}
