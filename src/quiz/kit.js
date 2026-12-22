// Shared parts for the quiz scenes: motion, dragging, and a consistent look for each player's pixel person.
import { el } from '../util/dom.js';

const still = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

/** A pause for effect, or none at all if the reader has asked for less motion. */
export const beat = (ms) => new Promise((done) => { setTimeout(done, still() ? 0 : ms); });

/** Play some keyframes. Decoration only: nothing waits for it. */
export function animate(node, frames, options) {
  if (!still()) node.animate?.(frames, { easing: 'ease-out', ...options });
}

/**
 * Let a button be dragged as well as pressed. Pressing it still clicks as normal; a drag calls
 * `move(dx, dy)` along the way and `drop(event)` at the end, with no event if it was cut short.
 */
export function draggable(node, { enabled = () => true, move, drop }) {
  let from = null;
  let moved = false;
  node.addEventListener('pointerdown', (e) => {
    moved = false;
    if (!enabled() || e.button) return;
    from = [e.clientX, e.clientY];
    node.setPointerCapture(e.pointerId);
  });
  node.addEventListener('pointermove', (e) => {
    if (!from) return;
    const dx = e.clientX - from[0];
    const dy = e.clientY - from[1];
    if (!moved && Math.hypot(dx, dy) < 6) return;
    moved = true;
    node.classList.add('is-dragged');
    move(dx, dy, e);
  });
  const end = (e) => {
    if (!from) return;
    from = null;
    node.classList.remove('is-dragged');
    if (!moved) return;
    drop(e.type === 'pointerup' ? e : null);
    setTimeout(() => { moved = false; }, 0); // after the click that follows
  };
  node.addEventListener('pointerup', end);
  node.addEventListener('pointercancel', end);
  node.addEventListener('click', (e) => { if (moved) { e.preventDefault(); e.stopImmediatePropagation(); } }, true);
}

/** Is the pointer over this element, give or take a fingertip? */
export function isOver(node, e, slack = 18) {
  const r = node.getBoundingClientRect();
  return e.clientX > r.left - slack && e.clientX < r.right + slack && e.clientY > r.top - slack && e.clientY < r.bottom + slack;
}

const HAIR = ['#7c4526', '#ffd640', '#12122a', '#ff9238', '#b4b5cf', '#c47d42'];
const SKIN = ['#ffd3a3', '#c47d42', '#f2b98a', '#8f5a34'];

/** The pixel colours for a person. They only need to look different from each other, not like anyone. */
export const look = (i) => ({ C: 'currentColor', H: HAIR[i % HAIR.length], S: SKIN[(i * 3 + 1) % SKIN.length] });

/** A song's title with the artist underneath. */
export const songText = (o) => [el('span', { class: 'pick__track' }, o.track || o.text), o.artist ? el('span', { class: 'pick__artist' }, o.artist) : null];
