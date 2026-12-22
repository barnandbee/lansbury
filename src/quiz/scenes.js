// The ways to answer a quiz question. Each scene takes a context and returns { node, picks?, hint, reveal? }:
//   ctx.q          the question
//   ctx.pick       makes a button for option k
//   ctx.choose     answers with option k (or a number, on a slider), after an optional bit of theatre
//   ctx.colour     a player's colour
//   ctx.person     a player's place in the cast, for their pixel person
// `picks` are the option buttons in order; the quiz marks them right and wrong. `reveal(k, right)` runs then.
// Everything is a real button or slider underneath, so keyboards and screen readers get the same quiz.
import { el, svg } from '../util/dom.js';
import { sfx } from '../util/sound.js';
import { pixels, sprite } from '../sections/common.js';
import { ACTS, BOXER, DOG, FAN, JUDGE } from '../data/quiz-sprites.js';
import { animate, beat, draggable, isOver, look, songText } from './kit.js';

const art = (cls, rows, extra) => el('span', { class: cls, 'aria-hidden': 'true' }, pixels(rows, extra));
const decor = (cls, ...children) => el('span', { class: cls, 'aria-hidden': 'true' }, children);
const name = (o) => el('span', { class: 'pick__name' }, o.text);
const go = (label, onclick) => el('button', { type: 'button', class: 'scene__go', onclick }, label);
const turn = (label, arrow, onclick) => el('button', { type: 'button', class: 'scene__turn', 'aria-label': label, onclick }, arrow);
const person = (ctx, o, cls, rows) => {
  const node = art(cls, rows, look(ctx.person(o.player)));
  node.style.color = ctx.colour(o.player);
  return node;
};
const press = (picks, k) => picks.forEach((p, j) => p.setAttribute('aria-pressed', String(j === k)));

/** Send a song to centre stage. */
function stage(ctx) {
  const spot = el('div', { class: 'stage__spot' });
  const set = el('div', { class: 'stage__set', 'aria-hidden': 'true' },
    decor('stage__beam'), decor('stage__boards'), spot, decor('stage__curtain'), decor('stage__curtain stage__curtain--right'), decor('stage__valance'));
  const enter = (k) => {
    spot.replaceChildren(pixels(ACTS[k]));
    set.classList.add('is-lit');
    picks.forEach((p, j) => p.classList.toggle('is-on', j === k));
    animate(spot, [{ transform: `translateX(${k < 2 ? '-' : ''}150px)` }, { transform: 'none' }], { duration: 600, easing: 'steps(8)' });
    sfx.step();
  };
  const picks = ctx.q.options.map((o, k) => ctx.pick('act', [art('act__art', ACTS[k]), el('span', null, songText(o))],
    () => ctx.choose(k, () => { enter(k); return beat(1000); })));
  return {
    node: el('div', { class: 'scene stage' }, set, el('div', { class: 'stage__wings' }, picks)),
    picks,
    hint: 'Send one to centre stage.',
    reveal: async (k, right) => {
      if (right) { set.classList.add('is-hit'); return; }
      await beat(700);
      enter(ctx.q.answer);
    },
  };
}

/** Hit the snare with the closest number. */
function drums(ctx) {
  const picks = ctx.q.options.map((o, k) => ctx.pick('snare', [
    decor('snare__shell'), el('span', { class: 'snare__skin' }, o.text), decor('snare__stick'), decor('snare__stick snare__stick--right'),
  ], () => ctx.choose(k, () => { picks[k].classList.add('is-hit'); sfx.snare(k); return beat(650); })));
  return { node: el('div', { class: 'scene drums' }, picks), picks, hint: 'Hit the snare drum closest to the answer.' };
}

