/**
 * The back-office as an editor opens it: the whole app at an address, so that a
 * page comes with what outlives it — the bar, the toast, the dialogs.
 */
import { expect } from 'vitest';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import App from '../App';

export function openAdmin(path: string) {
  const user = userEvent.setup();
  const view = render(
    <MemoryRouter initialEntries={[path]}>
      <App />
    </MemoryRouter>,
  );
  return { user, ...view };
}

/** The dialog on screen, waited for. */
export async function dialog() {
  return within(await screen.findByRole('alertdialog'));
}

/** Clicks an entry of the editor's "…" menu. */
export async function more(user: ReturnType<typeof userEvent.setup>, entry: string | RegExp) {
  await user.click(screen.getByRole('button', { name: 'Autres actions' }));
  await user.click(screen.getByRole('button', { name: entry }));
}

/** Waits until the last save has landed. */
export async function saved() {
  expect(await screen.findByText(/^Enregistré à/)).toBeInTheDocument();
}

/** Every write fails until the returned function is called; reads go through. */
export function breakWrites(): () => void {
  const real = globalThis.fetch;
  globalThis.fetch = async (input, init) => {
    if (!init?.method || init.method === 'GET') return real(input, init);
    throw new TypeError('hors ligne');
  };
  return () => {
    globalThis.fetch = real;
  };
}

/** Holds the next write until the returned function is called. */
export function holdNextWrite(): () => void {
  const real = globalThis.fetch;
  let open = () => {};
  const gate = new Promise<void>((resolve) => (open = resolve));
  globalThis.fetch = async (input, init) => {
    if (!init?.method || init.method === 'GET') return real(input, init);
    globalThis.fetch = real;
    await gate;
    return real(input, init);
  };
  return open;
}
