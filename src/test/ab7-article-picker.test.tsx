/** "Ajouter un article", and the one-step move of the lists it fills. */
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { ArticlePicker } from '../components/ui';
import { moveByOne } from '../reorder';
import { useTestDb } from './api-server';

const CATALOGUE = `INSERT INTO articles (id,title,medium,excerpt,cover,author,status,published_at) VALUES
  ('ete','L’été','livre','E.','','M','published','2026-07-15'),
  ('brouillon','Brouillon','film','E.','','M','draft',NULL),
  ${Array.from({ length: 8 }, (_, i) => `('c${i}','Film ${i}','film','E.','','M','published','2026-06-1${i}')`).join(',')};`;

beforeEach(async () => {
  await useTestDb(CATALOGUE);
});

describe('AB-7 ArticlePicker', () => {
  it('shows a handful of published titles, less those already chosen', async () => {
    const user = userEvent.setup();
    render(<ArticlePicker exclude={['c7']} onPick={() => {}} />);
    await user.click(screen.getByRole('button', { name: 'Ajouter un article' }));
    expect(await screen.findAllByRole('button', { name: /^Film \d/ })).toHaveLength(5);
    expect(screen.getByRole('button', { name: /^L’été/ })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /^Film 7/ })).toBeNull();
    expect(screen.queryByRole('button', { name: /^Brouillon/ })).toBeNull();
  });

  it('finds a title without its accents, says when none matches, and closes on a pick', async () => {
    const user = userEvent.setup();
    const onPick = vi.fn();
    render(<ArticlePicker exclude={[]} onPick={onPick} />);
    const trigger = screen.getByRole('button', { name: 'Ajouter un article' });
    await user.click(trigger);
    const search = screen.getByRole('searchbox', { name: 'Chercher un titre' });
    expect(search).toHaveFocus();
    await user.type(search, 'zzz');
    expect(await screen.findByText('Aucun titre ne correspond.')).toBeInTheDocument();
    await user.clear(search);
    await user.type(search, 'ete');
    await user.click(screen.getByRole('button', { name: /^L’été/ }));
    expect(onPick).toHaveBeenCalledWith(expect.objectContaining({ id: 'ete' }));
    expect(screen.queryByRole('searchbox')).toBeNull();
    expect(trigger).toHaveFocus();
  });
});

describe('AB-7 moveByOne', () => {
  const list = [{ id: 'a' }, { id: 'b' }, { id: 'c' }];

  it('swaps with a neighbour, stops at the ends, ignores an unknown id', () => {
    expect(moveByOne(list, 'b', -1).map((item) => item.id)).toEqual(['b', 'a', 'c']);
    expect(moveByOne(list, 'b', 1).map((item) => item.id)).toEqual(['a', 'c', 'b']);
    expect(moveByOne(list, 'a', -1)).toBe(list);
    expect(moveByOne(list, 'c', 1)).toBe(list);
    expect(moveByOne(list, 'nope', 1)).toBe(list);
  });
});
