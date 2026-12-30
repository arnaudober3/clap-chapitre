/**
 * The bilan → e-mail pipeline: an edition built from a bilan row and its avis,
 * then rendered as standalone HTML.
 *
 * This duplicates, rather than imports, the wording and the shape that
 * `src/newsletter.ts` and `MailPreview.tsx` encode on the client: `functions/_lib`
 * stays independent of `src/`. The rendering cannot be shared either — e-mail
 * clients read no external stylesheet, so every rule here is inline.
 */
import { hmacSha256Hex } from './crypto';
import type { Breve, Medium, SectionKind } from '../../shared/content';

/** How many coups de cœur the e-mail carries — a teaser, not the whole bilan. */
export const HIGHLIGHTS_IN_EMAIL = 2;

const MEDIUM_LABEL: Record<Medium, string> = {
  film: 'Film',
  serie: 'Série',
  livre: 'Livre',
  doc: 'Documentaire',
};

export interface EmailHighlight {
  id: string;
  /** 'Film', 'Série'… */
  medium: string;
  title: string;
  hook: string;
  coverUrl: string;
}

/** A brève, as the second sheet prints it. */
export interface EmailBreve {
  medium: string;
  title: string;
  body: string;
  coverUrl: string;
}

export interface EmailEdition {
  /** The subject the editor typed: also the e-mail's heading. */
  subject: string;
  mood: string;
  highlights: EmailHighlight[];
  /** The label of the button, which counts the whole selection. */
  cta: string;
  /** None: the e-mail stops at its first sheet. */
  breves: EmailBreve[];
  design: MonthDesign;
  /** Where the design's images are served, without a trailing slash. */
  imagesUrl: string;
}

/** Each month's background, and the bottom edge of the sheets laid on it. */
const MONTH_COLORS: ReadonlyArray<{ background: string; edge: string }> = [
  { background: '#e4eaec', edge: '#d4d5d4' },
  { background: '#ebe6ec', edge: '#dad2d4' },
  { background: '#e6ece8', edge: '#d6d7d0' },
  { background: '#ebeede', edge: '#dad9c7' },
  { background: '#e4edda', edge: '#d4d8c4' },
  { background: '#edf0d3', edge: '#dcdabe' },
  { background: '#f7eed4', edge: '#e5d9bf' },
  { background: '#f7e7cf', edge: '#e5d3ba' },
  { background: '#f3e6c9', edge: '#e1d2b5' },
  { background: '#f4dfcd', edge: '#e2ccb9' },
  { background: '#ebe1d8', edge: '#dacdc2' },
  { background: '#e2e7e4', edge: '#d3d3cd' },
];

/** What a month's e-mail wears. The images are files of `public/courrier/`. */
export interface MonthDesign {
  background: string;
  edge: string;
  paysage: string;
  rabat: string;
  timbre: string;
}

/** Whether Easter Sunday falls in March — the Gregorian computus. */
function easterInMarch(year: number): boolean {
  const a = year % 19;
  const b = Math.floor(year / 100);
  const c = year % 100;
  const d = (19 * a + b - Math.floor(b / 4) - Math.floor((b - Math.floor((b + 8) / 25) + 1) / 3) + 15) % 30;
  const e = (32 + 2 * (b % 4) + 2 * Math.floor(c / 4) - d - (c % 4)) % 7;
  const f = Math.floor((a + 11 * d + 22 * e) / 451);
  return Math.floor((d + e - 7 * f + 114) / 31) === 3;
}

/**
 * The design of the month an edition covers. The Easter eggs of `timbre-04` go to
 * March when Easter does, and April then takes the spare stamp. `src/newsletter.ts`
 * has the same rule.
 */
export function monthDesign(year: number, month: number): MonthDesign {
  const number = String(month).padStart(2, '0');
  let stamp = number;
  if ((month === 3 || month === 4) && easterInMarch(year)) stamp = month === 3 ? '04' : 'livre';
  return {
    ...MONTH_COLORS[month - 1],
    paysage: `paysage-${number}.png`,
    rabat: `rabat-${number}.png`,
    timbre: `timbre-${stamp}.png`,
  };
}

type Row = Record<string, unknown>;

function text(value: unknown): string {
  return typeof value === 'string' ? value : '';
}

