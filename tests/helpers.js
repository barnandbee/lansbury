import { readFileSync, existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { modelFromTexts } from '../src/data/model.js';

const dataDir = fileURLToPath(new URL('../data/', import.meta.url));
export const read = (name) => (existsSync(dataDir + name) ? readFileSync(dataDir + name, 'utf8') : '');

/** Pass a season's folder (with its slash) for a past season; the default is the current one. */
export function loadRealModel(path = '') {
  return modelFromTexts({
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
  });
}
