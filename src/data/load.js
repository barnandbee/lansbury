// Browser-only: fetch the CSVs at runtime. Everything else in src/data is DOM-free.
import { modelFromTexts } from './model.js';
import { parseCsv, typeSeason, typeStandings } from './parse.js';
import { readSeasons, pickSeason, wantsAllTime } from './seasons.js';

const REQUIRED = ['rounds', 'submissions', 'votes', 'standings'];
const OPTIONAL = { players: 'players', notes: 'round-notes', season: 'season', commentary: 'round-commentary', wipeouts: 'wipeouts', languages: 'languages', quiz: 'quiz', names: 'names' };

async function fetchText(url, optional) {
  const res = await fetch(url, { cache: 'no-cache' });
  if (!res.ok) {
    if (optional) return '';
    throw new Error(`Couldn't load ${url} (HTTP ${res.status})`);
  }
  const text = await res.text();
  // Some static hosts answer missing files with an HTML page.
  if (optional && /^\s*</.test(text)) return '';
  return text;
}

const DATA = `${import.meta.env.BASE_URL}data/`;

/**
 * Load the season named in the address (or the current one), along with the list of seasons and,
 * for a past season, who plays in the current one, so that returning players keep their colour.
 * ?season=all loads every season instead, as `editions`.
 */
export async function loadSeason(search = location.search) {
  const seasons = readSeasons(await fetchText(`${DATA}seasons.csv`, true).catch(() => ''));
  if (wantsAllTime(seasons, search)) {
    const editions = await Promise.all(seasons.map(async (s) => ({ season: s.season, model: await loadModel(`${DATA}${s.path}`) })));
    const settings = typeSeason(parseCsv(await fetchText(`${DATA}all-time.csv`, true).catch(() => '')));
    return { seasons, allTime: true, editions, settings, currentPlayers: editions[0].model.players };
  }
  const season = pickSeason(seasons, search);
  const past = seasons.length > 0 && season !== seasons[0];
  const [model, current] = await Promise.all([
    loadModel(`${DATA}${season.path}`),
    past ? fetchText(`${DATA}${seasons[0].path}standings.csv`, true).catch(() => '') : '',
  ]);
  const names = past ? typeStandings(parseCsv(current)).map((s) => s.player) : model.players;
  const currentPlayers = [...new Set(names)].sort((a, b) => a.localeCompare(b, 'en', { sensitivity: 'base' }));
  return { model, seasons, season, past, currentPlayers };
}

export async function loadModel(base = DATA) {
  const entries = await Promise.all([
    ...REQUIRED.map(async (name) => [name, await fetchText(`${base}${name}.csv`, false)]),
    ...Object.entries(OPTIONAL).map(async ([key, file]) => [key, await fetchText(`${base}${file}.csv`, true).catch(() => '')]),
  ]);
  return modelFromTexts(Object.fromEntries(entries));
}