/** The month's e-mail, from its row, its avis and its brèves, in editorial order. */
export function buildEdition(
  bilan: Row,
  avis: Row[],
  breves: Breve[],
  siteOrigin: string,
  subject: string,
): EmailEdition {
  const coverUrl = (cover: string) => (cover ? `${siteOrigin}/api/media/${cover}` : '');
  return {
    subject,
    mood: text(bilan.mood),
    cta:
      avis.length > HIGHLIGHTS_IN_EMAIL
        ? `Voir les ${avis.length} coups de cœur`
        : 'Voir sur le site',
    highlights: avis.slice(0, HIGHLIGHTS_IN_EMAIL).map((row) => {
      const medium = text(row.medium) as Medium;
      return {
        id: text(row.id),
        medium: MEDIUM_LABEL[medium] ?? medium,
        title: text(row.title),
        hook: text(row.hook) || text(row.excerpt),
        coverUrl: coverUrl(text(row.cover)),
      };
    }),
    breves: breves.map(({ medium, title, body, cover }) => ({
      medium: MEDIUM_LABEL[medium],
      title,
      body,
      coverUrl: coverUrl(cover),
    })),
    design: monthDesign(Number(bilan.year), Number(bilan.month)),
    imagesUrl: `${siteOrigin}/courrier`,
  };
}

/** The per-recipient unsubscribe token — the same HMAC the subscribe/unsubscribe routes use. */
export function unsubscribeToken(emailAddress: string, secret: string): Promise<string> {
  return hmacSha256Hex(secret, emailAddress);
}

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

const SERIF = "Newsreader,Georgia,'Times New Roman',serif";
const SANS = "'IBM Plex Sans',system-ui,-apple-system,'Segoe UI',sans-serif";

/* The palette of `src/styles/tokens.css`, by value: a mail client knows no variable. */
const INK = '#3f2e20';
const BODY = '#5c4a38';
const SOFT = '#6f5a46';
const LINE = '#e3d7c3';

/** The signature every e-mail opens on. */
const MASTHEAD = `
                <p style="font:500 18px/1.2 ${SERIF};color:${INK};margin:0;">
                  Clap <em style="color:#b0502f;">et</em> chapitre
                </p>`;

function heading(value: string): string {
  return `
                <h1 style="font:500 30px/1.15 ${SERIF};letter-spacing:-.01em;color:${INK};margin:16px 0 0;">
                  ${escapeHtml(value)}
                </h1>`;
}

function lead(value: string): string {
  return value
    ? `
                <p style="font:italic 400 18px/1.4 ${SERIF};color:${SOFT};margin:16px 0 0;">
                  ${escapeHtml(value)}
                </p>`
    : '';
}

/** The gold call-to-action button, centred under the card's content. */
function ctaButton(href: string, label: string): string {
  return `
                <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin-top:28px;">
                  <tr>
                    <td align="center">
                      <a href="${escapeHtml(href)}"
                         style="display:inline-block;background:#d8a24a;color:${INK};
                                font:600 15px/1 ${SANS};text-decoration:none;
                                padding:15px 22px;border-radius:999px;">
                        ${escapeHtml(label)}
                      </a>
                    </td>
                  </tr>
                </table>`;
}

/**
 * The envelope of an announcement: the card holding the masthead, `card`
 * (already-escaped HTML), and the two links a recipient needs.
 */
function renderShell(subject: string, card: string, unsubscribeUrl: string, siteUrl: string): string {
  return `<!doctype html>
<html lang="fr">
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1" />
    <title>${escapeHtml(subject)}</title>
  </head>
  <body style="margin:0;padding:0;background:#f6efe3;">
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#f6efe3;">
      <tr>
        <td align="center" style="padding:32px 12px;">
          <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:620px;">
            <tr>
              <td style="background:#fdf8f0;border-radius:12px;padding:32px 28px;">${MASTHEAD}${card}
                <p style="font:400 13px/1.5 ${SANS};color:${SOFT};text-align:center;
                          margin:28px 0 0;padding-top:20px;border-top:1px solid ${LINE};">
                  Vous recevez ce courrier, car vous êtes abonné·e à Clap et chapitre.<br />
                  <a href="${escapeHtml(unsubscribeUrl)}" style="color:${SOFT};">Se désabonner</a>
                  ·
                  <a href="${escapeHtml(siteUrl)}" style="color:${SOFT};">Voir sur le site</a>
                </p>
              </td>
            </tr>
          </table>
        </td>
      </tr>
    </table>
  </body>
</html>`;
}

