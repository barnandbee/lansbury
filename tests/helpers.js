import { readFileSync, existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { modelFromTexts } from '../src/data/model.js';

const dataDir = fileURLToPath(new URL('../data/', import.meta.url));
const read = (name) => (existsSync(dataDir + name) ? readFileSync(dataDir + name, 'utf8') : '');

export function loadRealModel() {
  return modelFromTexts({
    rounds: read('rounds.csv'),
    submissions: read('submissions.csv'),
    votes: read('votes.csv'),
    standings: read('standings.csv'),
    players: read('players.csv'),
    notes: read('round-notes.csv'),
    season: read('season.csv'),
    commentary: read('round-commentary.csv'),
    wipeouts: read('wipeouts.csv'),
    languages: read('languages.csv'),
  });
}
