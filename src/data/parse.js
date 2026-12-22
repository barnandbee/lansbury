// Turns raw CSV text into typed records. No DOM, no fetch: safe to run in Node.
import { csvParse } from 'd3-dsv';

/** Parse CSV text (with a header row) into plain objects. Handles quotes, commas and line breaks. */
export function parseCsv(text) {
  if (!text) return [];
  const clean = text.replace(/^\uFEFF/, '');
  return csvParse(clean).map((row) => {
    const out = {};
    for (const [k, v] of Object.entries(row)) out[k.trim()] = v ?? '';
    return out;
  });
}

const int = (v) => {
  const n = Number.parseInt(String(v ?? '').trim(), 10);
  return Number.isFinite(n) ? n : 0;
};
const yes = (v) => String(v ?? '').trim().toLowerCase() === 'yes';
const str = (v) => String(v ?? '').trim();

/**
 * Titles made of symbols buried in stacked accents sprawl over everything around them. Those are cut down
 * to their first few symbols, without the accents. Every other title is left exactly as it is.
 */
export function legible(title) {
  const text = str(title);
  if (!/\p{M}{4}/u.test(text)) return text;
  const first = text.replace(/[\p{M}\p{Script=Arabic}]/gu, '').trim().split(/\s+/)[0];
  return `${[...first].slice(0, 12).join('')}…`;
}

export function typeRounds(rows) {
  return rows
    .map((r) => ({
      round: int(r['Round']),
      theme: str(r['Theme']),
      description: str(r['Description']),
      status: str(r['Status']),
      completed: str(r['Status']).toLowerCase() === 'completed',
      date: str(r['Date (UTC)']) ? new Date(str(r['Date (UTC)'])) : null,
      submissionCount: int(r['Submissions']),
      playlist: str(r['Playlist']),
    }))
    .filter((r) => r.round > 0)
    .sort((a, b) => a.round - b.round);
}

export function typeSubmissions(rows) {
  return rows
    .map((r) => ({
      id: str(r['Submission ID']),
      round: int(r['Round']),
      theme: str(r['Theme']),
      rank: int(r['Rank']),
      submitter: str(r['Submitter']),
      track: legible(r['Track']),
      artist: legible(r['Artist']),
      album: legible(r['Album']),
      points: int(r['Points']),
      pointsBeforePenalty: int(r['Points before penalty']),
      voters: int(r['Voters']),
      didNotVote: yes(r['Submitter did not vote']),
      spotifyId: str(r['Spotify ID']),
      spotifyLink: str(r['Spotify link']),
      comment: str(r['Submitter comment']),
    }))
    .filter((s) => s.id && s.round > 0);
}

export function typeVotes(rows) {
  return rows
    .map((r) => ({
      id: str(r['Submission ID']),
      round: int(r['Round']),
      voter: str(r['Voter']),
      submitter: str(r['Submitter']),
      track: legible(r['Track']),
      artist: legible(r['Artist']),
      points: int(r['Points']),
      comment: str(r['Comment']),
    }))
    .filter((v) => v.id && v.voter);
}

export function typeStandings(rows) {
  return rows
    .map((r) => ({
      round: int(r['After round']),
      player: str(r['Player']),
      submitted: yes(r['Submitted']),
      didNotVote: yes(r['Did not vote']),
      roundPoints: int(r['Round points']),
      total: int(r['Total points']),
      position: int(r['Position']),
    }))
    .filter((s) => s.round > 0 && s.player);
}

/** Optional players.csv: Player,Display name[,Colour] */
export function typePlayers(rows) {
  return rows
    .map((r) => ({
      player: str(r['Player']),
      displayName: str(r['Display name']),
      colour: str(r['Colour'] ?? r['Color']),
      joinedAfter: Math.max(0, int(r['Joined after round']) || 0),
    }))
    .filter((p) => p.player);
}

/** Optional round-notes.csv: Round,Note */
export function typeNotes(rows) {
  return rows
    .map((r) => ({ round: int(r['Round']), note: str(r['Note']) }))
    .filter((n) => n.round > 0 && n.note);
}

/** Optional round-commentary.csv: Round,Commentary */
export function typeCommentary(rows) {
  return rows
    .map((r) => ({ round: int(r['Round']), text: str(r['Commentary']) }))
    .filter((c) => c.round > 0 && c.text);
}

/** Optional wipeouts.csv: Round,Player. Each row is a player wiped out in a wipeout round; a blank player means everyone survived it. */
export function typeWipeouts(rows) {
  return rows
    .map((r) => ({ round: int(r['Round']), player: str(r['Player']) }))
    .filter((w) => w.round > 0);
}

/** Optional quiz.csv: Player,Round,Commenter. The comment on that player's song to use in their quiz. */
export function typeQuiz(rows) {
  return rows
    .map((r) => ({ player: str(r['Player']), round: int(r['Round']), voter: str(r['Commenter']) }))
    .filter((q) => q.player && q.round > 0 && q.voter);
}

/** Optional languages.csv: Language,Track,Artist. Songs not listed are in English. A row with no track is one unnamed title. */
export function typeLanguages(rows) {
  return rows
    .map((r) => ({ language: str(r['Language']), track: legible(r['Track']), artist: legible(r['Artist']) }))
    .filter((l) => l.language);
}

/** Optional names.csv: Spotify ID,Track,Artist,Album. Readable names for a song whose own are not; a blank keeps the original. */
export function typeNames(rows) {
  return new Map(rows
    .map((r) => [str(r['Spotify ID']), Object.fromEntries(['track', 'artist', 'album']
      .map((k) => [k, str(r[k[0].toUpperCase() + k.slice(1)])]).filter(([, v]) => v))])
    .filter(([id]) => id));
}

/** season.csv: free-form `Setting,Value` rows, keyed by lower-cased setting name. */
export function typeSeason(rows) {
  const out = {};
  for (const r of rows) {
    const key = str(r['Setting']).toLowerCase();
    if (key) out[key] = str(r['Value']);
  }
  return out;
}

/**
 * The Spotify playlist id in a share link, embed link or URI, or null.
 * open.spotify.com/playlist/ID?si=…, open.spotify.com/embed/playlist/ID, spotify:playlist:ID
 */
export function spotifyPlaylistId(link) {
  const m = String(link ?? '').match(/(?:playlist[/:])([A-Za-z0-9]{10,40})/);
  return m ? m[1] : null;
}
