// "Fibre optic" network: players as nodes round a circle, a glowing cable from each voter to each
// player they gave points to. Cable width and brightness follow the points; colour runs from the
// voter's colour to the receiver's. Select a player to light up their cables, with pulses running
// in the direction the points travelled. The heatmap grid is the table view of the same data.
import { svg, el, clear, nextId } from '../util/dom.js';
import { colourVar } from '../theme/colours.js';
import { one, plural } from '../util/format.js';

const TAU = Math.PI * 2;

/**
 * @param {HTMLElement} host
 * @param {object} o
 * @param {object} o.model
 * @param {object} o.matrix   voteMatrix(model)
 * @param {string[]} o.order  players, in the order to place them round the circle
 * @param {(c) => void} o.onPickPair    a cable was clicked
 * @param {(p: string|null) => void} o.onPickPlayer  a node was selected or cleared
 */
export function createNetwork(host, { model, matrix, order, onPickPair, onPickPlayer }) {
  const uid = nextId('net');
  const tip = el('div', { class: 'net-tip', role: 'status', hidden: true });
  const stage = el('div', { class: 'net-stage' });
  clear(host).append(stage, tip);

  let mode = 'total';
  let width = 0;
  let selected = null;
  let links = [];
  let nodes = [];

  const value = (c) => (mode === 'total' ? c.points : c.perRound);
  const max = () => (mode === 'total' ? matrix.maxPoints : matrix.maxPerRound) || 1;
  const name = (p) => model.displayName(p);
  const short = (p) => (name(p).length > 13 ? `${name(p).slice(0, 12)}…` : name(p));

  function render(w) {
    width = w;
    const narrow = w < 520;
    const mx = narrow ? 82 : 104;
    const my = 38;
    const H = Math.min(Math.max(320, w - (narrow ? 40 : 160)), 620);
    const R = Math.max(80, Math.min((w - mx * 2) / 2, (H - my * 2) / 2));
    const cx = w / 2;
    const cy = H / 2;
    const n = order.length;
    const pos = new Map(order.map((p, i) => {
      const a = -Math.PI / 2 + (i * TAU) / n;
      return [p, { x: cx + R * Math.cos(a), y: cy + R * Math.sin(a), a }];
    }));

    const root = svg('svg', {
      class: narrow ? 'net net--narrow' : 'net', viewBox: `0 0 ${w} ${H}`, width: w, height: H, role: 'img',
      'aria-label': `Network of points between ${n} players. Each cable runs from a voter to a player they gave points to; thicker cables carry more points. The grid view shows the same numbers as a table.`,
    });
    const defs = svg('defs', null,
      svg('filter', { id: `${uid}-glow`, x: '-20%', y: '-20%', width: '140%', height: '140%' },
        svg('feGaussianBlur', { stdDeviation: narrow ? 2 : 3 })));
    root.append(defs);
    root.append(svg('rect', { class: 'net-bg', x: 0, y: 0, width: w, height: H, onclick: () => select(null) }));

    const glowLayer = svg('g', { class: 'net-glow', filter: `url(#${uid}-glow)` });
    const coreLayer = svg('g', { class: 'net-core' });
    const pulseLayer = svg('g', { class: 'net-pulses' });
    const hitLayer = svg('g', { class: 'net-hits' });
    root.append(glowLayer, coreLayer, pulseLayer, hitLayer);

    // Cables, weakest first so the strong ones sit on top.
    const cells = matrix.cells.filter((c) => c.points > 0).sort((a, b) => value(a) - value(b));
    links = cells.map((c, i) => {
      const p = pos.get(c.voter);
      const q = pos.get(c.submitter);
      // Bend each cable towards the centre and off to one side, so A→B and B→A run apart.
      const mxp = (p.x + q.x) / 2;
      const myp = (p.y + q.y) / 2;
      const dx = q.x - p.x;
      const dy = q.y - p.y;
      const len = Math.hypot(dx, dy) || 1;
      const off = R * 0.07;
      const ctrl = { x: cx + (mxp - cx) * 0.3 + (-dy / len) * off, y: cy + (myp - cy) * 0.3 + (dx / len) * off };
      const d = `M${p.x.toFixed(1)},${p.y.toFixed(1)} Q${ctrl.x.toFixed(1)},${ctrl.y.toFixed(1)} ${q.x.toFixed(1)},${q.y.toFixed(1)}`;
      const t = value(c) / max();
      const gid = `${uid}-g${i}`;
      defs.append(svg('linearGradient', { id: gid, gradientUnits: 'userSpaceOnUse', x1: p.x, y1: p.y, x2: q.x, y2: q.y },
        svg('stop', { offset: '0', style: `stop-color:${colourVar(model, c.voter)}` }),
        svg('stop', { offset: '1', style: `stop-color:${colourVar(model, c.submitter)}` })));
      const strokeW = (narrow ? 0.5 : 0.7) + (narrow ? 4.5 : 6.5) * Math.sqrt(t);
      const glow = svg('path', { d, stroke: `url(#${gid})`, 'stroke-width': strokeW + 4 });
      const core = svg('path', { d, stroke: `url(#${gid})`, 'stroke-width': strokeW });
      const pulse = svg('path', { d, class: 'net-pulse', 'stroke-width': Math.max(1.2, strokeW * 0.55), style: `animation-duration:${(1.2 + len / 260).toFixed(2)}s` });
      const hit = svg('path', { d, 'stroke-width': Math.max(10, strokeW + 6) });
      glowLayer.append(glow);
      coreLayer.append(core);
      pulseLayer.append(pulse);
      hitLayer.append(hit);
      const link = { c, t, glow, core, pulse, hit };
      hit.addEventListener('pointerenter', (e) => showTip(link, e));
      hit.addEventListener('pointermove', (e) => moveTip(e));
      hit.addEventListener('pointerleave', hideTip);
      hit.addEventListener('click', () => onPickPair?.(c));
      return link;
    });

    // Nodes and labels
    const nodeLayer = svg('g', { class: 'net-nodes' });
    nodes = order.map((p) => {
      const { x, y, a } = pos.get(p);
      const cos = Math.cos(a);
      const lx = x + Math.cos(a) * 16;
      const ly = y + Math.sin(a) * 16;
      const anchor = Math.abs(cos) < 0.12 ? 'middle' : cos > 0 ? 'start' : 'end';
      const dy = Math.sin(a) > 0.7 ? '0.9em' : Math.sin(a) < -0.7 ? '-0.25em' : '0.35em';
      const g = svg('g', {
        class: 'net-node', tabindex: 0, role: 'button', 'aria-pressed': 'false',
        'aria-label': `${name(p)}: show where their points went and where their points came from`,
      },
        svg('circle', { class: 'net-node__halo', cx: x, cy: y, r: 15 }),
        svg('circle', { class: 'net-node__dot', cx: x, cy: y, r: narrow ? 7 : 9, style: `fill:${colourVar(model, p)}` }),
        svg('text', { class: 'net-node__label', x: lx, y: ly, dy, 'text-anchor': anchor }, short(p)));
      g.addEventListener('click', (e) => { e.stopPropagation(); select(selected === p ? null : p); });
      g.addEventListener('keydown', (e) => {
        if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); select(selected === p ? null : p); }
        if (e.key === 'Escape') select(null);
      });
      nodeLayer.append(g);
      return { p, g };
    });
    root.append(nodeLayer);
    clear(stage).append(root);
    paint();
  }

  function paint() {
    // With nothing selected, the strongest cables carry the pulses.
    const strongest = new Set([...links].sort((a, b) => b.t - a.t).slice(0, 12));
    for (const l of links) {
      const out = selected && l.c.voter === selected;
      const inn = selected && l.c.submitter === selected;
      const on = !selected || out || inn;
      const core = !selected ? 0.18 + 0.7 * l.t : out ? 0.95 : inn ? 0.6 : 0.035;
      l.core.setAttribute('stroke-opacity', core.toFixed(3));
      l.glow.setAttribute('stroke-opacity', (on ? (selected ? 0.55 : 0.12 + 0.4 * l.t) : 0).toFixed(3));
      l.pulse.classList.toggle('is-on', selected ? Boolean(out || inn) : strongest.has(l));
      l.hit.style.pointerEvents = on ? 'stroke' : 'none';
    }
    for (const { p, g } of nodes) {
      g.setAttribute('aria-pressed', String(selected === p));
      g.classList.toggle('is-selected', selected === p);
      g.classList.toggle('is-dim', Boolean(selected) && selected !== p
        && !links.some((l) => (l.c.voter === selected && l.c.submitter === p) || (l.c.submitter === selected && l.c.voter === p)));
    }
  }

  function select(p) {
    selected = p;
    paint();
    onPickPlayer?.(p);
  }

  function showTip(link, e) {
    const { c } = link;
    tip.textContent = `${name(c.voter)} → ${name(c.submitter)}: ${plural(c.points, 'point')} over ${plural(c.sharedRounds, 'shared round')} (${one(c.perRound)} a round)`;
    tip.hidden = false;
    moveTip(e);
  }
  function moveTip(e) {
    const box = host.getBoundingClientRect();
    const x = Math.min(e.clientX - box.left + 12, box.width - tip.offsetWidth - 4);
    tip.style.transform = `translate(${Math.max(4, x)}px, ${e.clientY - box.top + 14}px)`;
  }
  function hideTip() { tip.hidden = true; }

  return {
    resize(w) { if (Math.abs(w - width) > 2) render(w); },
    setMode(m) { mode = m; if (width) render(width); },
    select,
  };
}
