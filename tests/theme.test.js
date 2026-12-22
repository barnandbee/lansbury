import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { PALETTE } from '../src/theme/colours.js';
import { groovePath } from '../src/theme/groove.js';

const css = readFileSync(new URL('../src/theme/acid-jazz.css', import.meta.url), 'utf8');
const lum = (hex) => {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255)
    .map((v) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};
const contrast = (a, b) => {
  const [hi, lo] = [lum(a), lum(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
};
// "[data-theme="acid"] :is(#race, #honours) { --above: …; --paper: #07403d; --pop: #d4f534; … }". The second id is on the all-time page.
const grounds = [...css.matchAll(/\[data-theme="acid"\] (?::is\()?#(\w+)(?:, #(\w+)\))?\s+\{([^}]*)\}/g)].map(([, id, allTime, body]) => ({
  id,
  allTime,
  above: body.match(/--above: ([^;]+);/)[1],
  paper: body.match(/--paper: (#\w{6})/)[1],
  pop: body.match(/--pop: (#\w{6})/)[1],
}));
const sections = grounds.filter((s) => s.id !== 'records');
const allTime = grounds.filter((s) => s.allTime || s.id === 'records');

describe('acid jazz theme', () => {
  it('gives every section its own ground', () => {
    expect(sections.map((s) => s.id)).toEqual(['race', 'rounds', 'votes', 'players', 'awards', 'archive', 'lair']);
    expect(new Set(sections.map((s) => s.paper)).size).toBe(7);
  });
  it('melts each section into the one above it, on both pages', () => {
    expect(allTime.map((s) => s.allTime || s.id)).toEqual(['honours', 'table', 'duels', 'best', 'repeats', 'records']);
    for (const page of [sections, allTime]) {
      page.slice(1).forEach((s, i) => expect(s.above, `above #${s.id}`).toBe(page[i].paper));
    }
    expect(allTime.at(-1).paper).toBe(sections.at(-1).paper); // the footer follows either one
  });
  it('keeps player colours, headings, alerts and text readable on every ground', () => {
    for (const s of grounds) {
      for (const slot of PALETTE) expect(contrast(slot.acid, s.paper), `${slot.name} on #${s.id}`).toBeGreaterThanOrEqual(3);
      expect(contrast(s.pop, s.paper), `pop on #${s.id}`).toBeGreaterThanOrEqual(4.5);
      expect(contrast('#fff1cf', s.paper), `ink on #${s.id}`).toBeGreaterThanOrEqual(7);
      expect(contrast('#ffb3a1', s.paper), `alert on #${s.id}`).toBeGreaterThanOrEqual(4.5);
      expect(contrast('#9df5a8', s.paper), `good on #${s.id}`).toBeGreaterThanOrEqual(4.5);
    }
  });
  it('draws closed grooves', () => {
    expect(groovePath(100, 0)).toMatch(/^M.*Z$/);
    expect(groovePath(100, 0)).not.toContain('NaN');
  });
});
