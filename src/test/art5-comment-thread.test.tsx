import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { afterEach, describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent, within, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import CommentThread from '../pages/Article/CommentThread';
import { AuthProvider } from '../auth/AuthContext';
import { aComment, SEED } from './fixtures';
import { useTestDb } from './api-server';

/**
 * Push the clock past the composer's three-second minimum.
 *
 * `openedAt` is stamped when the composer mounts, and `userEvent` types in no
 * real time at all — so without this every test would look like a bot to the
 * server, which is exactly what the last test in this file asserts.
 */
function backdate() {
  vi.spyOn(Date, 'now').mockReturnValue(Date.now() + 5000);
}

afterEach(() => {
  vi.restoreAllMocks();
});

/**
 * The design 4a thread: Camille answered by the autrice, plus an anonymous
 * entry. It used to be a module of its own under src/pages/; the comments now
 * come from the API, so the shape lives with the other fixtures.
 */
const thread = [
  aComment(),
  aComment({
    id: 'c-article-2',
    author: 'Anonyme',
    body: 'Merci pour cet avis.',
    likes: 3,
    reply: undefined,
  }),
];

const root = resolve(__dirname, '../..');
const componentSource = readFileSync(
  resolve(root, 'src/pages/Article/CommentThread.tsx'),
  'utf8',
);
const css = readFileSync(
  resolve(root, 'src/pages/Article/Article.module.css'),
  'utf8',
);
/** Total entries, nested replies included. */
const total = thread.reduce(
  (sum, entry) => sum + 1 + (entry.reply ? 1 : 0),
  0,
);

describe('ART-5 thread fixture', () => {
  it('is the three-entry design thread: Camille + an undated autrice reply + Anonyme', () => {
    expect(total).toBe(3);
    expect(thread[0].author).toBe('Camille');
    expect(thread[0].reply?.author).toBe('Marie-Zoé');
    expect(thread[0].reply?.isAuthor).toBe(true);
    expect(thread[0].reply?.date).toBe('');
    expect(thread[1].author).toBe('Anonyme');
  });
});

describe('ART-5 CommentThread', () => {
  it('renders the heading with the nested-inclusive count and every entry in order', () => {
    render(<CommentThread comments={thread} articleId="un-dernier-ete" />);
    expect(
      screen.getByRole('heading', { name: `${total} commentaires` }),
    ).toBeInTheDocument();

    expect(screen.getByText('Camille')).toBeInTheDocument();
    expect(screen.getByText('Marie-Zoé')).toBeInTheDocument();
    expect(screen.getByText('Anonyme')).toBeInTheDocument();

    const entries = screen.getAllByTestId('comment-entry');
    expect(entries).toHaveLength(2);
    expect(entries[0]).toHaveTextContent('Camille');
    expect(entries[1]).toHaveTextContent('Anonyme');
  });

  it('nests the autrice reply, named as such, with no date and no affordances of its own', () => {
    render(<CommentThread comments={thread} articleId="un-dernier-ete" />);
    const reply = screen.getByTestId('comment-reply');
    expect(reply).toHaveTextContent('Marie-Zoé');
    expect(within(reply).getByText(/l’autrice/)).toBeInTheDocument();
    expect(reply).not.toHaveTextContent(thread[0].date);
    expect(within(reply).queryByRole('button')).toBeNull();
    // It sits inside its parent entry, not as a sibling.
    expect(screen.getAllByTestId('comment-entry')[0]).toContainElement(reply);
  });

  it('hides Répondre from a visitor, and has no figure to show without a comment', () => {
    const { rerender } = render(<CommentThread comments={thread} articleId="un-dernier-ete" />);
    expect(screen.queryByRole('button', { name: 'Répondre' })).toBeNull();

    rerender(<CommentThread comments={[]} articleId="un-dernier-ete" />);
    expect(screen.getByRole('heading', { name: 'Commentaires' })).toBeInTheDocument();
    expect(screen.queryByTestId('comment-entry')).toBeNull();
  });

  it('is one field until the reader goes into it, and sends nothing empty', async () => {
    const user = userEvent.setup();
    render(<CommentThread comments={[]} articleId="un-dernier-ete" />);
    expect(screen.queryByRole('button', { name: 'Envoyer' })).toBeNull();

    await user.click(screen.getByLabelText('Votre commentaire'));
    expect(screen.getByRole('button', { name: 'Envoyer' })).toBeDisabled();
    await user.type(screen.getByLabelText('Votre commentaire'), 'Oui.');
    expect(screen.getByRole('button', { name: 'Envoyer' })).toBeEnabled();
  });

  it('keeps the words of a comment that did not leave', async () => {
    const user = userEvent.setup();
    // No database: the endpoint answers 500.
    render(<CommentThread comments={[]} articleId="un-dernier-ete" />);
    await user.type(screen.getByLabelText('Votre commentaire'), 'Très juste.');
    backdate();
    await user.click(screen.getByRole('button', { name: 'Envoyer' }));

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Votre commentaire n’est pas parti. Il est toujours là, réessayez.',
    );
    expect(screen.getByLabelText('Votre commentaire')).toHaveValue('Très juste.');
  });

  it('posts the comment and says it is waiting to be read, without showing it', async () => {
    const user = userEvent.setup();
    const db = await useTestDb(SEED);
    render(<CommentThread comments={thread} articleId="un-dernier-ete" />);

    await user.type(screen.getByLabelText('Votre commentaire'), 'Très juste.');
    await user.type(screen.getByLabelText('Votre nom, facultatif'), 'Sacha');
    // The server refuses anything submitted under three seconds — the guard
    // against a script that never rendered the form. Typing takes no real time
    // under userEvent, so the mount stamp is pushed back instead.
    backdate();
    await user.click(screen.getByRole('button', { name: 'Envoyer' }));

    // The acknowledgement is what stops a visitor posting again: the comment is
    // in moderation, so nothing appears in the thread.
    expect(await screen.findByText(/paraîtra après relecture/)).toBeInTheDocument();
    expect(screen.getAllByTestId('comment-entry')).toHaveLength(2);
    expect(screen.getAllByTestId('comment-reply')).toHaveLength(1);

    const row = await db
      .prepare("SELECT author, body, status FROM comments WHERE author = 'Sacha'")
      .first<{ author: string; body: string; status: string }>();
    expect(row).toEqual({ author: 'Sacha', body: 'Très juste.', status: 'pending' });
  });

  it('swallows the honeypot: a filled trap answers normally and writes nothing', async () => {
    const user = userEvent.setup();
    const db = await useTestDb(SEED);
    const { container } = render(
      <CommentThread comments={thread} articleId="un-dernier-ete" />,
    );

    // Only a form-filling bot touches this field.
    const trap = container.querySelector<HTMLInputElement>('input[name="website"]');
    expect(trap).not.toBeNull();
    fireEvent.change(trap!, { target: { value: 'http://spam.example' } });

    await user.type(screen.getByLabelText('Votre commentaire'), 'Achetez ceci.');
    backdate();
    await user.click(screen.getByRole('button', { name: 'Envoyer' }));

    // Same answer, same wording: telling a bot which check caught it is telling
    // it what to change.
    expect(await screen.findByText(/paraîtra après relecture/)).toBeInTheDocument();

    const row = await db
      .prepare("SELECT count(*) AS total FROM comments WHERE body = 'Achetez ceci.'")
      .first<{ total: number }>();
    expect(row?.total).toBe(0);
  });

  it('refuses a form submitted faster than anyone could read it', async () => {
    const user = userEvent.setup();
    const db = await useTestDb(SEED);
    render(<CommentThread comments={thread} articleId="un-dernier-ete" />);

    // No backdating: the composer mounted a moment ago.
    await user.type(screen.getByLabelText('Votre commentaire'), 'Premier !');
    await user.click(screen.getByRole('button', { name: 'Envoyer' }));

    expect(await screen.findByText(/paraîtra après relecture/)).toBeInTheDocument();
    const row = await db
      .prepare("SELECT count(*) AS total FROM comments WHERE body = 'Premier !'")
      .first<{ total: number }>();
    expect(row?.total).toBe(0);
  });
});

