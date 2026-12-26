import { beforeEach, describe, expect, it } from 'vitest';
import { screen } from '@testing-library/react';
import { SEED } from './fixtures';
import { useTestDb } from './api-server';
import { openAdmin } from './openAdmin';

beforeEach(async () => {
  await useTestDb(SEED);
});

const current = () => screen.getByRole('link', { current: 'page' });

describe('AA-5 the articles, in the admin', () => {
  it.each([
    ['/admin/articles', 'admin-articles-page'],
    ['/admin/articles/nouveau', 'admin-article-form'],
    ['/admin/articles/contre-champs', 'admin-article-form'],
  ])('%s keeps "Articles" current', async (path, page) => {
    openAdmin(path);
    expect(await screen.findByTestId(page)).toBeInTheDocument();
    expect(current()).toHaveTextContent('Articles');
  });

  it('goes from the listing to an article and back', async () => {
    const { user } = openAdmin('/admin/articles');
    await user.click(await screen.findByRole('link', { name: /Un dernier été/ }));
    expect(await screen.findByLabelText('Titre')).toHaveValue('Un dernier été');
    await user.click(screen.getAllByRole('link', { name: 'Articles' })[1]);
    expect(await screen.findByTestId('admin-articles-page')).toBeInTheDocument();
  });
});
