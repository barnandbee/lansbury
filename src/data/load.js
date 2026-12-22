// Browser-only: fetch the CSVs at runtime. Everything else in src/data is DOM-free.
import { modelFromTexts } from './model.js';

const REQUIRED = ['rounds', 'submissions', 'votes', 'standings'];
const OPTIONAL = { players: 'players', notes: 'round-notes', season: 'season', commentary: 'round-commentary', wipeouts: 'wipeouts', languages: 'languages' };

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

export async function loadModel(base = `${import.meta.env.BASE_URL}data/`) {
  const entries = await Promise.all([
    ...REQUIRED.map(async (name) => [name, await fetchText(`${base}${name}.csv`, false)]),
    ...Object.entries(OPTIONAL).map(async ([key, file]) => [key, await fetchText(`${base}${file}.csv`, true).catch(() => '')]),
  ]);
  return modelFromTexts(Object.fromEntries(entries));
}