describe('ART-5 admin reply', () => {
  /** `thread[1]` (Anonyme) has no reply yet — c-article-1 already carries one. */
  async function seedWithRoot() {
    return useTestDb(`${SEED}
INSERT INTO comments (id,target_type,target_id,parent_id,author,is_author,body,comment_date,likes,position)
VALUES ('c-article-2','article','un-dernier-ete',NULL,'Anonyme',0,'Merci pour cet avis.','2026-07-19',3,2);`);
  }

  it('offers Répondre only where a signed-in editor may still answer', async () => {
    await seedWithRoot();
    render(
      <AuthProvider>
        <CommentThread comments={thread} articleId="un-dernier-ete" />
      </AuthProvider>,
    );

    // Camille's entry already has a reply; only Anonyme's is open.
    const buttons = await screen.findAllByRole('button', { name: 'Répondre' });
    expect(buttons).toHaveLength(1);
  });

  it('lets the editor answer, and the reply joins the thread with no moderation', async () => {
    const user = userEvent.setup();
    await seedWithRoot();
    render(
      <AuthProvider>
        <CommentThread comments={thread} articleId="un-dernier-ete" />
      </AuthProvider>,
    );

    // Opens the composer; the trigger itself disappears while it is open, so
    // there is exactly one "Répondre" button on screen at each step.
    await user.click(await screen.findByRole('button', { name: 'Répondre' }));
    await user.type(screen.getByLabelText('Votre réponse'), 'Merci à vous !');
    await user.click(screen.getByRole('button', { name: 'Répondre' }));

    // The count, not the text: until the reply lands, the composer's own
    // textarea already holds those words.
    // The original autrice reply under Camille, plus the new one under Anonyme.
    await waitFor(() => expect(screen.getAllByTestId('comment-reply')).toHaveLength(2));
    const replies = screen.getAllByTestId('comment-reply');
    const newReply = replies.find((node) => node.textContent?.includes('Merci à vous !'));
    expect(newReply).toBeDefined();
    expect(within(newReply!).getByText(/l’autrice/)).toBeInTheDocument();
    // Approved immediately: it renders without the moderation notice at all.
    expect(screen.queryByText(/paraîtra après relecture/)).toBeNull();
  });
});

describe('ART-5 boundaries', () => {
  it('uses no raw Salon hex colour literal', () => {
    expect(componentSource).not.toMatch(/#[0-9a-fA-F]{3,8}\b/);
    expect(css).not.toMatch(/#[0-9a-fA-F]{3,8}\b/);
  });

  it('stays page-local: it never reaches into the Coups de cœur thread', () => {
    expect(componentSource).not.toContain('BilanCulturel');
  });

  it('renders whatever thread it is handed, holding none of its own', () => {
    // The entries come from /api/articles/:id now; the component keeping a
    // module-level thread is exactly what this guards against.
    expect(componentSource).not.toMatch(/^const thread/m);
    expect(componentSource).toContain('comments');
  });
});
