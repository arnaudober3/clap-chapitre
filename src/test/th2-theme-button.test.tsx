import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { ThemeProvider } from '../theme/ThemeContext';
import { ThemeButton } from '../components/ui';

beforeEach(() => {
  document.documentElement.removeAttribute('data-theme');
  vi.stubGlobal(
    'matchMedia',
    vi.fn(() => ({ matches: false, addEventListener: () => {}, removeEventListener: () => {} })),
  );
});
afterEach(() => vi.unstubAllGlobals());

describe('TH-2 ThemeButton', () => {
  it('names the theme it switches to, and applies it', async () => {
    const user = userEvent.setup();
    render(
      <ThemeProvider>
        <ThemeButton />
      </ThemeProvider>,
    );
    await user.click(screen.getByRole('button', { name: 'Passer au thème sombre' }));
    expect(document.documentElement).toHaveAttribute('data-theme', 'dark');
    await user.click(screen.getByRole('button', { name: 'Passer au thème clair' }));
    expect(document.documentElement).not.toHaveAttribute('data-theme', 'dark');
  });
});
