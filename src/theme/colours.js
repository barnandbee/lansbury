// One colour per player, the same in every chart.
//
// 11 hue families, each with a light-mode and a dark-mode step. Players get slots in
// alphabetical order of username, so a player's colour never depends on the standings.
// Override any player with a `Colour` column in data/players.csv.
//
// No 11-colour palette keeps every pair distinct for colour-blind readers, so colour is
// never the only cue: every chart also names players directly (line-end labels, legends,
// readouts) and supports tap-to-highlight.
export const PALETTE = [
  // Order checked with the dataviz palette validator: every adjacent pair clears the
  // colour-blind (ΔE ≥ 8) and normal-vision (ΔE ≥ 15) floors in both modes, and every
  // colour has ≥ 3:1 contrast on its page background.
  { name: 'teal', light: '#00897b', dark: '#1fa595' },
  { name: 'orange', light: '#d95a10', dark: '#e5762e' },
  { name: 'blue', light: '#1f6fd1', dark: '#4b94e8' },
  { name: 'pink', light: '#d1407f', dark: '#e06a9c' },
  { name: 'ochre', light: '#a07300', dark: '#c4941f' },
  { name: 'plum', light: '#8e2f86', dark: '#c463b8' },
  { name: 'green', light: '#2e8b1f', dark: '#4aad3a' },
  { name: 'violet', light: '#6a4ce2', dark: '#9a87f0' },
  { name: 'red', light: '#c22f2e', dark: '#ec5a59' },
  { name: 'cyan', light: '#0081a7', dark: '#2aa7cc' },
  { name: 'brown', light: '#9a5518', dark: '#b97a3c' },
];
const OVERFLOW = { light: '#77736b', dark: '#8f8b83' };
const HEX = /^#(?:[0-9a-f]{3}){1,2}$/i;

export function colourVar(model, player) {
  const i = model.players.indexOf(player);
  return i >= 0 ? `var(--player-${i})` : 'var(--ink-2)';
}

/** Write the player colours as CSS custom properties so they follow the light/dark theme. */
export function applyPlayerColours(model) {
  const light = [];
  const dark = [];
  model.players.forEach((p, i) => {
    const custom = model.playerMeta.get(p)?.colour;
    const slot = PALETTE[i] || OVERFLOW;
    const l = custom && HEX.test(custom) ? custom : slot.light;
    const d = custom && HEX.test(custom) ? custom : slot.dark;
    light.push(`--player-${i}: ${l};`);
    dark.push(`--player-${i}: ${d};`);
  });
  const css = `
:root { ${light.join(' ')} }
@media (prefers-color-scheme: dark) { :root:where(:not([data-theme="light"])) { ${dark.join(' ')} } }
:root[data-theme="dark"] { ${dark.join(' ')} }`;
  let tag = document.getElementById('player-colours');
  if (!tag) {
    tag = document.createElement('style');
    tag.id = 'player-colours';
    document.head.append(tag);
  }
  tag.textContent = css;
}
