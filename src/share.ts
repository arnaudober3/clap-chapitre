/** What is being shared: the page's absolute URL plus its display copy. */
export interface ShareTarget {
  url: string;
  title: string;
  /** Optional teaser — only the email body uses it. */
  excerpt?: string;
}

export type ShareChannel = 'facebook' | 'x' | 'whatsapp' | 'email';

/**
 * The four share destinations, in menu order. Each `href` is a plain intent URL
 * built from `ShareTarget` — no SDK, no script tag, no tracker: the menu renders
 * these as ordinary <a> elements. Single source of truth for share channel ↔
 * label ↔ intent URL.
 */
export const SHARE_CHANNELS: Array<{
  channel: ShareChannel;
  label: string;
  /** True for the three web intents, which open in a new tab. */
  external: boolean;
  href: (target: ShareTarget) => string;
}> = [
  {
    channel: 'whatsapp',
    label: 'WhatsApp',
    external: true,
    href: ({ url, title }) =>
      `https://wa.me/?text=${encodeURIComponent(`${title} — ${url}`)}`,
  },
  {
    channel: 'facebook',
    label: 'Facebook',
    external: true,
    href: ({ url }) =>
      `https://www.facebook.com/sharer/sharer.php?u=${encodeURIComponent(url)}`,
  },
  {
    channel: 'x',
    label: 'X',
    external: true,
    href: ({ url, title }) =>
      `https://x.com/intent/post?url=${encodeURIComponent(url)}&text=${encodeURIComponent(title)}`,
  },
  {
    channel: 'email',
    label: 'E-mail',
    external: false,
    href: ({ url, title, excerpt }) =>
      `mailto:?subject=${encodeURIComponent(title)}&body=${encodeURIComponent(
        excerpt ? `${excerpt}\n\n${url}` : url,
      )}`,
  },
];

/**
 * Absolute URL for an in-app path (`/article/x`, `/coups-de-coeur?mois=2026-06`).
 * Built from `window.location.origin` plus a path the caller takes from the
 * router, rather than read off `window.location.href` — which under
 * MemoryRouter would always be the test harness's own address.
 */
export function absoluteUrl(path: string): string {
  return `${window.location.origin}${path}`;
}
