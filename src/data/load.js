// Browser-only: fetch the CSVs at runtime. Everything else in src/data is DOM-free.
import { modelFromTexts } from './model.js';
import { parseCsv, typeSeason, typeStandings } from './parse.js';
import { readSeasons, readUpcoming, pickSeason, wantsAllTime, wantsPreview } from './seasons.js';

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
 * ?season=all loads every season instead, as `editions`. So does the preview of a season that hasn't
 * started, which is written from how the others went.
 */
export async function loadSeason(search = location.search) {
  const list = await fetchText(`${DATA}seasons.csv`, true).catch(() => '');
  const seasons = readSeasons(list);
  const upcoming = readUpcoming(list);
  const everySeason = () => Promise.all(seasons.map(async (s) => ({ season: s.season, model: await loadModel(`${DATA}${s.path}`) })));
  if (wantsPreview(upcoming, search)) {
    const rows = async (name) => parseCsv(await fetchText(`${DATA}${upcoming.path}${name}.csv`, true).catch(() => ''));
    const [editions, settings, runners, caseFile] = await Promise.all([everySeason(), rows('preview'), rows('runners'), rows('case-file')]);
    return { seasons, upcoming, preview: { settings: typeSeason(settings), runners, caseFile }, editions, currentPlayers: editions[0].model.players };
  }
  if (wantsAllTime(seasons, search)) {
    const editions = await everySeason();
    const settings = typeSeason(parseCsv(await fetchText(`${DATA}all-time.csv`, true).catch(() => '')));
    return { seasons, upcoming, allTime: true, editions, settings, currentPlayers: editions[0].model.players };
  }
  const season = pickSeason(seasons, search);
  const past = seasons.length > 0 && season !== seasons[0];
  const [model, current] = await Promise.all([
    loadModel(`${DATA}${season.path}`),
    past ? fetchText(`${DATA}${seasons[0].path}standings.csv`, true).catch(() => '') : '',
  ]);
  const names = past ? typeStandings(parseCsv(current)).map((s) => s.player) : model.players;
  const currentPlayers = [...new Set(names)].sort((a, b) => a.localeCompare(b, 'en', { sensitivity: 'base' }));
  return { model, seasons, upcoming, season, past, currentPlayers };
}

export async function loadModel(base = DATA) {
  const entries = await Promise.all([
    ...REQUIRED.map(async (name) => [name, await fetchText(`${base}${name}.csv`, false)]),
    ...Object.entries(OPTIONAL).map(async ([key, file]) => [key, await fetchText(`${base}${file}.csv`, true).catch(() => '')]),
  ]);
  return modelFromTexts(Object.fromEntries(entries));
}
