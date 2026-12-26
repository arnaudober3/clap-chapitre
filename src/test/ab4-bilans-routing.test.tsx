import { beforeEach, describe, expect, it } from 'vitest';
import { screen } from '@testing-library/react';
import { SEED } from './fixtures';
import { useTestDb } from './api-server';
import { openAdmin } from './openAdmin';

beforeEach(async () => {
  await useTestDb(SEED);
});

describe('AB-4 the months, in the admin', () => {
  it('keeps "Coups de cœur" current on the listing and in the editor', async () => {
    for (const [path, page] of [
      ['/admin/coups-de-coeur', 'admin-bilans-page'],
      ['/admin/coups-de-coeur/2026-07', 'admin-bilan-form'],
    ]) {
      const { unmount } = openAdmin(path);
      expect(await screen.findByTestId(page)).toBeInTheDocument();
      expect(screen.getByRole('link', { current: 'page' })).toHaveTextContent('Coups de cœur');
      unmount();
    }
  });

  it('sends an unknown month back to the listing', async () => {
    openAdmin('/admin/coups-de-coeur/2099-99');
    expect(await screen.findByTestId('admin-bilans-page')).toBeInTheDocument();
  });

  it('follows the addresses from when the section was "Bilan culturel"', async () => {
    const admin = openAdmin('/admin/bilans/2026-07');
    expect(await screen.findByTestId('admin-bilan-form')).toBeInTheDocument();
    admin.unmount();

    const month = openAdmin('/bilan-culturel?mois=2026-07');
    expect(
      await screen.findByRole('button', { name: 'Choisir un mois, Juillet 2026' }),
    ).toBeInTheDocument();
    month.unmount();

    openAdmin('/bilan-culturel/archives');
    expect(await screen.findByTestId('bilan-culturel-page')).toBeInTheDocument();
  });
});