/** Slide along the strings to a number. */
function zither(ctx) {
  const { max, near, unit } = ctx.q.slide;
  const STRINGS = 25;
  const along = (v) => `calc(16px + (100% - 32px) * ${v / max})`;
  const strings = Array.from({ length: STRINGS }, (_, i) => el('i', { style: `left:${along((i / (STRINGS - 1)) * max)}` }));
  const value = el('output', { class: 'zither__value' }, '?');
  const input = el('input', { type: 'range', min: 0, max, step: 1, value: Math.round(max / 2), 'aria-labelledby': 'quiz-question', class: 'visually-hidden' });
  const pick = el('div', { class: 'zither__pick', style: `left:${along(max / 2)}` });
  const board = el('div', { class: 'zither__board' }, decor('zither__strings', strings), pick, input);
  let last = -1;
  const slide = () => {
    const v = Number(input.value);
    value.textContent = String(v);
    input.setAttribute('aria-valuetext', `${v} ${unit}`);
    pick.style.left = along(v);
    play.disabled = false;
    const i = Math.round((v / max) * (STRINGS - 1));
    if (i === last) return;
    last = i;
    sfx.pluck(i % 20);
    animate(strings[i], [0, 3, -3, 2, -2, 0].map((x) => ({ transform: `translateX(${x}px)` })), { duration: 350 });
  };
  const play = go('Play it', () => ctx.choose(Number(input.value), () => {
    const stop = Math.round((Number(input.value) / max) * 19);
    [0, 2, 4].forEach((n, i) => setTimeout(() => sfx.pluck(stop + n), i * 90));
    return beat(450);
  }));
  play.disabled = true;
  input.addEventListener('input', slide);
  const to = (e) => {
    const r = board.getBoundingClientRect();
    input.value = Math.round(((e.clientX - r.left - 16) / (r.width - 32)) * max);
    slide();
  };
  let sliding = false;
  board.addEventListener('pointerdown', (e) => {
    if (ctx.locked() || e.button) return;
    sliding = true;
    board.setPointerCapture(e.pointerId);
    to(e);
  });
  board.addEventListener('pointermove', (e) => { if (sliding && !ctx.locked()) to(e); });
  for (const type of ['pointerup', 'pointercancel']) board.addEventListener(type, () => { sliding = false; });
  return {
    node: el('div', { class: 'scene zither' }, el('p', { class: 'zither__readout' }, value, ` ${unit}`), board,
      decor('zither__scale', [0, max / 2, max].map((v) => el('span', null, String(Math.round(v))))), play),
    hint: `Slide along the zither, then play it. Within ${near} is close enough.`,
    reveal: () => {
      input.disabled = true;
      play.remove();
      board.append(el('div', { class: 'zither__answer', style: `left:${along(ctx.q.slide.value)}`, 'aria-hidden': 'true' }, el('span', { class: ctx.q.slide.value > max / 2 ? 'is-left' : '' }, String(ctx.q.slide.value))));
    },
  };
}

/** Plug the lead from the amp into whoever said it. */
function leads(ctx) {
  const cable = svg('path', { class: 'leads__cable' });
  const plug = el('div', { class: 'leads__plug', 'aria-hidden': 'true' });
  const amp = decor('leads__amp');
  const picks = ctx.q.options.map((o, k) => ctx.pick('socket', [el('span', { class: 'socket__name' }, decor('socket__light'), name(o)), decor('socket__hole')],
    () => { const to = reach(k); ctx.choose(k, () => glide(to)); }));
  picks.forEach((p, k) => { p.style.setProperty('--player', ctx.colour(ctx.q.options[k].player)); });
  const node = el('div', { class: 'scene leads' }, el('div', { class: 'leads__board' }, picks), el('div', { class: 'leads__floor' }, amp, plug),
    svg('svg', { class: 'leads__wires', 'aria-hidden': 'true' }, cable));

  let at = [0, 0];
  const draw = () => {
    if (!node.isConnected) return;
    const box = node.getBoundingClientRect();
    const a = amp.getBoundingClientRect();
    const p = plug.getBoundingClientRect();
    const [x1, y1, x2, y2] = [a.right - box.left - 12, a.top - box.top + a.height / 2, p.left - box.left + p.width / 2, p.bottom - box.top - 2];
    cable.setAttribute('d', `M${x1} ${y1}C${x1 + 60} ${y1 + 30} ${x2} ${Math.min(y2 + 70, box.height + 18)} ${x2} ${y2}`);
  };
  const put = (x, y) => { at = [x, y]; plug.style.transform = `translate(${x}px, ${y}px)`; draw(); };
  /** How far the plug has to travel for its tip to sit in socket k. */
  const reach = (k) => {
    const h = picks[k].querySelector('.socket__hole').getBoundingClientRect();
    const p = plug.getBoundingClientRect();
    return [at[0] + h.left + h.width / 2 - p.left - p.width / 2, at[1] + h.top + h.height / 2 - p.top - 26];
  };
  const glide = async ([x, y]) => {
    const [x0, y0] = at;
    for (let i = 1; i <= 14; i += 1) {
      const t = 1 - (1 - i / 14) ** 3;
      put(x0 + (x - x0) * t, y0 + (y - y0) * t);
      await beat(18);
    }
    plug.classList.add('is-plugged');
    sfx.clunk();
    await beat(350);
  };
  const aim = (e) => {
    const near = picks.map((p, k) => {
      const r = p.getBoundingClientRect();
      return { k, d: Math.hypot(r.left + r.width / 2 - e.clientX, r.top + r.height / 2 - e.clientY), over: isOver(p, e, 10) };
    }).filter((d) => d.over).sort((a, b) => a.d - b.d)[0];
    return near ? near.k : -1;
  };
  let home = [0, 0];
  plug.addEventListener('pointerdown', () => { home = at; });
  draggable(plug, {
    enabled: () => !ctx.locked(),
    move: (dx, dy, e) => { put(home[0] + dx, home[1] + dy); picks.forEach((p, k) => p.classList.toggle('is-near', k === aim(e))); },
    drop: (e) => {
      picks.forEach((p) => p.classList.remove('is-near'));
      const k = e ? aim(e) : -1;
      if (k < 0) put(0, 0);
      else { const to = reach(k); ctx.choose(k, () => glide(to)); }
    },
  });
  new ResizeObserver(() => { if (!ctx.locked()) put(0, 0); else draw(); }).observe(node);
  return { node, picks, hint: 'Plug the lead into whoever said it: drag it, or press a name.' };
}

