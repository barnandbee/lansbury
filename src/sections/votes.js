// Section C: who votes for whom. A real <table> of buttons, so it works with keyboard and screen readers.
import { el, clear, onResize } from '../util/dom.js';
import { createNetwork } from '../charts/network.js';
import { num, one, plural } from '../util/format.js';
import { voteMatrix } from '../data/stats.js';
import { colourVar } from '../theme/colours.js';
import { sectionShell, playerTag, spotifyLink } from './common.js';

export function renderVotes(model) {
  const { node, body } = sectionShell({
    id: 'votes',
    kicker: 'Section C · Who Votes for Whom',
    title: 'Friends, rivals and the points between them',
    standfirst: 'Each row is a voter and each column a submitter. Stronger colour means more points. Switch to “per round” to allow for people who left early or missed weeks, or to the network to see the points as cables running between players. Tap a square or a cable to see the songs behind it.',
  });
  const m = voteMatrix(model);
  if (!m.cells.length) {
    body.append(el('p', { class: 'muted' }, 'No votes yet.'));
    return { node };
  }
  // Rows and columns in alphabetical order of display name.
  const order = [...m.players].sort((a, b) => model.displayName(a).localeCompare(model.displayName(b), 'en', { sensitivity: 'base' }));

  let mode = 'total';
  let view = 'grid';
  let selected = null;
  let net = null;
  const netHost = el('div', { class: 'net-host' });

  const viewBtns = [
    ['grid', 'Grid'],
    ['network', 'Network'],
  ].map(([key, label]) => el('button', { type: 'button', 'aria-pressed': String(key === view), onclick: () => { view = key; draw(); } }, label));

  const modeBtns = [
    ['total', 'Total points'],
    ['perRound', 'Per shared round'],
  ].map(([key, label]) => el('button', { type: 'button', 'aria-pressed': String(key === mode), onclick: () => { mode = key; draw(); } }, label));
  const note = el('p', { class: 'muted', style: 'font-family:var(--sans);font-size:13px;margin:0' });
  body.append(el('div', { class: 'controls' },
    el('div', { class: 'segmented', role: 'group', 'aria-label': 'Show as' }, viewBtns),
    el('div', { class: 'segmented', role: 'group', 'aria-label': 'Values' }, modeBtns), note));

  const wrap = el('div', { class: 'heatmap-wrap' });
  const legend = el('div', { class: 'legend-ramp', 'aria-hidden': 'true' });
  const detail = el('div', { class: 'pair-detail', 'aria-live': 'polite' });
  body.append(wrap, legend, detail);

  const short = (p) => {
    const n = model.displayName(p);
    return n.length > 11 ? `${n.slice(0, 10)}…` : n;
  };

  function draw() {
    modeBtns.forEach((b, i) => b.setAttribute('aria-pressed', String((i === 0 ? 'total' : 'perRound') === mode)));
    viewBtns.forEach((b, i) => b.setAttribute('aria-pressed', String((i === 0 ? 'grid' : 'network') === view)));
    note.textContent = mode === 'total'
      ? 'Total points given across the season.'
      : 'Average points per round where the voter voted and the submitter had a song in.';
    if (view === 'network') return drawNetwork();
    const max = mode === 'total' ? m.maxPoints : m.maxPerRound;
    const value = (c) => (mode === 'total' ? c.points : c.perRound);
    const label = (c) => (mode === 'total' ? String(c.points) : (c.sharedRounds ? one(c.perRound) : '–'));

    const table = el('table', { class: 'heatmap' },
      el('caption', { class: 'visually-hidden' }, `Points given by each voter (rows) to each submitter (columns), ${mode === 'total' ? 'season totals' : 'average per shared round'}.`));
    const head = el('tr', null, el('th', { class: 'corner', scope: 'col' }, 'voter ↓  to →'));
    for (const s of order) {
      head.append(el('th', { scope: 'col', title: model.displayName(s) },
        el('span', { style: `border-bottom:3px solid ${colourVar(model, s)}` }, short(s))));
    }
    table.append(el('thead', null, head));
    const tbody = el('tbody');
    for (const v of order) {
      const row = el('tr', null, el('th', { scope: 'row', title: model.displayName(v) }, playerTag(model, v)));
      for (const s of order) {
        if (v === s) {
          row.append(el('td', null, el('span', { class: 'cell cell--self', style: 'display:block', title: 'Can’t vote for yourself' },
            el('span', { class: 'visually-hidden' }, 'Not possible'))));
          continue;
        }
        const c = m.get(v, s);
        const t = max ? value(c) / max : 0;
        const btn = el('button', {
          type: 'button',
          class: `cell${t > 0.55 ? ' is-strong' : ''}`,
          style: `--t:${t.toFixed(3)}`,
          'aria-pressed': String(selected === `${v}|${s}`),
          'aria-label': `${model.displayName(v)} gave ${model.displayName(s)} ${c.points} points over ${plural(c.sharedRounds, 'shared round')}${c.sharedRounds ? `, ${one(c.perRound)} a round` : ''}`,
          onclick: () => {
            selected = `${v}|${s}`;
            draw();
            showDetail(c);
            wrap.querySelector(`[data-key="${CSS.escape(selected)}"]`)?.focus();
          },
        }, label(c));
        btn.dataset.key = `${v}|${s}`;
        row.append(el('td', null, btn));
      }
      tbody.append(row);
    }
    table.append(tbody);
    clear(wrap).append(table);

    legend.setAttribute('aria-hidden', 'true');
    clear(legend).append(
      el('span', null, '0'),
      el('span', { class: 'ramp' }),
      el('span', null, mode === 'total' ? `${num(m.maxPoints)} points` : `${one(m.maxPerRound)} a round`));
  }

  function drawNetwork() {
    if (!net) {
      net = createNetwork(netHost, {
        model, matrix: m, order,
        onPickPair: (c) => showDetail(c),
        onPickPlayer: (p) => (p ? showPlayer(p) : clear(detail).append(el('p', { class: 'muted' }, NET_HINT))),
      });
      onResize(netHost, (w) => net.resize(w));
    }
    if (netHost.parentNode !== wrap) clear(wrap).append(netHost);
    net.setMode(mode);
    legend.removeAttribute('aria-hidden');
    clear(legend).append(el('span', { class: 'net-key' },
      'Thicker, brighter cable = more points. Colour runs from the voter to the player who got the points. Tap a player to light up their cables; tap a cable for the songs.'));
  }

  const NET_HINT = 'Tap a player to see where their points went, or a cable for the songs behind it.';

  /** A player's biggest outgoing and incoming cables, for the network view. */
  function showPlayer(p) {
    clear(detail);
    const value = (c) => (mode === 'total' ? c.points : c.perRound);
    const fig = (c) => (mode === 'total' ? plural(c.points, 'pt') : `${one(c.perRound)} a round`);
    const others = order.filter((o) => o !== p);
    const out = others.map((o) => m.get(p, o)).filter((c) => c && c.points > 0).sort((a, b) => value(b) - value(a));
    const inn = others.map((o) => m.get(o, p)).filter((c) => c && c.points > 0).sort((a, b) => value(b) - value(a));
    const list = (cells, who) => el('ol', { class: 'mini-list' }, cells.slice(0, 5).map((c) => el('li', null,
      el('button', { type: 'button', class: 'linklike', onclick: () => showDetail(c) }, playerTag(model, c[who])),
      el('span', { class: 'fig' }, fig(c)))));
    detail.append(el('h3', null, model.displayName(p)),
      el('div', { class: 'columns' },
        el('div', null, el('h4', null, 'Their points went to'), out.length ? list(out, 'submitter') : el('p', { class: 'muted' }, 'No points given.')),
        el('div', null, el('h4', null, 'Their points came from'), inn.length ? list(inn, 'voter') : el('p', { class: 'muted' }, 'No points received.'))),
      el('p', { class: 'muted', style: 'font-size:13px' }, 'Top five each way. Tap a name for the songs.'));
  }

  function showDetail(c) {
    clear(detail);
    const back = m.get(c.submitter, c.voter);
    detail.append(el('h3', null, `${model.displayName(c.voter)} → ${model.displayName(c.submitter)}`));
    detail.append(el('div', { class: 'pair-detail__figures' },
      el('span', null, el('strong', null, num(c.points)), ' points'),
      el('span', null, el('strong', null, one(c.perRound)), ` a round over ${plural(c.sharedRounds, 'shared round')}`),
      el('span', null, el('strong', null, num(c.songsPointed)), ` of ${plural(c.sharedRounds, 'song')} given points`),
      back ? el('span', { class: 'muted' }, `In return: ${num(back.points)} points (${one(back.perRound)} a round)`) : null));
    const items = c.votes.filter((v) => v.points > 0 || v.comment);
    if (!items.length) {
      detail.append(el('p', { class: 'muted' }, 'Not a single point. Ouch.'));
      return;
    }
    const list = el('ul', { class: 'pair-songs' });
    const SHOW = 12;
    items.forEach((v, i) => {
      const sub = model.subById.get(v.id);
      list.append(el('li', null,
        el('a', { class: 'rd', href: `#rounds/${v.round}` }, `R${v.round}`),
        el('span', null, el('strong', null, v.track), ' — ', v.artist, ' ', spotifyLink(sub?.spotifyLink)),
        el('span', { class: 'pts' }, v.points ? plural(v.points, 'pt') : 'comment'),
        v.comment ? el('p', { class: 'comment' }, `“${v.comment}”`) : null));
      if (i >= SHOW) list.lastChild.hidden = true;
    });
    detail.append(list);
    if (items.length > SHOW) {
      const more = el('button', { type: 'button', class: 'btn', style: 'margin-top:10px', onclick: () => {
        for (const li of list.children) li.hidden = false;
        more.remove();
      } }, `Show all ${items.length}`);
      detail.append(more);
    }
  }

  draw();
  detail.append(el('p', { class: 'muted' }, 'Tap any square to see the songs and comments behind it.'));
  return { node };
}
