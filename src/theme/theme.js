// Follows the device by default. The rest are picked from the menu in the nav.
// A new theme also needs adding to the small script in index.html that runs before first paint.
import { setGroove } from './groove.js';

const KEY = 'lansbury-theme';
// Key, name in the menu, and a shorter name for the pill if it needs one.
export const THEMES = [['auto', 'Auto'], ['light', 'Light'], ['dark', 'Dark'], ['acid', 'Acid Jazz'], ['metal', 'Nu-Metal'], ['synth', '80s Synth Pop', 'Synth Pop']];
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

/** `node` is the pill in the nav: a visible label with a real menu laid over it. */
export function initThemeToggle(node) {
  if (!node) return;
  const select = node.querySelector('select');
  const label = node.querySelector('span');
  select.replaceChildren(...THEMES.map(([key, name]) => new Option(name, key)));
  const show = (key) => {
    const [, name, short = name] = THEMES.find(([k]) => k === key);
    label.textContent = `Theme: ${short}`;
  };
  select.value = current();
  apply(select.value);
  show(select.value);
  select.addEventListener('change', () => { apply(select.value); show(select.value); });
}
