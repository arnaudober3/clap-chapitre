import { useTheme } from '../../theme/ThemeContext';
import SiteIcon from './SiteIcon';
import styles from './site.module.css';

/**
 * The public site's light/dark switch. A visitor who never touches it follows
 * their system; the first press settles the matter. The back-office keeps the
 * three-way `ThemeToggle`, which can go back to "Auto".
 */
export default function ThemeButton() {
  const { applied, setPreference } = useTheme();
  const dark = applied === 'dark';
  return (
    <button
      type="button"
      className={styles.icon}
      aria-label={dark ? 'Passer au thème clair' : 'Passer au thème sombre'}
      onClick={() => setPreference(dark ? 'light' : 'dark')}
    >
      <SiteIcon name={dark ? 'sun' : 'moon'} size={20} />
    </button>
  );
}
