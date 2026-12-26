import { expect, it } from 'vitest';
import { screen } from '@testing-library/react';
import { SEED } from './fixtures';
import { useTestDb } from './api-server';
import { openAdmin } from './openAdmin';

it.each(['/admin/courrier-du-mois', '/admin/newsletter'])(
  'AN-5 %s leads to the courrier, current in the bar',
  async (path) => {
    await useTestDb(SEED);
    openAdmin(path);
    expect(await screen.findByTestId('admin-newsletter-page')).toBeInTheDocument();
    expect(screen.getByRole('link', { current: 'page' })).toHaveTextContent('Courrier du mois');
  },
);
