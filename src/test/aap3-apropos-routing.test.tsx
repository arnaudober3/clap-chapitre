import { beforeEach, describe, expect, it } from 'vitest';
import { screen } from '@testing-library/react';
import { SEED } from './fixtures';
import { useTestDb } from './api-server';
import { openAdmin } from './openAdmin';

beforeEach(async () => {
  await useTestDb(SEED);
});

describe('AAP-3 "À propos", in the admin', () => {
  it.each(['/admin/a-propos', '/admin/me-suivre'])('%s opens the editor', async (path) => {
    openAdmin(path);
    expect(await screen.findByTestId('admin-apropos-page')).toBeInTheDocument();
    expect(screen.getByRole('link', { current: 'page' })).toHaveTextContent('À propos');
  });

  it('leaves the public page, and the address it took over, to the visitors', async () => {
    openAdmin('/me-suivre');
    expect(await screen.findByTestId('a-propos-page')).toBeInTheDocument();
    expect(screen.queryByTestId('admin-apropos-page')).toBeNull();
  });
});