/** Find your biggest fan in the dark. */
function spotlight(ctx) {
  const picks = ctx.q.options.map((o, k) => ctx.pick('fan', [person(ctx, o, 'fan__art', FAN), el('span', { class: 'fan__sign' }, name(o))],
    () => ctx.choose(k, () => { shine(picks[k]); sfx.click(); return beat(600); })));
  const node = el('div', { class: 'scene crowd' }, el('div', { class: 'crowd__row' }, picks), decor('crowd__heads'), decor('crowd__dark'));
  const aim = (x, y) => { node.style.setProperty('--x', `${x}px`); node.style.setProperty('--y', `${y}px`); };
  const shine = (p) => {
    const box = node.getBoundingClientRect();
    const r = p.getBoundingClientRect();
    aim(r.left - box.left + r.width / 2, r.top - box.top + r.height * 0.4);
  };
  node.addEventListener('pointermove', (e) => {
    if (ctx.locked()) return;
    const box = node.getBoundingClientRect();
    aim(e.clientX - box.left, e.clientY - box.top);
  });
  picks.forEach((p) => p.addEventListener('focus', () => { if (!ctx.locked() && p.matches(':focus-visible')) shine(p); }));
  return { node, picks, hint: 'They’re in the crowd somewhere. Put the spotlight on them.', reveal: () => { shine(picks[ctx.q.answer]); picks[ctx.q.answer].classList.add('is-jumping'); } };
}

