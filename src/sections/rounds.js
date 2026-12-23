// Section B: round explorer.
import { el, clear, nextId } from '../util/dom.js';
import { plural, date, dateTime, num } from '../util/format.js';
import { roundDetail } from '../data/stats.js';
import { colourVar } from '../theme/colours.js';
import { sectionShell, playerTag, spotifyLink, microphone, setHash } from './common.js';

const COMMENTARY_KEY = 'lansbury-commentary';
function commentaryOpen() {
  try { return localStorage.getItem(COMMENTARY_KEY) !== 'closed'; } catch { return true; }
}

export function renderRounds(model) {
  const { node, body } = sectionShell({
    id: 'rounds',
    kicker: 'Section B · Round by Round',
    title: 'The rounds, reviewed',
    standfirst: 'Pick any week to see the brief, the playlist and every song in finishing order. Open a song to see who voted for it, and what they said.',
  });
  if (!model.rounds.length) {
    body.append(el('p', { class: 'muted' }, 'No rounds yet.'));
    return { node };
  }

  const numbers = model.rounds.map((r) => r.round);
  let current = model.lastScoredRound || numbers[0];

  const select = el('select', { class: 'select', id: 'round-select', 'aria-label': 'Choose a round' },
    model.rounds.map((r) => el('option', { value: r.round }, `Round ${r.round}: ${r.theme}${model.wipeouts.rounds.includes(r.round) ? ' 🌊' : ''}${r.completed ? '' : ' (in progress)'}`)));
  const prev = el('button', { type: 'button', class: 'btn', 'aria-label': 'Previous round' }, '‹');
  const next = el('button', { type: 'button', class: 'btn', 'aria-label': 'Next round' }, '›');
  const view = el('div', { 'aria-live': 'polite' });
  body.append(el('div', { class: 'round-nav' }, prev, select, next), view);

  select.addEventListener('change', () => show(Number(select.value), { updateHash: true }));
  prev.addEventListener('click', () => step(-1));
  next.addEventListener('click', () => step(1));
  node.addEventListener('keydown', (e) => {
    if (e.target.closest('input, select, textarea')) return;
    if (e.key === 'ArrowLeft' && !e.target.closest('.song__panel')) { step(-1); }
    if (e.key === 'ArrowRight' && !e.target.closest('.song__panel')) { step(1); }
  });

  function step(dir) {
    const i = numbers.indexOf(current);
    const n = numbers[Math.max(0, Math.min(numbers.length - 1, i + dir))];
    if (n !== current) show(n, { updateHash: true });
  }

  function show(n, { updateHash = false } = {}) {
    const r = Number(n);
    if (!model.roundByNumber.has(r)) return;
    current = r;
    select.value = String(r);
    const i = numbers.indexOf(r);
    prev.disabled = i <= 0;
    next.disabled = i >= numbers.length - 1;
    if (updateHash) setHash(`rounds/${r}`);
    renderRound(roundDetail(model, r));
  }

  function renderRound(d) {
    clear(view);
    const winner = d.songs[0];
    const meta = el('div', { class: 'round-head__meta' },
      el('p', null, d.completed
        ? (d.date ? `Results: ${date(d.date)}` : 'Completed')
        : el('span', { class: 'badge badge--win' }, d.date ? `In progress · voting closes ${dateTime(d.date)}` : 'In progress')),
      d.hasData ? el('p', null, `${plural(d.songs.length, 'song')} · ${plural(d.songs.reduce((t, s) => t + s.commentCount, 0), 'comment')}`) : null,
      d.margin !== null && winner ? el('p', null, d.margin === 0
        ? `Dead heat at the top: ${winner.points} points each`
        : `Won by ${plural(d.margin, 'point')}`) : null,
      wipeoutLine(d),
      d.playlist ? el('p', null, spotifyLink(d.playlist, 'Round playlist on Spotify')) : null);

    view.append(el('div', { class: 'round-head' },
      el('div', null,
        el('h3', { class: 'round-head__title' }, `Round ${d.round}: ${d.theme}`),
        d.description ? el('p', { class: 'round-head__brief' }, d.description) : null),
      meta));

    const commentary = commentaryBox(d);
    if (commentary) view.append(commentary);

    for (const note of d.notes) view.append(el('div', { class: 'callout' }, el('p', null, note)));
    if (d.penalties.length) {
      view.append(el('div', { class: 'callout callout--alert' }, el('p', null,
        '⚠ No-vote penalties: ',
        d.penalties.map((s, i) => [i ? '; ' : '', `${model.displayName(s.submitter)} (earned ${s.pointsBeforePenalty}, scored 0)`]),
        '. Music League sets a song’s points to zero when its submitter doesn’t vote.')));
    }
    if (d.absent.length && d.hasData) {
      view.append(el('p', { class: 'muted', style: 'font-size:14px;margin:0 0 12px' },
        `Sat this one out: ${d.absent.map((p) => model.displayName(p)).join(', ')}.`));
    }

    if (d.notYetJoined.length && d.hasData) {
      view.append(el('p', { class: 'muted', style: 'font-size:14px;margin:0 0 12px' },
        `Not in the league yet: ${d.notYetJoined.map((p) => model.displayName(p)).join(', ')}.`));
    }

    if (!d.hasData) {
      view.append(el('div', { class: 'callout' }, el('p', null, d.completed
        ? 'No songs recorded for this round.'
        : `Songs and votes will appear here once round ${d.round} has finished${d.date ? ` (voting closes ${dateTime(d.date)})` : ''}. Replace the CSVs in data/ and redeploy.`)));
      return;
    }

    const list = el('ol', { class: 'songs', 'aria-label': `Songs in round ${d.round}, in finishing order` });
    for (const s of d.songs) list.append(songItem(s, d));
    view.append(list);
  }

  function wipeoutLine(d) {
    if (!model.wipeouts.rounds.includes(d.round)) return null;
    const out = d.songs.filter((s) => s.wipedOut).length;
    return el('p', null, el('span', { class: 'badge badge--wipeout' }, '🌊 Wipeout round'), out ? ` ${num(out)} of ${num(d.songs.length)} wiped out` : ' everyone survived');
  }

  /** The round in the voice of a breathless football commentator. Text comes from data/round-commentary.csv. */
  function commentaryBox(d) {
    if (!model.commentary.size) return null;
    const text = d.commentary
      || (!d.hasData && !d.completed ? 'Commentary to follow at the final whistle.' : null);
    if (!text) return null;
    // A collapsible panel. Open or closed carries over between rounds and visits.
    const box = el('details', { class: 'commentary', open: commentaryOpen() },
      el('summary', { class: 'commentary__head' }, microphone(), 'Chat JohnPT Motson’s Commentary'),
      el('p', { class: 'commentary__text' }, text),
      d.commentary ? el('p', { class: 'commentary__credit' }, 'Written by AI from the round’s results and comments.') : null);
    box.addEventListener('toggle', () => {
      try { localStorage.setItem(COMMENTARY_KEY, box.open ? 'open' : 'closed'); } catch { /* storage blocked */ }
    });
    return box;
  }

  function songItem(s, d) {
    const panelId = nextId('song');
    const toggle = el('button', { type: 'button', class: 'song__toggle', 'aria-expanded': 'false', 'aria-controls': panelId },
      el('span', { class: 'song__rank', 'aria-label': `Rank ${s.rank}` }, String(s.rank)),
      el('span', null,
        el('span', { class: 'song__track' }, s.track),
        el('span', { class: 'song__artist' }, ` — ${s.artist}`),
        el('span', { class: 'song__by' },
          playerTag(model, s.submitter),
          s.wipedOut ? el('span', { class: 'badge badge--wipeout' }, '🌊 wiped out') : null,
          s.didNotVote ? el('span', { class: 'badge badge--alert' }, '⚠ didn’t vote: 0 pts') : null,
          s.commentCount ? el('span', { class: 'badge' }, `💬 ${s.commentCount}`) : null,
          el('span', { class: 'song__chevron', 'aria-hidden': 'true' }, '▶'))),
      el('span', { class: 'song__score' },
        el('span', { class: 'song__points' }, num(s.points)),
        el('br'),
        el('span', { class: 'song__voters' }, s.didNotVote ? `${s.pointsBeforePenalty} from ${plural(s.voters, 'voter')}` : plural(s.voters, 'voter'))));

    const panel = el('div', { class: 'song__panel', id: panelId, hidden: true });
    let built = false;
    toggle.addEventListener('click', () => {
      const open = toggle.getAttribute('aria-expanded') !== 'true';
      toggle.setAttribute('aria-expanded', String(open));
      panel.hidden = !open;
      if (open && !built) { buildPanel(panel, s); built = true; }
    });
    return el('li', { class: 'song' }, toggle, panel);
  }

  function buildPanel(panel, s) {
    panel.append(el('div', { class: 'song__links' },
      spotifyLink(s.spotifyLink, 'Listen on Spotify'),
      s.album ? el('span', { class: 'muted', style: 'font-size:13px' }, `from ${s.album}`) : null));
    if (s.comment) panel.append(el('p', { class: 'own-note' }, `${model.displayName(s.submitter)} said: “${s.comment}”`));
    if (!s.votes.length && !s.commentOnly.length) {
      panel.append(el('p', { class: 'muted' }, 'Nobody gave this one any points.'));
      return;
    }
    const votes = el('ul', { class: 'votes', 'aria-label': 'Votes' });
    for (const v of s.votes) {
      votes.append(el('li', { class: 'vote' },
        el('span', { class: 'vote__who' }, playerTag(model, v.voter)),
        el('span', { class: 'vote__bar', style: `color:${colourVar(model, v.voter)}` },
          el('span', { class: 'bar', style: `width:${Math.max(2, v.points * 6)}px`, 'aria-hidden': 'true' }),
          el('span', { style: 'color:var(--ink)' }, plural(v.points, 'pt'))),
        v.comment ? el('p', { class: 'vote__comment' }, v.comment) : null));
    }
    for (const v of s.commentOnly) {
      votes.append(el('li', { class: 'vote' },
        el('span', { class: 'vote__who' }, playerTag(model, v.voter)),
        el('span', { class: 'vote__bar muted' }, 'comment only'),
        el('p', { class: 'vote__comment' }, v.comment)));
    }
    panel.append(votes);
  }

  show(current);
  return { node, show: (arg) => show(Number(arg)) };
}
