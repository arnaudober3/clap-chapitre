import type { ReactNode, RefObject } from 'react';
import { Link } from 'react-router-dom';
import type { PublishedArticle } from '../../../shared/content';
import { departPoster } from '../../anim/posterFlight';

export interface ArticleLinkProps {
  article: PublishedArticle;
  /** Where the poster is, when it is not inside the link. */
  poster?: RefObject<HTMLElement>;
  className?: string;
  children: ReactNode;
  'data-testid'?: string;
}

/**
 * The way to an avis from anywhere it is already shown. What the reader has
 * under their eyes travels with the navigation, so the article page opens on the
 * title and the poster and only its text is waited for — see `linkedArticle`.
 */
export default function ArticleLink({
  article,
  poster,
  className,
  children,
  'data-testid': testId,
}: ArticleLinkProps) {
  return (
    <Link
      to={`/article/${article.id}`}
      state={{ article }}
      className={className}
      data-testid={testId}
      onClick={(event) =>
        departPoster(poster?.current ?? event.currentTarget.querySelector('[data-poster]'))
      }
    >
      {children}
    </Link>
  );
}

/** The avis a link carried along, if it is the one the page is about. */
export function linkedArticle(
  state: unknown,
  id: string | undefined,
): PublishedArticle | undefined {
  const article = (state as { article?: PublishedArticle } | null)?.article;
  return article && article.id === id ? article : undefined;
}