/** Push one fader all the way up. Then the mix shows what really happened. */
function desk(ctx) {
  const top = Math.max(...ctx.q.options.map((o) => o.value || 0));
  const inputs = [];
  const caps = [];
  const level = (k, v) => { inputs[k].value = v; caps[k].style.setProperty('--level', v / 100); };
  const full = (k) => ctx.choose(k, () => { level(k, 100); sfx.click(); return beat(500); });
  const picks = ctx.q.options.map((o, k) => {
    const input = el('input', { type: 'range', min: 0, max: 100, step: 10, value: 0, class: 'visually-hidden', 'aria-label': `${o.text}: push to 100 to answer` });
    const track = el('div', { class: 'fader__track' }, decor('fader__cap'), input);
    const change = () => { if (ctx.locked()) return; level(k, Number(input.value)); if (Number(input.value) >= 95) full(k); };
    input.addEventListener('input', change);
    let held = false;
    const to = (e) => {
      const r = track.getBoundingClientRect();
      level(k, Math.max(0, Math.min(100, ((r.bottom - 14 - e.clientY) / (r.height - 28)) * 100)));
      if (r.bottom - 14 - e.clientY >= (r.height - 28) * 0.94) { held = false; full(k); }
    };
    track.addEventListener('pointerdown', (e) => { if (ctx.locked() || e.button) return; held = true; track.setPointerCapture(e.pointerId); to(e); });
    track.addEventListener('pointermove', (e) => { if (held && !ctx.locked()) to(e); });
    const drop = () => { if (held && !ctx.locked()) level(k, 0); held = false; };
    track.addEventListener('pointerup', drop);
    track.addEventListener('pointercancel', drop);
    inputs.push(input);
    caps.push(track);
    const button = ctx.pick('fader__name', [name(o)], () => full(k));
    button.style.setProperty('--player', ctx.colour(o.player));
    return button;
  });
  return {
    node: el('div', { class: 'scene desk' }, picks.map((p, k) => el('div', { class: 'fader' }, caps[k], p))),
    picks,
    hint: 'Push their fader all the way up.',
    reveal: async () => {
      inputs.forEach((i) => { i.disabled = true; });
      await beat(500);
      ctx.q.options.forEach((o, k) => {
        if (o.value === undefined) return;
        level(k, (o.value / top) * 100);
        caps[k].append(el('span', { class: 'fader__points' }, String(o.value)));
      });
    },
  };
}

/** Press a judge's buzzer. */
function judges(ctx) {
  const lamps = [];
  const picks = ctx.q.options.map((o, k) => {
    lamps.push(decor('judge__lamp', '✕'));
    return ctx.pick('judge', [lamps[k], person(ctx, o, 'judge__art', JUDGE), el('span', { class: 'judge__desk' }, name(o), decor('judge__buzzer'))],
      () => ctx.choose(k, () => { picks[k].classList.add('is-buzzed'); sfx.buzz(); return beat(650); }));
  });
  return {
    node: el('div', { class: 'scene judges' }, picks), picks, hint: 'Press that judge’s buzzer.',
    reveal: () => ctx.q.options.forEach((o, k) => {
      if (o.value === undefined) return;
      picks[k].classList.add('is-scored');
      lamps[k].textContent = o.value.toFixed(2);
    }),
  };
}

/** Choose your opponent. */
function fight(ctx) {
  const them = el('div', { class: 'ring__boxer ring__boxer--them' });
  const you = art('ring__boxer', BOXER, look(ctx.person(ctx.player)));
  you.style.color = ctx.colour(ctx.player);
  const label = el('span', { class: 'ring__name' }, '?');
  const bang = decor('ring__bang');
  let chosen = -1;
  const enter = (k) => {
    chosen = k;
    const o = ctx.q.options[k];
    them.replaceChildren(pixels(BOXER, look(ctx.person(o.player))));
    them.style.color = ctx.colour(o.player);
    label.textContent = o.text;
    press(picks, k);
  };
  const picks = ctx.q.options.map((o, k) => {
    const p = ctx.pick('boxer', [decor('swatch'), name(o)], () => { if (ctx.locked()) return; enter(k); start.disabled = false; sfx.click(); });
    p.firstChild.style.color = ctx.colour(o.player);
    p.setAttribute('aria-pressed', 'false');
    return p;
  });
  const start = go('Fight!', () => ctx.choose(chosen, async () => {
    bang.textContent = 'Ding ding!';
    sfx.right();
    await beat(600);
    them.classList.add('is-punching');
    you.classList.add('is-floored');
    bang.textContent = 'Pow!';
    sfx.punch();
    await beat(700);
  }));
  start.disabled = true;
  return {
    node: el('div', { class: 'scene ring' },
      el('div', { class: 'ring__canvas', 'aria-hidden': 'true' }, decor('ring__ropes'), you, bang, them, el('span', { class: 'ring__name' }, 'You'), label),
      el('div', { class: 'ring__card' }, picks), start),
    picks,
    hint: 'Choose your opponent, then ring the bell.',
    reveal: async (k, right) => {
      start.remove();
      bang.textContent = right ? 'K.O.' : '';
      if (right) return;
      await beat(500);
      enter(ctx.q.answer);
      picks.forEach((p) => p.removeAttribute('aria-pressed'));
      bang.textContent = 'K.O.';
    },
  };
}

