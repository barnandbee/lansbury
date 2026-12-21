// Section C: who votes for whom. A real <table> of buttons, so it works with keyboard and screen readers.
import { el, clear } from '../util/dom.js';
import { num, one, plural } from '../util/format.js';
import { voteMatrix, summary } from '../data/stats.js';
import { colourVar } from '../theme/colours.js';
import { sectionShell, playerTag, spotifyLink } from './common.js';

export function renderVotes(model) {
  const { node, body } = sectionShell({
    id: 'votes',
    kicker: 'Section C · Who Votes for Whom',
    title: 'Friends, rivals and the points between them',
    standfirst: 'Each row is a voter and each column a submitter. Darker means more points. Switch to “per round” to allow for people who left early or missed weeks. Tap a square to see the songs behind it.',
  });
  const m = voteMatrix(model);
  if (!m.cells.length) {
    body.append(el('p', { class: 'muted' }, 'No votes yet.'));
    return { node };
  }
  // Order rows and columns by league position.
  const order = summary(model).table.map((r) => r.player).filter((p) => m.players.includes(p));
  for (const p of m.players) if (!order.includes(p)) order.push(p);

  let mode = 'total';
  let selected = null;

  const modeBtns = [
    ['total', 'Total points'],
    ['perRound', 'Per shared round'],
  ].map(([key, label]) => el('button', { type: 'button', 'aria-pressed': String(key === mode), onclick: () => { mode = key; draw(); } }, label));
  const note = el('p', { class: 'muted', style: 'font-family:var(--sans);font-size:13px;margin:0' });
  body.append(el('div', { class: 'controls' }, el('div', { class: 'segmented', role: 'group', 'aria-label': 'Heatmap values' }, modeBtns), note));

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
    note.textContent = mode === 'total'
      ? 'Total points given across the season.'
      : 'Average points per round where the voter voted and the submitter had a song in.';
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

    clear(legend).append(
      el('span', null, '0'),
      el('span', { class: 'ramp' }),
      el('span', null, mode === 'total' ? `${num(m.maxPoints)} points` : `${one(m.maxPerRound)} a round`));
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
