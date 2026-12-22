// Section A: the race, with round stepper, play button and a readout table.
import { el, clear } from '../util/dom.js';
import { num, plural } from '../util/format.js';
import { raceSeries } from '../data/stats.js';
import { createRaceChart, MODES } from '../charts/race.js';
import { colourVar } from '../theme/colours.js';
import { sectionShell } from './common.js';

export function renderRace(model) {
  const { node, body } = sectionShell({
    id: 'race',
    kicker: 'Section A · The Race',
    title: 'Forty-nine rounds, one chart',
    standfirst: 'Every player’s running total, week by week. Press play to watch it unfold, or tap a name to follow one player.',
  });
  const series = raceSeries(model);
  if (!series.length || !model.scoredRounds.length) {
    body.append(el('p', { class: 'muted' }, 'No standings yet.'));
    return { node };
  }
  node.querySelector('.section__title').textContent = `${num(model.scoredRounds.length)} rounds, one chart`;

  const first = model.scoredRounds[0];
  const last = model.lastScoredRound;
  const regulars = new Set(model.players.filter((p) => model.submissions.filter((s) => s.submitter === p).length >= model.scoredRounds.length / 2));
  const byPlayer = new Map(series.map((s) => [s.player, new Map(s.values.map((d) => [d.round, d]))]));

  let state = { mode: 'points', round: last, selected: null, inspect: null };
  let timer = null;

  // Controls
  const modeButtons = Object.entries(MODES).map(([key, m]) => el('button', {
    type: 'button', 'aria-pressed': String(key === state.mode), onclick: () => set({ mode: key }),
  }, m.label));
  const playBtn = el('button', { type: 'button', class: 'btn btn--solid', 'aria-label': 'Play the season' }, '▶ Play');
  const prevBtn = el('button', { type: 'button', class: 'btn', 'aria-label': 'Previous round' }, '‹');
  const nextBtn = el('button', { type: 'button', class: 'btn', 'aria-label': 'Next round' }, '›');
  const sliderId = 'race-round';
  const slider = el('input', {
    type: 'range', id: sliderId, min: first, max: last, step: 1, value: last,
    'aria-label': 'Show standings up to round',
  });
  const output = el('output', { for: sliderId });
  const controls = el('div', { class: 'controls' },
    el('div', { class: 'segmented', role: 'group', 'aria-label': 'Chart view' }, modeButtons),
    el('div', { class: 'slider' }, playBtn, prevBtn, slider, nextBtn, output));

  const chartBox = el('div', { class: 'chart' });
  const readout = el('div', { class: 'readout', 'aria-live': 'polite' });
  body.append(controls, el('div', { class: 'race' }, chartBox, readout));

  const chart = createRaceChart(chartBox, {
    model, series, regulars,
    onSelect: (p) => set({ selected: p === state.selected ? null : p }),
    onInspect: (r) => { if (r !== state.inspect) set({ inspect: r }, { quiet: true }); },
  });

  function stop() {
    if (timer) clearInterval(timer);
    timer = null;
    playBtn.textContent = '▶ Play';
    playBtn.setAttribute('aria-label', 'Play the season');
  }
  function play() {
    if (state.round >= last) set({ round: first, inspect: null });
    playBtn.textContent = '❚❚ Pause';
    playBtn.setAttribute('aria-label', 'Pause');
    timer = setInterval(() => {
      if (state.round >= last) { stop(); return; }
      set({ round: state.round + 1, inspect: null });
    }, 220);
  }
  playBtn.addEventListener('click', () => (timer ? stop() : play()));
  prevBtn.addEventListener('click', () => { stop(); set({ round: Math.max(first, state.round - 1), inspect: null }); });
  nextBtn.addEventListener('click', () => { stop(); set({ round: Math.min(last, state.round + 1), inspect: null }); });
  slider.addEventListener('input', () => { stop(); set({ round: Number(slider.value), inspect: null }); });

  function set(patch, { quiet = false } = {}) {
    state = { ...state, ...patch };
    chart.update(state);
    if (!quiet) syncControls();
    renderReadout();
  }

  function syncControls() {
    modeButtons.forEach((b, i) => b.setAttribute('aria-pressed', String(Object.keys(MODES)[i] === state.mode)));
    slider.value = state.round;
    output.textContent = `Round ${state.round} of ${last}`;
    prevBtn.disabled = state.round <= first;
    nextBtn.disabled = state.round >= last;
  }

  function renderReadout() {
    const r = state.inspect ?? state.round;
    const round = model.roundByNumber.get(r);
    const rows = model.players
      .map((p) => ({ p, d: byPlayer.get(p)?.get(r), prev: byPlayer.get(p)?.get(r - 1) }))
      .filter((x) => x.d)
      .sort((a, b) => a.d.position - b.d.position || b.d.total - a.d.total || a.p.localeCompare(b.p));
    clear(readout);
    readout.append(el('div', { class: 'readout__head' },
      el('p', { class: 'readout__round' }, `Standings after round ${r}`),
      round ? el('p', { class: 'readout__theme' }, round.theme) : null));
    const list = el('ol', { 'aria-label': `League table after round ${r}` });
    for (const { p, d, prev } of rows) {
      let value;
      if (state.mode === 'gap') value = d.gap === 0 ? 'leads' : `−${num(d.gap)}`;
      else value = num(d.total);
      let delta;
      if (!model.hadJoined(r, p)) delta = el('span', { class: 'badge', title: 'Not in the league yet' }, 'yet to join');
      else if (!d.submitted) delta = el('span', { class: 'badge', title: 'Did not submit a song' }, 'no song');
      else if (d.didNotVote) delta = el('span', { class: 'badge badge--alert', title: 'Did not vote, so scored 0' }, '⚠ no vote');
      else delta = `+${d.roundPoints}`;
      const move = prev ? prev.position - d.position : 0;
      const moveText = move > 0 ? `▲${move}` : move < 0 ? `▼${-move}` : '';
      const btn = el('button', {
        type: 'button', 'aria-pressed': String(state.selected === p),
        title: moveText ? `${moveText.startsWith('▲') ? 'Up' : 'Down'} ${Math.abs(move)} since round ${r - 1}` : null,
        onclick: () => set({ selected: state.selected === p ? null : p }),
      },
      el('span', { class: 'pos' }, String(d.position)),
      el('span', { class: 'key-line', style: `color:${colourVar(model, p)}`, 'aria-hidden': 'true' }),
      el('span', { class: 'name' }, model.displayName(p), moveText ? el('span', { class: 'muted', style: 'font-size:11px;margin-left:5px' }, moveText) : null),
      el('span', { class: 'val' }, value),
      el('span', { class: 'delta' }, delta));
      list.append(el('li', null, btn));
    }
    readout.append(list);
    readout.append(el('p', { class: 'readout__foot' },
      state.selected
        ? `Following ${model.displayName(state.selected)}. Tap the name again to clear.`
        : `Tap a name or line to follow one player. Numbers on the right are that round’s points; ties share a position.`));
  }

  syncControls();
  renderReadout();
  return { node };
}
