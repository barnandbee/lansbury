import '@fontsource-variable/source-serif-4/opsz.css';
import '@fontsource-variable/source-serif-4/opsz-italic.css';
import '@fontsource/playfair-display/700.css';
import '@fontsource/playfair-display/900.css';
import '@fontsource/oswald/500.css';
import '@fontsource-variable/libre-franklin';
// The old mastheads. Browsers only fetch the one that's on the page.
import '@fontsource/jost/800.css';
import '@fontsource/anton/400.css';
import '@fontsource/unifrakturcook/700.css';
import '@fontsource/spicy-rice/400.css';
import '@fontsource/londrina-solid/400.css';
import '@fontsource/sansita/400.css';
import '@fontsource/sansita/400-italic.css';
import '@fontsource/sansita/700.css';
import '@fontsource/sansita/700-italic.css';
// Nu-Metal
import '@fontsource/rubik-distressed/400.css';
import '@fontsource/teko/500.css';
import '@fontsource/chakra-petch/400.css';
import '@fontsource/chakra-petch/400-italic.css';
import '@fontsource/chakra-petch/600.css';
import '@fontsource/chakra-petch/700.css';
// 80s Synth Pop
import '@fontsource/monoton/400.css';
import '@fontsource/audiowide/400.css';
import '@fontsource/jost/400.css';
import '@fontsource/jost/400-italic.css';
import '@fontsource/jost/600.css';
import '@fontsource/jost/800-italic.css';
import './styles.css';
import './quiz/scenes.css';
import './theme/acid-jazz.css';
import './theme/loud.css';
import './theme/nu-metal.css';
import './theme/synth-pop.css';

import { loadSeason } from './data/load.js';
import { checkConsistency } from './data/validate.js';
import { summary } from './data/stats.js';
import { applyPlayerColours } from './theme/colours.js';
import { initThemeToggle } from './theme/theme.js';
import { el, clear } from './util/dom.js';
import { date, roman } from './util/format.js';
import { renderFront } from './sections/front.js';
import { renderRace } from './sections/race.js';
import { renderRounds } from './sections/rounds.js';
import { renderVotes } from './sections/votes.js';
import { renderPlayers } from './sections/players.js';
import { renderAwards } from './sections/awards.js';
import { renderArchive } from './sections/archive.js';
import { renderLair } from './sections/lair.js';
import { renderAllTime } from './sections/alltime.js';
import { renderPreview } from './sections/preview.js';
import { setNameplate } from './sections/nameplate.js';
import { mastheadBlock, pixels } from './sections/common.js';
import { renderQuiz } from './sections/quiz.js';
import { QUESTION } from './data/quiz-sprites.js';
import { seasonHref, wantsQuiz } from './data/seasons.js';

initThemeToggle(document.getElementById('theme-toggle'));

async function start() {
  const main = document.getElementById('main');
  let model;
  let edition;
  try {
    edition = await loadSeason();
    model = edition.model;
  } catch (err) {
    clear(main).append(el('div', { class: 'error', role: 'alert' },
      el('h2', { class: 'section__title' }, 'Stop the presses'),
      el('p', null, 'The league data couldn’t be loaded. Check that the CSV files are in the data/ folder.'),
      el('pre', null, String(err?.message || err))));
    return;
  }

  if (edition.allTime || edition.preview) {
    seasonTabs(edition);
    const page = edition.preview ? renderPreview(edition) : renderAllTime(edition);
    clear(main).append(...page.nodes);
    setupRouting(page.sections);
    setupNavHighlight();
    return;
  }

  applyPlayerColours(model, edition.currentPlayers);
  if (wantsQuiz(location.search)) {
    seasonTabs({ ...edition, season: null, quiz: true });
    clear(main).append(renderQuiz(edition));
    return;
  }
  const s = summary(model);
  const year = Number(edition.season.season) || model.rounds[0]?.date?.getUTCFullYear?.() || new Date().getFullYear();
  setUpMasthead(edition, model, year);
  document.getElementById('dateline').textContent = [
    `Lansbury League ${roman(year)}`,
    s.lastScoredRound ? `Standings after round ${s.lastScoredRound} of ${s.totalRounds}` : 'Season about to begin',
  ].join(' · ');

  clear(main);

  // Startup check: the files should agree with each other. Show (don't hide) any problems.
  const check = checkConsistency(model);
  if (!check.ok) {
    main.append(el('div', { class: 'notice', role: 'status' },
      el('strong', null, '⚠ Corrections: the data files disagree with each other.'),
      el('ul', null, check.issues.slice(0, 5).map((t) => el('li', null, t))),
      check.issues.length > 5 ? el('p', null, `…and ${check.issues.length - 5} more.`) : null));
    console.warn('Data consistency issues:', check.issues);
  }

  const sections = {};
  main.append(renderFront(model, s, { quiz: !edition.past && edition.seasons[0].quizOpen }));
  const build = [
    ['race', renderRace], ['rounds', renderRounds], ['votes', renderVotes],
    ['players', renderPlayers], ['awards', renderAwards], ['archive', renderArchive],
    ['lair', renderLair],
  ];
  for (const [id, fn] of build) {
    try {
      sections[id] = fn(model);
    } catch (err) {
      console.error(`Section ${id} failed`, err);
      sections[id] = { node: el('section', { class: 'section', id }, el('p', { class: 'error' }, `This section couldn’t be printed: ${err.message}`)) };
    }
    main.append(sections[id].node);
  }

  setupRouting(sections);
  setupNavHighlight();
}

