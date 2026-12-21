// Light/dark: follows the device by default; the toggle cycles Auto → Light → Dark.
const KEY = 'lansbury-theme';
const ORDER = ['auto', 'light', 'dark'];

function current() {
  try {
    const t = localStorage.getItem(KEY);
    return t === 'light' || t === 'dark' ? t : 'auto';
  } catch {
    return 'auto';
  }
}

function apply(mode) {
  const root = document.documentElement;
  if (mode === 'auto') delete root.dataset.theme;
  else root.dataset.theme = mode;
  try {
    if (mode === 'auto') localStorage.removeItem(KEY);
    else localStorage.setItem(KEY, mode);
  } catch { /* private browsing */ }
}

export function initThemeToggle(button) {
  if (!button) return;
  const label = (m) => `Theme: ${m[0].toUpperCase()}${m.slice(1)}`;
  let mode = current();
  button.textContent = label(mode);
  button.addEventListener('click', () => {
    mode = ORDER[(ORDER.indexOf(mode) + 1) % ORDER.length];
    apply(mode);
    button.textContent = label(mode);
  });
}
