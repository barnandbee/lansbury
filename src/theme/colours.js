// One colour per player, the same in every chart.
//
// 11 hue families, each with a light, a dark and an Acid Jazz step. Nu-Metal uses the dark steps and
// 80s Synth Pop the light ones. Players get slots in
// alphabetical order of username, so a player's colour never depends on the standings. In a past
// season, anyone who also plays in the current one keeps that colour.
// Override any player with a `Colour` column in data/players.csv.
//
// No 11-colour palette keeps every pair distinct for colour-blind readers, so colour is
// never the only cue: every chart also names players directly (line-end labels, legends,
// readouts) and supports tap-to-highlight.
import { colourSlots } from '../data/seasons.js';

export const PALETTE = [
  // Order checked with the dataviz palette validator: every adjacent pair clears the
  // colour-blind (ΔE ≥ 8) and normal-vision (ΔE ≥ 15) floors in every theme, and every
  // colour has ≥ 3:1 contrast on its page background (for Acid Jazz, on every section's).
  { name: 'teal', light: '#00897b', dark: '#1fa595', acid: '#10b49e' },
  { name: 'orange', light: '#d95a10', dark: '#e5762e', acid: '#f77013' },
  { name: 'blue', light: '#1f6fd1', dark: '#4b94e8', acid: '#4a9bff' },
  { name: 'pink', light: '#d1407f', dark: '#e06a9c', acid: '#f9559f' },
  { name: 'ochre', light: '#a07300', dark: '#c4941f', acid: '#c79400' },
  { name: 'plum', light: '#8e2f86', dark: '#c463b8', acid: '#d264cf' },
  { name: 'green', light: '#2e8b1f', dark: '#4aad3a', acid: '#49b82c' },
  { name: 'violet', light: '#6a4ce2', dark: '#9a87f0', acid: '#9d87ff' },
  { name: 'red', light: '#c22f2e', dark: '#ec5a59', acid: '#ff5b57' },
  { name: 'cyan', light: '#0081a7', dark: '#2aa7cc', acid: '#12add9' },
  { name: 'brown', light: '#9a5518', dark: '#b97a3c', acid: '#c98440' },
];
const OVERFLOW = { light: '#77736b', dark: '#8f8b83', acid: '#b3a7b8' };
const HEX = /^#(?:[0-9a-f]{3}){1,2}$/i;

export function colourVar(model, player) {
  const i = model.players.indexOf(player);
  return i >= 0 ? `var(--player-${i})` : 'var(--ink-2)';
}

/** Write the player colours as CSS custom properties so they follow the theme. */
export function applyPlayerColours(model, currentPlayers) {
  const slots = colourSlots(model.players, currentPlayers);
  const light = [];
  const dark = [];
  const acid = [];
  model.players.forEach((p, i) => {
    const custom = model.playerMeta.get(p)?.colour;
    const slot = PALETTE[slots[i]] || OVERFLOW;
    const l = custom && HEX.test(custom) ? custom : slot.light;
    const d = custom && HEX.test(custom) ? custom : slot.dark;
    const a = custom && HEX.test(custom) ? custom : slot.acid;
    light.push(`--player-${i}: ${l};`);
    dark.push(`--player-${i}: ${d};`);
    acid.push(`--player-${i}: ${a};`);
  });
  const css = `
:root { ${light.join(' ')} }
@media (prefers-color-scheme: dark) { :root:where(:not([data-theme="light"])) { ${dark.join(' ')} } }
:root:is([data-theme="dark"], [data-theme="metal"]) { ${dark.join(' ')} }
:root[data-theme="synth"] { ${light.join(' ')} }
:root[data-theme="acid"] { ${acid.join(' ')} }`;
  let tag = document.getElementById('player-colours');
  if (!tag) {
    tag = document.createElement('style');
    tag.id = 'player-colours';
    document.head.append(tag);
  }
  tag.textContent = css;
}
