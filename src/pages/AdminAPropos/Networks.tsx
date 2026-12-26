import { useRef } from 'react';
import { SiteIcon } from '../../components/ui';
import { moveByOne } from '../../reorder';
import type { SocialLinkField } from '../../content/mesuivre';
import site from '../../components/ui/site.module.css';
import admin from '../../components/ui/admin.module.css';
import styles from './AdminAPropos.module.css';

/** What a half-filled row lacks. An empty one is only dropped on saving. */
export function missingIn({ name, url }: SocialLinkField): string | undefined {
  if (!name.trim() && url.trim()) return 'Il manque le nom.';
  if (name.trim() && !url.trim()) return 'Il manque l’adresse.';
  return undefined;
}

/** The networks at the foot of every page, in their order. */
export default function Networks({
  links,
  onChange,
  checked,
}: {
  links: SocialLinkField[];
  onChange: (links: SocialLinkField[]) => void;
  /** A save was refused: say what each row lacks. */
  checked: boolean;
}) {
  const added = useRef(0);

  function patch(id: string, next: Partial<SocialLinkField>) {
    onChange(links.map((link) => (link.id === id ? { ...link, ...next } : link)));
  }

  return (
    <div className={admin.f}>
      <span className={admin.lab}>
        Réseaux <span className={admin.hint}>en bas de chaque page</span>
      </span>
      {links.length > 0 && (
        <div className={admin.lines}>
          {links.map((link, index) => {
            const name = link.name.trim() || 'ce réseau';
            const missing = checked ? missingIn(link) : undefined;
            return (
              <div key={link.id} className={styles.network} data-testid="network">
                <input
                  className={site.field}
                  aria-label="Nom"
                  placeholder="Nom"
                  value={link.name}
                  onChange={(event) => patch(link.id, { name: event.target.value })}
                />
                <input
                  className={site.field}
                  aria-label="Adresse"
                  placeholder="exemple.fr/marie-zoe"
                  value={link.url}
                  onChange={(event) => patch(link.id, { url: event.target.value })}
                />
                <span className={`${admin.moves} ${styles.moves}`}>
                  <button
                    type="button"
                    className={site.icon}
                    aria-label={`Monter ${name}`}
                    disabled={index === 0}
                    onClick={() => onChange(moveByOne(links, link.id, -1))}
                  >
                    <SiteIcon name="up" size={20} />
                  </button>
                  <button
                    type="button"
                    className={site.icon}
                    aria-label={`Descendre ${name}`}
                    disabled={index === links.length - 1}
                    onClick={() => onChange(moveByOne(links, link.id, 1))}
                  >
                    <SiteIcon name="chevron" size={20} />
                  </button>
                  <button
                    type="button"
                    className={site.icon}
                    aria-label={`Retirer ${name}`}
                    title="Retirer"
                    onClick={() => onChange(links.filter((other) => other.id !== link.id))}
                  >
                    <SiteIcon name="close" size={20} />
                  </button>
                </span>
                {missing && (
                  <p className={site.err} role="alert">
                    {missing}
                  </p>
                )}
              </div>
            );
          })}
        </div>
      )}
      <button
        type="button"
        className={admin.link}
        onClick={() => {
          added.current += 1;
          onChange([
            ...links,
            { id: `nouveau-${added.current}`, name: '', url: '', handle: '', glyph: '', cta: '' },
          ]);
        }}
      >
        <SiteIcon name="plus" size={20} />
        Ajouter un réseau
      </button>
    </div>
  );
}
