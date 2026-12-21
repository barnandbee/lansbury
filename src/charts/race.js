// The race: cumulative points, gap to the leader, or league position, round by round.
import { scaleLinear } from 'd3-scale';
import { line, curveMonotoneX, curveBumpX } from 'd3-shape';
import { svg, clear, onResize } from '../util/dom.js';
import { colourVar } from '../theme/colours.js';

export const MODES = {
  points: { label: 'Points', value: (d) => d.total, axis: 'Total points' },
  gap: { label: 'Gap to leader', value: (d) => d.gap, axis: 'Points behind the leader' },
  position: { label: 'Position', value: (d) => d.position, axis: 'League position' },
};

const LABEL_GAP = 13;

/**
 * @param {HTMLElement} container
 * @param {{ model, series, regulars:Set<string>, onSelect:(p)=>void, onInspect:(round|null)=>void }} opts
 */
export function createRaceChart(container, { model, series, regulars, onSelect, onInspect }) {
  const rounds = model.scoredRounds;
  const first = rounds[0] ?? 1;
  const last = rounds[rounds.length - 1] ?? 1;
  const nPlayers = series.length;
  let state = { round: last, mode: 'points', selected: null, inspect: null };
  let width = 0;
  const clipId = `race-clip-${Math.random().toString(36).slice(2, 8)}`;

  const root = svg('svg', { role: 'img' });
  const desc = svg('title');
  root.append(desc);
  container.append(root);

  const maxTotal = Math.max(1, ...series.flatMap((s) => s.values.map((d) => d.total)));
  // Gap view: scale to the regulars so a player who left early doesn't flatten the contenders.
  const gapMax = Math.max(
    10,
    ...series.filter((s) => regulars.has(s.player)).flatMap((s) => s.values.map((d) => d.gap)),
  );

  function labelWidth() {
    const longest = Math.max(...series.map((s) => model.displayName(s.player).length), 4);
    return Math.min(width < 520 ? 108 : 132, longest * 6.8 + 24);
  }

  function draw() {
    if (!width) return;
    clear(root);
    root.append(desc);
    const mode = MODES[state.mode];
    const height = width < 600 ? 380 : 470;
    const m = { top: 14, right: labelWidth(), bottom: 34, left: state.mode === 'position' ? 30 : 42 };
    const iw = Math.max(50, width - m.left - m.right);
    const ih = height - m.top - m.bottom;
    root.setAttribute('viewBox', `0 0 ${width} ${height}`);
    root.setAttribute('width', width);
    root.setAttribute('height', height);

    const x = scaleLinear().domain([first, Math.max(last, first + 1)]).range([0, iw]);
    let y;
    if (state.mode === 'points') y = scaleLinear().domain([0, maxTotal]).nice().range([ih, 0]);
    else if (state.mode === 'gap') y = scaleLinear().domain([0, gapMax]).nice().range([0, ih]);
    else y = scaleLinear().domain([1, Math.max(2, nPlayers)]).range([0, ih]);

    desc.textContent = `${mode.axis} for each player, rounds ${first} to ${state.round}. Values for any round are listed in the table next to the chart.`;

    const defs = svg('defs', null,
      svg('clipPath', { id: clipId }, svg('rect', { x: -4, y: -4, width: iw + 8, height: ih + 8 })));
    const g = svg('g', { transform: `translate(${m.left},${m.top})` });
    root.append(defs, g);

    // Grid + y axis
    const yTicks = state.mode === 'position'
      ? Array.from({ length: nPlayers }, (_, i) => i + 1)
      : y.ticks(width < 600 ? 5 : 7);
    const grid = svg('g', { class: 'axis', 'aria-hidden': 'true' });
    for (const t of yTicks) {
      grid.append(
        svg('line', { class: 'gridline', x1: 0, x2: iw, y1: y(t), y2: y(t) }),
        svg('text', { x: -8, y: y(t), dy: '0.32em', 'text-anchor': 'end' }, state.mode === 'position' ? String(t) : t.toLocaleString('en-GB')),
      );
    }
    // x axis
    const step = iw < 360 ? 10 : 5;
    const xTicks = [];
    for (let r = first; r <= last; r++) if (r === first || r % step === 0) xTicks.push(r);
    if (!xTicks.includes(last) && last - xTicks[xTicks.length - 1] >= step / 2) xTicks.push(last);
    grid.append(svg('line', { x1: 0, x2: iw, y1: ih, y2: ih }));
    for (const t of xTicks) {
      grid.append(
        svg('line', { x1: x(t), x2: x(t), y1: ih, y2: ih + 4 }),
        svg('text', { x: x(t), y: ih + 16, 'text-anchor': 'middle' }, String(t)),
      );
    }
    grid.append(svg('text', { class: 'axis-title', x: iw, y: ih + 30, 'text-anchor': 'end' }, 'Round'));
    g.append(grid);

    // Lines
    const curve = state.mode === 'position' ? curveBumpX : curveMonotoneX;
    const gen = line().x((d) => x(d.round)).y((d) => y(mode.value(d))).curve(curve);
    const lines = svg('g', { 'clip-path': `url(#${clipId})` });
    const hits = svg('g');
    const ordered = [...series].sort((a, b) => (a.player === state.selected) - (b.player === state.selected));
    const ends = [];
    for (const s of ordered) {
      const vals = s.values.filter((d) => d.round <= state.round);
      if (!vals.length) continue;
      const colour = colourVar(model, s.player);
      const dim = state.selected && state.selected !== s.player;
      const focus = state.selected === s.player;
      const grp = svg('g', { class: `${dim ? 'is-dimmed' : ''} ${focus ? 'is-focus' : ''}`.trim(), style: `color:${colour}` });
      grp.append(svg('path', { class: 'series', d: gen(vals), stroke: 'currentColor' }));
      const end = vals[vals.length - 1];
      const clipped = state.mode === 'gap' && end.gap > y.domain()[1];
      if (!clipped) grp.append(svg('circle', { class: 'series-dot', cx: x(end.round), cy: y(mode.value(end)), r: focus ? 5 : 4, fill: 'currentColor' }));
      lines.append(grp);
      const hit = svg('path', { class: 'series-hit', d: gen(vals), 'aria-hidden': 'true' });
      hit.addEventListener('click', (e) => { e.stopPropagation(); onSelect(s.player); });
      hits.append(hit);
      ends.push({ s, end, clipped, colour, dim, focus, lineY: clipped ? ih : y(mode.value(end)) });
    }
    g.append(lines, hits);

    // End labels with simple collision avoidance
    ends.sort((a, b) => a.lineY - b.lineY || a.s.player.localeCompare(b.s.player));
    const ys = ends.map((e) => e.lineY);
    for (let i = 1; i < ys.length; i++) if (ys[i] < ys[i - 1] + LABEL_GAP) ys[i] = ys[i - 1] + LABEL_GAP;
    const maxY = ih + 6;
    for (let i = ys.length - 1; i >= 0; i--) {
      if (ys[i] > maxY - (ys.length - 1 - i) * LABEL_GAP) ys[i] = maxY - (ys.length - 1 - i) * LABEL_GAP;
    }
    const maxChars = Math.floor((m.right - 22) / 6.6);
    const labels = svg('g');
    ends.forEach((e, i) => {
      const name = model.displayName(e.s.player);
      const short = name.length > maxChars ? `${name.slice(0, Math.max(3, maxChars - 1))}…` : name;
      const lx = iw + 10;
      const grp = svg('g', { class: `end-label ${e.dim ? 'is-dimmed' : ''}`, style: `color:${e.colour}` });
      grp.append(svg('path', {
        d: `M${x(e.end.round) + 5},${e.lineY} L${lx - 3},${ys[i]}`,
        stroke: 'currentColor', 'stroke-width': 1, fill: 'none', opacity: 0.5,
      }));
      grp.append(svg('rect', { x: lx, y: ys[i] - 5, width: 8, height: 3, rx: 1.5, fill: 'currentColor' }));
      const t = svg('text', { x: lx + 12, y: ys[i], dy: '0.32em', 'font-weight': e.focus ? 800 : 600 }, e.clipped ? `${short} ↓` : short);
      grp.append(t, svg('title', null, e.clipped ? `${name}: ${e.end.gap} behind (off the scale)` : name));
      grp.addEventListener('click', () => onSelect(e.s.player));
      labels.append(grp);
    });
    g.append(labels);

    // Crosshair + pointer layer
    const shown = state.inspect ?? null;
    if (shown !== null) {
      g.append(svg('line', { class: 'crosshair', x1: x(shown), x2: x(shown), y1: 0, y2: ih }));
    }
    const overlay = svg('rect', { x: 0, y: 0, width: iw, height: ih, fill: 'transparent' });
    overlay.addEventListener('click', () => { if (state.selected) onSelect(null); });
    g.insertBefore(overlay, lines);

    const toRound = (evt) => {
      const rect = root.getBoundingClientRect();
      const px = ((evt.clientX - rect.left) * (width / rect.width)) - m.left;
      const r = Math.round(x.invert(Math.max(0, Math.min(iw, px))));
      return Math.max(first, Math.min(state.round, r));
    };
    g.onpointermove = (evt) => onInspect(toRound(evt));
    g.onpointerdown = (evt) => { if (evt.pointerType !== 'mouse') onInspect(toRound(evt)); };
    g.onpointerleave = (evt) => { if (evt.pointerType === 'mouse') onInspect(null); };
  }

  onResize(container, (w) => { width = w; draw(); });

  return {
    update(next) {
      state = { ...state, ...next };
      draw();
    },
    get state() { return state; },
  };
}