/** Things to drag onto one target: records in the bin, ballots in the dog. */
function feed(ctx, { cls, item, target, hint, done }) {
  const take = async (k, button) => {
    const a = button.getBoundingClientRect();
    const b = target.getBoundingClientRect();
    const [x, y] = new DOMMatrixReadOnly(getComputedStyle(button).transform === 'none' ? '' : getComputedStyle(button).transform).toFloat64Array().slice(12, 14);
    button.style.transform = `translate(${x + b.left + b.width / 2 - a.left - a.width / 2}px, ${y + b.top + b.height / 2 - a.top - a.height / 2}px) scale(0.25)`;
    await beat(320);
    button.classList.add('is-gone');
    await done(k);
  };
  const picks = ctx.q.options.map((o, k) => {
    const button = ctx.pick(item.cls, item.draw(o, k), () => ctx.choose(k, () => take(k, button)));
    draggable(button, {
      enabled: () => !ctx.locked(),
      move: (dx, dy, e) => { button.style.transform = `translate(${dx}px, ${dy}px) rotate(-4deg)`; target.classList.toggle('is-near', isOver(target, e)); },
      drop: (e) => {
        target.classList.remove('is-near');
        if (e && isOver(target, e)) ctx.choose(k, () => take(k, button));
        else button.style.transform = '';
      },
    });
    return button;
  });
  return { picks, hint, node: el('div', { class: `scene ${cls}` }, el('div', { class: `${cls}__items` }, picks), target),
    reveal: () => picks.forEach((p) => { p.style.transform = ''; p.classList.remove('is-gone'); }) };
}

/** Throw your worst song away. */
function bin(ctx) {
  const target = decor('bin__bin', decor('bin__lid'), decor('bin__body'));
  return feed(ctx, {
    cls: 'bin', target, hint: 'Throw it in the bin: drag the record, or press it.',
    item: { cls: 'platter', draw: (o, k) => [decor(`platter__disc platter__disc--${k}`), el('span', null, songText(o))] },
    done: () => { target.classList.add('is-shut'); sfx.clunk(); return beat(400); },
  });
}

/** Feed a ballot to the dog. */
function dog(ctx) {
  const target = decor('kennel__dog', pixels(DOG));
  const scene = feed(ctx, {
    cls: 'kennel', target, hint: 'Feed the dog their ballot paper: drag it, or press it.',
    item: { cls: 'slip', draw: (o) => [el('span', { class: 'slip__head' }, 'Ballot'), name(o), decor('slip__lines')] },
    done: async () => { target.classList.add('is-chewing'); sfx.crunch(); await beat(650); target.classList.remove('is-chewing'); },
  });
  return scene;
}

/** Open an envelope. */
function envelopes(ctx) {
  const cards = [];
  const picks = ctx.q.options.map((o, k) => {
    cards.push(el('span', { class: 'envelope__card', 'aria-hidden': 'true' }, k === ctx.q.answer ? 'You!' : 'Not you'));
    return ctx.pick('envelope', [cards[k], decor('envelope__flap'), el('span', { class: 'envelope__front' }, name(o))],
      () => ctx.choose(k, () => { picks[k].classList.add('is-open'); sfx.rip(); return beat(900); }));
  });
  return {
    node: el('div', { class: 'scene envelopes' }, picks), picks, hint: 'And the winner is… Open the envelope with your name in it.',
    reveal: () => picks[ctx.q.answer].classList.add('is-open'),
  };
}

/** Press a piano key. */
function piano(ctx) {
  const picks = ctx.q.options.map((o, k) => ctx.pick('key', [name(o)],
    () => ctx.choose(k, () => { picks[k].classList.add('is-down'); sfx.key(k); return beat(650); })));
  return { node: el('div', { class: 'scene piano' }, el('div', { class: 'piano__keys' }, picks, [1, 2, 3].map((i) => decor(`piano__black piano__black--${i}`)))), picks, hint: 'Play the right note.' };
}

