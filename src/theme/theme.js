// Follows the device by default; the toggle cycles Auto → Light → Dark → Acid Jazz.
import { setGroove } from './groove.js';

const KEY = 'lansbury-theme';
export const THEMES = [['auto', 'Auto'], ['light', 'Light'], ['dark', 'Dark'], ['acid', 'Acid Jazz']];
const known = (t) => THEMES.some(([key]) => key === t);

function current() {
  try {
    const t = localStorage.getItem(KEY);
    return known(t) ? t : 'auto';
  } catch {
    return 'auto';
  }
}

function apply(mode) {
  const root = document.documentElement;
  if (mode === 'auto') delete root.dataset.theme;
  else root.dataset.theme = mode;
  setGroove(mode === 'acid');
  try {
    if (mode === 'auto') localStorage.removeItem(KEY);
    else localStorage.setItem(KEY, mode);
  } catch { /* private browsing */ }
}

export function initThemeToggle(button) {
  if (!button) return;
  let i = THEMES.findIndex(([key]) => key === current());
  const show = () => { button.textContent = `Theme: ${THEMES[i][1]}`; };
  apply(THEMES[i][0]);
  show();
  button.addEventListener('click', () => {
    i = (i + 1) % THEMES.length;
    apply(THEMES[i][0]);
    show();
  });
}
