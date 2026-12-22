import { readFileSync, existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { csvFormat, csvParse } from 'd3-dsv';
import { modelFromTexts } from '../src/data/model.js';

const dataDir = fileURLToPath(new URL('../data/', import.meta.url));
export const read = (name) => (existsSync(dataDir + name) ? readFileSync(dataDir + name, 'utf8') : '');

/** Pass a season's folder (with its slash) for a past season; the default is the current one. */
export function loadRealModel(path = '') {
  return modelFromTexts(texts(path));
}

/**
 * The 2026 season as it stood with 49 of its 50 rounds played. The figures checked by hand in stats.test.js
 * are from then, and it covers what the page does while a round is still open.
 */
export function loadMidSeason() {
  const all = texts('');
  const keep = (text, column) => csvFormat(csvParse(text).filter((r) => r[column] !== '50'));
  return modelFromTexts({
    ...all,
    rounds: csvFormat(csvParse(all.rounds).map((r) => (r.Round === '50' ? { ...r, Status: 'In progress', Submissions: '0' } : r))),
    submissions: keep(all.submissions, 'Round'),
    votes: keep(all.votes, 'Round'),
    standings: keep(all.standings, 'After round'),
    commentary: keep(all.commentary, 'Round'),
    languages: keep(all.languages, 'Language').replace(/^Wingdings,.*$/m, 'Wingdings,,'),
  });
}

function texts(path) {
  return {
    rounds: read(path + 'rounds.csv'),
    submissions: read(path + 'submissions.csv'),
    votes: read(path + 'votes.csv'),
    standings: read(path + 'standings.csv'),
    players: read(path + 'players.csv'),
    notes: read(path + 'round-notes.csv'),
    season: read(path + 'season.csv'),
    commentary: read(path + 'round-commentary.csv'),
    wipeouts: read(path + 'wipeouts.csv'),
    languages: read(path + 'languages.csv'),
    quiz: read(path + 'quiz.csv'),
    names: read(path + 'names.csv'),
  };
}