/** Spin the record until the right name is under the needle. */
function turntable(ctx) {
  const n = ctx.q.options.length;
  const slice = 360 / n;
  let angle = 0;
  const under = () => ((Math.round(-angle / slice) % n) + n) % n;
  const label = el('output', { class: 'deck__label' }, ctx.q.options[0].text);
  const disc = el('div', { class: 'deck__disc' });
  const spin = (to) => {
    angle = to;
    disc.style.setProperty('--turn', `${angle}deg`);
    const k = under();
    if (label.textContent !== ctx.q.options[k].text) { label.textContent = ctx.q.options[k].text; sfx.click(); }
    press(picks, k);
  };
  const settle = () => spin(Math.round(angle / slice) * slice);
  const nudge = (by) => { if (!ctx.locked()) spin(Math.round(angle / slice) * slice + by * slice); };
  const bring = (k) => {
    let by = ((((-k * slice - angle) % 360) + 540) % 360) - 180;
    if (by === -180) by = 180;
    spin(angle + by);
  };
  const picks = ctx.q.options.map((o, k) => {
    const p = ctx.pick('deck__name', [name(o)], () => { if (!ctx.locked()) bring(k); });
    p.style.setProperty('--at', `${k * slice}deg`);
    p.style.setProperty('--player', ctx.colour(o.player));
    return p;
  });
  disc.append(decor('deck__grooves'), ...picks, decor('deck__centre'));
  press(picks, 0);

  let grab = null;
  const bearing = (e) => {
    const r = disc.getBoundingClientRect();
    return (Math.atan2(e.clientY - r.top - r.height / 2, e.clientX - r.left - r.width / 2) * 180) / Math.PI;
  };
  disc.addEventListener('pointerdown', (e) => { if (!ctx.locked() && !e.button) grab = { last: bearing(e), moved: 0 }; });
  disc.addEventListener('pointermove', (e) => {
    if (!grab || ctx.locked()) return;
    const now = bearing(e);
    const by = ((now - grab.last + 540) % 360) - 180;
    grab.last = now;
    grab.moved += Math.abs(by);
    if (grab.moved < 4) return;
    if (!disc.classList.contains('is-dragged')) { disc.classList.add('is-dragged'); disc.setPointerCapture(e.pointerId); }
    spin(angle + by);
  });
  const release = () => {
    if (!grab) return;
    const dragged = disc.classList.contains('is-dragged');
    grab = null;
    disc.classList.remove('is-dragged');
    if (dragged) { settle(); disc.dataset.dragged = '1'; setTimeout(() => delete disc.dataset.dragged, 0); }
  };
  disc.addEventListener('pointerup', release);
  disc.addEventListener('pointercancel', release);
  disc.addEventListener('click', (e) => { if (disc.dataset.dragged) e.stopPropagation(); }, true);

  const deck = el('div', { class: 'deck__platter' }, disc, decor('deck__needle'));
  const controls = el('div', { class: 'scene__controls' },
    turn('Spin the record back', '↺', () => nudge(-1)),
    go('Drop the needle', () => ctx.choose(under(), async () => {
      deck.classList.add('is-playing');
      sfx.whirr();
      await beat(300);
      spin(angle + 360);
      await beat(1000);
    })),
    turn('Spin the record on', '↻', () => nudge(1)));
  return {
    node: el('div', { class: 'scene deck' }, deck, el('p', { class: 'deck__readout' }, 'Under the needle: ', label), controls),
    picks, hint: 'Spin the record until their name is under the needle, then drop it.',
    reveal: () => { controls.remove(); picks.forEach((p) => p.removeAttribute('aria-pressed')); bring(ctx.q.answer); },
  };
}

/** Pop a balloon. */
function balloons(ctx) {
  const picks = ctx.q.options.map((o, k) => ctx.pick('balloon', [decor('balloon__skin'), name(o), decor('balloon__string')],
    () => ctx.choose(k, () => { picks[k].classList.add('is-popped'); sfx.pop(); return beat(600); })));
  return { node: el('div', { class: 'scene balloons' }, picks), picks, hint: 'Pop the balloon with the right word.' };
}

