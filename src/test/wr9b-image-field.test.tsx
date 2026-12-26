/** The image field: what it refuses before sending, and what it hands the form. */
import { beforeEach, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { ImageField } from '../components/ui';
import { useTestBucket, useTestDb } from './api-server';

beforeEach(async () => {
  await useTestDb();
  useTestBucket();
});

const png = () => new File([new Uint8Array([1, 2, 3])], 'a.png', { type: 'image/png' });

it('WR-9 uploads a picked file and reports its key', async () => {
  const user = userEvent.setup();
  const onChange = vi.fn();
  render(<ImageField value="" onChange={onChange} label="Portrait" kind="portrait" />);
  await user.upload(screen.getByLabelText('Portrait'), png());
  await waitFor(() =>
    expect(onChange).toHaveBeenCalledWith(expect.stringMatching(/^portrait-[0-9a-f]{64}\.png$/)),
  );
});

it('WR-9 takes a dropped file, and refuses one of the wrong kind', async () => {
  const onChange = vi.fn();
  render(<ImageField value="" onChange={onChange} label="Portrait" kind="portrait" />);
  const frame = screen.getByRole('button', { name: /Déposer une image/ });
  fireEvent.drop(frame, {
    dataTransfer: { files: [new File(['<svg/>'], 'a.svg', { type: 'image/svg+xml' })] },
  });
  expect(screen.getByRole('alert')).toHaveTextContent('Image refusée.');
  expect(onChange).not.toHaveBeenCalled();
  fireEvent.drop(frame, { dataTransfer: { files: [png()] } });
  await waitFor(() => expect(onChange).toHaveBeenCalled());
});

it('WR-9 removes the image without a request', async () => {
  const user = userEvent.setup();
  const onChange = vi.fn();
  render(<ImageField value="cover-x.webp" onChange={onChange} label="Affiche" />);
  await user.click(screen.getByRole('button', { name: 'Retirer' }));
  expect(onChange).toHaveBeenCalledWith('');
});