/** A work and a few lines on it: a coup de cœur, or a brève. */
function workRow(
  work: { medium: string; title: string; coverUrl: string },
  words: string,
  { valign, gap, last = false }: { valign: 'middle' | 'top'; gap: number; last?: boolean },
): string {
  const bottom = last ? 0 : 20;
  return `
                  <tr>
                    ${
                      work.coverUrl
                        ? `<td width="72" valign="${valign}" style="padding:20px 18px ${bottom}px 0;border-top:1px solid ${LINE};">
                             <img src="${escapeHtml(work.coverUrl)}" width="72" height="108"
                                  alt="" style="display:block;border-radius:4px;object-fit:cover;" />
                           </td>`
                        : ''
                    }
                    <td valign="${valign}" ${work.coverUrl ? '' : 'colspan="2" '}style="padding:20px 0 ${bottom}px;border-top:1px solid ${LINE};
                        font:400 15px/1.55 ${SANS};color:${BODY};">
                      <div style="font-weight:600;font-size:13px;color:${SOFT};">
                        ${escapeHtml(work.medium)}
                      </div>
                      <div style="font:500 22px/1.25 ${SERIF};color:${INK};margin:0 0 ${gap}px;">
                        ${escapeHtml(work.title)}
                      </div>
                      ${words}
                    </td>
                  </tr>`;
}

/** A sheet laid on the month's background: a picture edge to edge, then its rows. */
function sheet(edge: string, image: { url: string; height: number }, rows: string): string {
  return `
          <table role="presentation" width="100%" cellpadding="0" cellspacing="0"
                 style="background:#fdf8f0;border-radius:12px;border-bottom:3px solid ${edge};border-collapse:separate;">
            <tr>
              <td style="font-size:0;line-height:0;">
                <img src="${escapeHtml(image.url)}" width="620" height="${image.height}" alt=""
                     style="display:block;width:100%;height:auto;border:0;border-radius:12px 12px 0 0;" />
              </td>
            </tr>${rows}
          </table>`;
}

/**
 * "En bref", under its flap. The stamp climbs into it by a negative margin alone: a
 * client that drops it shows the stamp 38px lower, in a row that has grown to hold it.
 */
function brevesSheet({ breves, design, imagesUrl }: EmailEdition): string {
  const rows = breves
    .map((breve, index) =>
      workRow(breve, escapeHtml(breve.body).replace(/\r?\n/g, '<br />'), {
        valign: 'top',
        gap: 4,
        last: index === breves.length - 1,
      }),
    )
    .join('');

  return `
          <div style="height:20px;line-height:20px;font-size:0;">&nbsp;</div>${sheet(
            design.edge,
            { url: `${imagesUrl}/${design.rabat}`, height: 76 },
            `
            <tr>
              <td style="padding:4px 28px 12px;">
                <table role="presentation" width="100%" cellpadding="0" cellspacing="0">
                  <tr>
                    <td width="100%" valign="middle" style="padding-right:12px;">
                      <h2 style="font:500 38px/1.1 ${SERIF};letter-spacing:-.015em;color:${INK};margin:0;">
                        En bref
                      </h2>
                      <p style="font:400 15px/1.5 ${SANS};color:${SOFT};margin:6px 0 0;">
                        Seulement dans ce courrier
                      </p>
                    </td>
                    <td class="stamp" width="110" valign="top" style="padding-right:10px;">
                      <img src="${escapeHtml(`${imagesUrl}/${design.timbre}`)}" width="110" height="127" alt=""
                           style="display:block;border:0;margin-top:-38px;" />
                    </td>
                  </tr>
                </table>
              </td>
            </tr>
            <tr>
              <td style="padding:0 28px 24px;">
                <table role="presentation" width="100%" cellpadding="0" cellspacing="0">${rows}
                </table>
              </td>
            </tr>`,
          )}`;
}

/**
 * Standalone, inline-styled HTML — no external stylesheet, no CSS custom
 * property, both silently ignored by mail clients. The back-office's
 * `MailPreview.tsx` draws the same thing: change one, change the other.
 *
 * The one `<style>` rule only moves the stamp on a phone; without it the e-mail
 * still reads. Outlook knows no `max-width`, hence its own table around the sheets.
 */