/** The parts of the page shell that change with the season. */
function setUpMasthead(edition, model, year) {
  const { season, past } = edition;
  document.title = `The Lansbury Gazette · Lansbury League ${roman(year)}`;
  const first = model.rounds.find((r) => r.date)?.date;
  if (past) {
    // Past seasons get their own version of the masthead, so nobody mistakes them for this year.
    document.getElementById('est').textContent = first ? `First printed ${date(first)}` : 'From the archives';
    mastheadBlock('archive', 'Archive', String(year));
  }
  setNameplate(model.masthead);
  for (const a of document.querySelectorAll('.colophon a[href^="data/"]')) {
    a.setAttribute('href', a.getAttribute('href').replace('data/', `data/${season.path}`));
  }
  seasonTabs(edition);
}

/** The bar along the top: the season to come, one tab per season, then the all-time page. Hidden when there's only one season. */
function seasonTabs({ seasons, upcoming, season, allTime, quiz, preview }) {
  if (seasons.length < 2 && !upcoming) return;
  const tabs = document.getElementById('seasons');
  tabs.hidden = false;
  tabs.classList.toggle('seasons--many', Boolean(upcoming));
  // The quiz sits after the seasons, as an icon, once seasons.csv says it's open.
  const quizTab = seasons[0].quizOpen || quiz
    ? el('li', { class: 'seasons__quiz' }, el('a', { href: '?season=quiz', 'aria-current': quiz ? 'page' : null, 'aria-label': `${seasons[0].season} quiz`, title: 'Quiz' },
      pixels(QUESTION, { '#': 'currentColor' }))) : null;
  const next = upcoming ? el('li', null, el('a', { href: `?season=${encodeURIComponent(upcoming.season)}`, 'aria-current': preview ? 'page' : null },
    upcoming.season, el('span', { class: 'seasons__now' }, ' preview'))) : null;
  clear(tabs.querySelector('ul')).append(...(next ? [next] : []), ...seasons.map((s, i) => el('li', null,
    el('a', { href: seasonHref(seasons, s.season), 'aria-current': s === season ? 'page' : null },
      s.season, i || upcoming ? null : el('span', { class: 'seasons__now' }, ' this year')))), ...(quizTab ? [quizTab] : []),
  el('li', { class: 'seasons__all' }, el('a', { href: '?season=all', 'aria-current': allTime ? 'page' : null }, 'All', el('span', { class: 'seasons__time' }, ' time'))));
}

function parseHash() {
  const raw = decodeURIComponent(location.hash.replace(/^#/, ''));
  const [section, ...rest] = raw.split('/');
  return { section, arg: rest.join('/') };
}

function setupRouting(sections) {
  const go = (scroll) => {
    const { section, arg } = parseHash();
    const target = sections[section];
    if (!target) return;
    if (arg && target.show) target.show(arg);
    if (scroll) target.node.scrollIntoView({ block: 'start' });
  };
  window.addEventListener('hashchange', () => go(true));
  if (location.hash) requestAnimationFrame(() => go(true));
}

function setupNavHighlight() {
  const links = [...document.querySelectorAll('.sitenav__list a')];
  const byId = new Map(links.map((a) => [a.getAttribute('href').slice(1), a]));
  const visible = new Map();
  const io = new IntersectionObserver((entries) => {
    for (const e of entries) visible.set(e.target.id, e.isIntersecting ? e.intersectionRatio : 0);
    let best = null;
    let bestRatio = 0;
    for (const [id, r] of visible) if (r > bestRatio) { best = id; bestRatio = r; }
    for (const [id, a] of byId) {
      if (id === best) a.setAttribute('aria-current', 'true');
      else a.removeAttribute('aria-current');
    }
  }, { rootMargin: '-60px 0px -40% 0px', threshold: [0, 0.1, 0.3, 0.6] });
  for (const id of byId.keys()) {
    const node = document.getElementById(id);
    if (node) io.observe(node);
  }
}

start();