/** Flick through the crate. */
function crate(ctx) {
  const n = ctx.q.options.length;
  let front = 0;
  const flick = (to) => {
    front = Math.max(0, Math.min(n - 1, to));
    picks.forEach((p, k) => { p.style.setProperty('--off', k - front); p.style.zIndex = String(n - Math.abs(k - front)); });
    press(picks, front);
    back.disabled = front === 0;
    on.disabled = front === n - 1;
  };
  const picks = ctx.q.options.map((o, k) => ctx.pick(`sleeve sleeve--${k}`, [decor('sleeve__record'), el('span', { class: 'sleeve__cover' }, decor('sleeve__art'), el('span', { class: 'sleeve__text' }, songText(o)))],
    () => { if (!ctx.locked()) { flick(k); sfx.click(); } }));
  const back = turn('Previous record', '←', () => { flick(front - 1); sfx.click(); });
  const on = turn('Next record', '→', () => { flick(front + 1); sfx.click(); });
  const controls = el('div', { class: 'scene__controls' }, back,
    go('Play this one', () => ctx.choose(front, () => { picks[front].classList.add('is-out'); sfx.whirr(); return beat(900); })), on);
  const rack = el('div', { class: 'crate__rack' }, picks);
  let from = null;
  rack.addEventListener('pointerdown', (e) => { from = e.clientX; });
  rack.addEventListener('pointerup', (e) => {
    if (from === null || ctx.locked()) return;
    const by = e.clientX - from;
    from = null;
    if (Math.abs(by) < 30) return;
    flick(front + (by < 0 ? 1 : -1));
    sfx.click();
    rack.dataset.dragged = '1';
    setTimeout(() => delete rack.dataset.dragged, 0);
  });
  rack.addEventListener('pointercancel', () => { from = null; });
  rack.addEventListener('click', (e) => { if (rack.dataset.dragged) e.stopPropagation(); }, true);
  flick(0);
  return {
    node: el('div', { class: 'scene crate' }, rack, decor('crate__box'), controls), picks,
    hint: 'Flick through the crate, then play one.',
    reveal: async (k, right) => {
      controls.remove();
      if (!right) { await beat(700); picks[k].classList.remove('is-out'); }
      flick(ctx.q.answer);
      picks.forEach((p) => p.removeAttribute('aria-pressed'));
      picks[ctx.q.answer].classList.add('is-out');
    },
  };
}

/** Win your archetype from a claw machine. */
function claw(ctx) {
  const n = ctx.q.options.length;
  let at = 0;
  const arm = decor('claw__arm', decor('claw__rope'), decor('claw__hand'));
  const over = el('output', { class: 'visually-hidden' });
  const steer = (k) => {
    at = Math.max(0, Math.min(n - 1, k));
    arm.style.left = `${((at + 0.5) / n) * 100}%`;
    press(picks, at);
    over.textContent = `The claw is over ${ctx.q.options[at].text}.`;
    left.disabled = at === 0;
    right.disabled = at === n - 1;
  };
  const picks = ctx.q.options.map((o, k) => ctx.pick('prize', [sprite(o.sprite), name(o)], () => { if (!ctx.locked()) { steer(k); sfx.click(); } }));
  const left = turn('Move the claw left', '←', () => { steer(at - 1); sfx.click(); });
  const right = turn('Move the claw right', '→', () => { steer(at + 1); sfx.click(); });
  const controls = el('div', { class: 'scene__controls' }, left, go('Drop the claw', () => ctx.choose(at, async () => {
    sfx.whirr();
    arm.classList.add('is-down');
    await beat(800);
    arm.classList.add('is-shut');
    sfx.clunk();
    await beat(200);
    arm.classList.remove('is-down');
    picks[at].classList.add('is-lifted');
    await beat(700);
  })), right);
  steer(0);
  return {
    node: el('div', { class: 'scene claw' }, el('div', { class: 'claw__case' }, arm, el('div', { class: 'claw__prizes' }, picks)), over, controls), picks,
    hint: 'Line up the claw and win your archetype.',
    reveal: async (k, won) => {
      controls.remove();
      picks.forEach((p) => p.removeAttribute('aria-pressed'));
      if (won) return;
      arm.classList.remove('is-shut');
      picks[k].classList.remove('is-lifted');
      await beat(500);
      arm.style.left = `${((ctx.q.answer + 0.5) / n) * 100}%`;
      picks[ctx.q.answer].classList.add('is-lifted');
    },
  };
}

export const SCENES = { stage, drums, zither, leads, spotlight, desk, judges, fight, bin, dog, envelopes, piano, turntable, balloons, crate, claw };
