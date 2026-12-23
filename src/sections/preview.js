// The page for a season that hasn't started yet (?season=2027). The words are in the season's folder in data/.
import { el, clear } from '../util/dom.js';
import { num, ordinal, plural, roman } from '../util/format.js';
import { buildAllTime } from '../data/alltime.js';
import { archetypes } from '../data/archetypes.js';
import { racecard, FORM } from '../data/preview.js';
import { QUESTION } from '../data/quiz-sprites.js';
import { seasonHref } from '../data/seasons.js';
import { applyPlayerColours, colourVar } from '../theme/colours.js';
import { sectionShell, playerTag, microphone, sprite, pixels, mastheadBlock } from './common.js';

export function renderPreview({ seasons, upcoming, preview, editions, currentPlayers }) {
  const at = buildAllTime(editions);
  applyPlayerColours(at, currentPlayers);
  const year = upcoming.season;
  const lastYear = at.honours[at.honours.length - 1];
  const runners = racecard(at, preview.runners);
  const ctx = {
    at, year, lastYear, seasons, runners, settings: preview.settings, trends: preview.trends.filter((t) => t.Trend && t.Detail),
    types: archetypes(at.editions[at.editions.length - 1].model),
  };

  document.title = `The Lansbury Gazette · ${year} preview`;
  document.getElementById('est').textContent = 'Printed before a vote was cast';
  mastheadBlock('preview', 'Season preview', year);
  document.getElementById('dateline').textContent = `Lansbury League ${roman(Number(year)) || year} · Season about to begin`;
  document.querySelector('.colophon p').textContent = 'Printed from last year’s results and a hunch. No Spotify API was harmed.';

  const build = [
    preview.settings.commentary ? ['commentary', 'Commentary', renderCommentary] : null,
    ['standing', 'The Table', renderTable],
    ['runners', 'Runners and Riders', renderRunners],
  ].filter(Boolean).map((section, i) => [...section, `Section ${'ABC'[i]}`]);
  clear(document.querySelector('.sitenav__list')).append(...build.map(([id, label]) => el('li', null, el('a', { href: `#${id}` }, label))));

  const sections = Object.fromEntries(build.map(([id, , fn, letter]) => [id, fn(ctx, letter)]));
  return { nodes: [renderFront(ctx), ...build.map(([id]) => sections[id].node)], sections };
}

function renderFront({ at, year, lastYear, runners, settings }) {
  const name = (p) => at.displayName(p);
  const sure = runners.filter((r) => !r.unconfirmed && !r.mystery).length;
  const more = runners.length > sure;
  const tile = (label, value, note, isName = false) => el('div', { class: 'tile', role: 'listitem' },
    el('p', { class: 'tile__label' }, label),
    el('p', { class: `tile__value${isName ? ' tile__value--name' : ''}` }, value),
    note ? el('p', { class: 'tile__note' }, note) : null);
  return el('section', { class: 'front front--preview', 'aria-labelledby': 'front-title' },
    el('h2', { class: 'front__headline', id: 'front-title' }, settings.headline || `The ${year} season is about to begin`),
    el('p', { class: 'front__standfirst' }, settings.standfirst || 'No results yet. Check back after the first round.'),
    el('div', { class: 'tiles', role: 'list' },
      settings.starts ? tile('First round', settings.starts, settings['starts note']) : null,
      tile('Defending champion', lastYear.champions.map(name).join(' & '), `won ${lastYear.season} by ${plural(lastYear.gap, 'point')}`, true),
      tile('Players', more ? `${sure}+` : String(sure), runners.some((r) => r.mystery) ? 'and maybe someone new' : more ? 'and maybe more' : 'all expected back'),
      tile('Leader', 'Everyone', 'level on 0 points', true),
      tile('Rounds', `0 of ${lastYear.totalRounds}`, 'going by last season'),
      tile('Songs to find', num(sure * lastYear.totalRounds), 'at least, so start thinking')));
}