export function renderEmailHtml(
  edition: EmailEdition,
  unsubscribeUrl: string,
  bilanUrl: string,
): string {
  const { design, imagesUrl } = edition;
  const highlights = edition.highlights
    .map((highlight) => workRow(highlight, escapeHtml(highlight.hook), { valign: 'middle', gap: 0 }))
    .join('');

  const month = sheet(
    design.edge,
    { url: `${imagesUrl}/${design.paysage}`, height: 154 },
    `
            <tr>
              <td style="padding:16px 28px 32px;">${MASTHEAD}${heading(edition.subject)}${lead(edition.mood)}
                <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin-top:20px;">
                  ${highlights}
                </table>${ctaButton(bilanUrl, edition.cta)}
              </td>
            </tr>`,
  );

  return `<!doctype html>
<html lang="fr">
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1" />
    <meta name="color-scheme" content="light" />
    <title>${escapeHtml(edition.subject)}</title>
    <style>
      @media (max-width: 480px) {
        .stamp { padding-right: 0 !important; }
        .stamp img { margin-top: -20px !important; margin-right: -14px !important; }
      }
    </style>
  </head>
  <body style="margin:0;padding:0;background:${design.background};">
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:${design.background};">
      <tr>
        <td align="center" style="padding:32px 12px;">
          <!--[if mso]><table role="presentation" width="620" cellpadding="0" cellspacing="0"><tr><td><![endif]-->
          <div style="max-width:620px;margin:0 auto;text-align:left;">${month}${
            edition.breves.length > 0 ? brevesSheet(edition) : ''
          }
          <p style="font:400 13px/1.5 ${SANS};color:${SOFT};text-align:center;text-wrap:balance;margin:24px 0 0;">
            Vous recevez ce courrier, car vous êtes abonné·e à Clap et chapitre.<br />
            <a href="${escapeHtml(unsubscribeUrl)}" style="color:${SOFT};">Se désabonner</a>
            ·
            <a href="${escapeHtml(bilanUrl)}" style="color:${SOFT};">Voir sur le site</a>
          </p>
          </div>
          <!--[if mso]></td></tr></table><![endif]-->
        </td>
      </tr>
    </table>
  </body>
</html>`;
}

/* -------------------------------------------------------------------------- *
 * The announcement — one e-mail per section of an article, each sent at most once
 * -------------------------------------------------------------------------- */

const NEW_SECTION: Record<SectionKind, string> = {
  critique: 'Nouvelle critique',
  opinion: 'Nouvelle opinion',
  resume: 'Nouveau résumé',
};

export interface AnnouncementSource {
  id: string;
  kind: SectionKind;
  medium: string;
  title: string;
  /** The section's Accroche — or, without one, the opening of its text. */
  hook: string;
  /** An R2 key, or ''. */
  cover: string;
}

export interface Announcement {
  eyebrow: string;
  title: string;
  hook: string;
  coverUrl: string;
  subject: string;
  articleUrl: string;
}

export function buildAnnouncement(source: AnnouncementSource, siteOrigin: string): Announcement {
  const medium = source.medium as Medium;
  return {
    eyebrow: `${NEW_SECTION[source.kind]} · ${MEDIUM_LABEL[medium] ?? medium}`,
    title: source.title,
    hook: source.hook,
    coverUrl: source.cover ? `${siteOrigin}/api/media/${source.cover}` : '',
    subject: `Clap et chapitre — ${NEW_SECTION[source.kind]} : ${source.title}`,
    // The page opens on this tab.
    articleUrl: `${siteOrigin}/article/${encodeURIComponent(source.id)}?section=${source.kind}`,
  };
}

export function renderAnnouncementHtml(announcement: Announcement, unsubscribeUrl: string): string {
  const card = `
                <p style="font:600 13px/1.5 ${SANS};color:${SOFT};margin:16px 0 0;">
                  ${escapeHtml(announcement.eyebrow)}
                </p>
                ${
                  announcement.coverUrl
                    ? `<img src="${escapeHtml(announcement.coverUrl)}" width="160" height="240" alt=""
                            style="display:block;margin:16px 0 0;border-radius:8px;object-fit:cover;" />`
                    : ''
                }${heading(announcement.title)}${lead(announcement.hook)}${ctaButton(
                  announcement.articleUrl,
                  'Lire l’article',
                )}`;

  return renderShell(announcement.subject, card, unsubscribeUrl, announcement.articleUrl);
}
