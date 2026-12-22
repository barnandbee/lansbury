// A row of slides to swipe, step or jump through. It's as tall as the slide on show, and never moves by itself.
import { el, onResize } from '../util/dom.js';

/** `slides` is [{ label, node }]. */
export function carousel(label, slides) {
  let at = 0;
  let going = null; // the slide a button is on its way to, so passing the ones between doesn't count
  const items = slides.map((s, i) => el('div', { class: 'clue-slide', role: 'group', 'aria-roledescription': 'slide', 'aria-label': `${s.label}, ${i + 1} of ${slides.length}` }, s.node));
  const track = el('div', { class: 'clue-track' }, items);
  const tabs = slides.map((s, i) => el('button', { type: 'button', onclick: () => go(i) }, s.label));
  const step = (by, name, sign) => el('button', { type: 'button', class: 'btn', 'aria-label': name, onclick: () => go((at + by + slides.length) % slides.length) }, sign);

  const fit = () => { if (items[at].offsetHeight) track.style.height = `${items[at].offsetHeight}px`; };
  function show(i) {
    at = i;
    tabs.forEach((t, k) => t.setAttribute('aria-pressed', String(k === i)));
    items.forEach((n, k) => { n.inert = k !== i; }); // slides out of sight stay out of the tab order
    fit();
  }
  function go(i) {
    going = i;
    show(i);
    const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
    track.scrollTo({ left: items[i].offsetLeft - items[0].offsetLeft, behavior: still ? 'auto' : 'smooth' });
  }
  track.addEventListener('scroll', () => {
    const i = Math.max(0, Math.min(items.length - 1, Math.round(track.scrollLeft / (track.clientWidth || 1))));
    if (going !== null) {
      if (Math.abs(track.scrollLeft - going * track.clientWidth) < 2) going = null;
    } else if (i !== at) show(i);
  }, { passive: true });
  track.addEventListener('pointerdown', () => { going = null; });
  onResize(track, () => { track.scrollTo({ left: at * track.clientWidth, behavior: 'auto' }); });
  const grown = new ResizeObserver(fit);
  items.forEach((n) => grown.observe(n));
  show(0);

  return el('div', { class: 'clue-carousel', role: 'group', 'aria-roledescription': 'carousel', 'aria-label': label },
    el('div', { class: 'clue-nav' }, step(-1, 'Previous slide', '‹'), el('div', { class: 'segmented', role: 'group', 'aria-label': 'Slides' }, tabs), step(1, 'Next slide', '›')),
    track);
}