/** Same voice as the round-by-round commentary, before there are any rounds. */
function renderCommentary({ settings, year, trends }, letter) {
  const { node, body } = sectionShell({ id: 'commentary', kicker: `${letter} · The Commentary Box`, title: [microphone(), 'Chat JohnPT Motson looks ahead'] });
  body.append(el('div', { class: 'preview-talk' }, settings.commentary.split(/\n\s*\n/).map((p) => el('p', null, p.trim()))),
    trends.length ? el('div', { class: 'trends' },
      el('h3', null, `${['', 'One', 'Two', 'Three', 'Four', 'Five', 'Six'][trends.length] || trends.length} key ${trends.length === 1 ? 'trend' : 'trends'}`),
      el('ol', null, trends.map((t) => el('li', null, el('h4', null, t.Trend), el('p', null, t.Detail))))) : '',
    el('p', { class: 'commentary__credit' }, `Written by AI from the results of the seasons before ${year}.`));
  return { node };
}

function renderTable({ at, year, lastYear, runners: all }, letter) {
  const runners = all.filter((r) => !r.mystery);
  const top = at.displayName(runners[0].player);
  const { node, body } = sectionShell({
    id: 'standing', kicker: `${letter} · The Table`, title: 'The table as it stands',
    standfirst: `${top} is top, in alphabetical order. Enjoy it, ${top}.`,
  });
  body.append(
    el('table', { class: 'whatif whatif--preview' },
      el('caption', { class: 'visually-hidden' }, `${year} standings before round 1, with last season’s finishing positions`),
      el('thead', null, el('tr', null,
        el('th', { scope: 'col' }, 'Pos'), el('th', { scope: 'col' }, 'Player'),
        el('th', { scope: 'col', class: 'num' }, 'Points'), el('th', { scope: 'col', class: 'num' }, `In ${lastYear.season}`))),
      el('tbody', null, runners.map((r) => el('tr', null,
        el('td', { class: 'whatif__pos' }, '1='),
        el('th', { scope: 'row' }, playerTag(at, r.player), r.unconfirmed ? el('span', { class: 'preview-doubt' }, ' if they return') : null),
        el('td', { class: 'num whatif__total' }, '0'),
        el('td', { class: 'num whatif__muted' }, r.place ? ordinal(r.place) : 'new'))))),
    el('p', { class: 'preview-soon' }, 'The race, the rounds, the voting, the awards and the quiz will all appear here once there’s something to put in them.'));
  return { node };
}

function renderRunners({ at, lastYear, runners, types, seasons }, letter) {
  const { node, body } = sectionShell({
    id: 'runners', kicker: `${letter} · The Form Guide`, title: 'Runners and riders',
    standfirst: [`Wins and podium finishes (top three, wins included) are from ${lastYear.season}. Form shows where each player finished in its last ${FORM} rounds, newest on the right. A dash means no song. The “if everyone had played” places are estimates from `,
      el('a', { href: seasonHref(seasons, lastYear.season, 'lair') }, 'the Statistician’s Lair'), '.'],
  });
  const fact = (label, value) => el('div', null, el('dt', null, label), el('dd', null, value));
  body.append(el('ul', { class: 'runners' }, runners.map((r) => el('li', { class: `runner${r.mystery ? ' runner--mystery' : ''}`, style: `--player:${colourVar(at, r.player)}` },
    el('div', { class: 'runner__head' },
      r.mystery ? el('span', { class: 'sprite', 'aria-hidden': 'true' }, pixels(QUESTION, { '#': '#f2d027' }))
        : types.get(r.player) ? sprite(types.get(r.player).key) : null,
      el('h3', { class: 'runner__name' }, at.displayName(r.player)),
      r.unconfirmed ? el('p', { class: 'runner__status' }, 'If they return') : null),
    el('p', { class: 'runner__verdict' }, r.verdict),
    r.mystery ? null : el('dl', { class: 'runner__facts' },
      fact(`In ${lastYear.season}`, r.place ? ordinal(r.place) : 'New'),
      fact('Wins', String(r.wins)),
      fact('Podiums', String(r.podiums)),
      fact('Best year', Number.isFinite(r.best) ? ordinal(r.best) : '–'),
      fact('Form', r.form.some(Boolean) ? r.form.map((f) => f ?? '–').join(' ') : 'None'))))));
  return { node };
}
