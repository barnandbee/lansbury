import { describe, it, expect } from 'vitest';
import { loadMidSeason, loadRealModel, read } from './helpers.js';
import { modelFromTexts } from '../src/data/model.js';
import {
  summary, raceSeries, roundDetail, voteMatrix, allProfiles, archiveRows, uniqueLinks, playerProfile,
} from '../src/data/stats.js';
import { finishCounts } from '../src/data/stats.js';
import { NAMEPLATES } from '../src/sections/nameplate.js';
import { computeAwards } from '../src/data/awards.js';
import { archetypes, CATALOGUE, FALLBACK } from '../src/data/archetypes.js';
import { CHARACTERS } from '../src/data/lansbury.js';
import { scoreText, scrabbleTops, layOut, VALUES } from '../src/data/scrabble.js';
import { BADGES, FRAMES, drawBadge } from '../src/data/badges.js';
import { SPRITES, PIXELS, MICROPHONE } from '../src/data/sprites.js';
import { legible, parseCsv, spotifyPlaylistId } from '../src/data/parse.js';
import { titleWords, initials, cleanTitle, firstChar, zerosGiven, winGaps, withoutPenalties, fullAttendance, pointsPerVote, titleLanguages, INVENTED, NO_WORDS } from '../src/data/trivia.js';

const model = loadMidSeason();

describe('parsing', () => {
  it('copes with quoted commas, curly quotes, emoji and line breaks', () => {
    const rows = parseCsv('\uFEFFA,B\n"x, y","line one\nline two 🎶 “quoted”"\n');
    expect(rows).toEqual([{ A: 'x, y', B: 'line one\nline two 🎶 “quoted”' }]);
  });

  it('reads every row of every file', () => {
    expect(model.rounds.length).toBe(50);
    expect(model.submissions.length).toBe(476);
    expect(model.votes.length).toBe(3726);
    expect(model.standings.length).toBe(539);
    expect(model.players.length).toBe(11);
  });

  it('keeps multi-line round descriptions intact', () => {
    expect(model.roundByNumber.get(13).description).toContain('65 pence');
    expect(model.roundByNumber.get(13).description).toContain('\n');
  });
});

describe('summary and race', () => {
  it('knows where the season stands', () => {
    const s = summary(model);
    expect(s.lastScoredRound).toBe(49);
    expect(s.totalRounds).toBe(50);
    expect(s.leaders.map((r) => r.player)).toEqual(['jonnyleslie89']);
    expect(s.gap).toBe(12);
    expect(s.inProgress.map((r) => r.round)).toEqual([50]);
  });

  it('builds one 49-point series per player with gaps to the leader', () => {
    const series = raceSeries(model);
    expect(series).toHaveLength(11);
    for (const s of series) expect(s.values).toHaveLength(49);
    const jonny = series.find((s) => s.player === 'jonnyleslie89');
    expect(jonny.values.at(-1)).toMatchObject({ total: 1011, position: 1, gap: 0 });
    const bewm2 = series.find((s) => s.player === 'bewm2');
    expect(bewm2.values.at(-1).gap).toBe(12);
  });
});

describe('rounds', () => {
  it('handles the in-progress round with no songs', () => {
    const r = roundDetail(model, 50);
    expect(r.hasData).toBe(false);
    expect(r.songs).toEqual([]);
    expect(r.margin).toBeNull();
    expect(r.completed).toBe(false);
  });

  it('flags no-vote penalties in round 49', () => {
    const r = roundDetail(model, 49);
    expect(r.penalties.map((s) => s.submitter).sort()).toEqual(['James Spizer', 'Sean']);
    const sean = r.songs.find((s) => s.submitter === 'Sean');
    expect(sean.penalty).toBe(24);
    expect(r.notes.length).toBeGreaterThan(0);
  });

  it('returns null for a round that does not exist', () => {
    expect(roundDetail(model, 99)).toBeNull();
  });
});

describe('who votes for whom', () => {
  const m = voteMatrix(model);

  it('has an empty diagonal', () => {
    for (const p of model.players) expect(m.get(p, p)).toBeNull();
  });

  it('adds up to every point handed out', () => {
    const total = m.cells.reduce((t, c) => t + c.points, 0);
    const votes = model.votes.reduce((t, v) => t + v.points, 0);
    expect(total).toBe(votes);
  });

  it('counts shared rounds only where the voter voted and the submitter submitted', () => {
    const c = m.get('Olivia', 'jonnyleslie89');
    const oliviaVoted = model.rounds.filter((r) => model.didVote(r.round, 'Olivia')).length;
    expect(c.sharedRounds).toBeLessThanOrEqual(oliviaVoted);
    expect(c.sharedRounds).toBeGreaterThan(0);
    expect(c.perRound).toBeCloseTo(c.points / c.sharedRounds);
  });
});

describe('player profiles', () => {
  const profiles = allProfiles(model);
  const get = (p) => profiles.find((x) => x.player === p);

  it('counts rounds played from submissions, not from the calendar', () => {
    expect(get('Sean').roundsPlayed).toBe(37);
    // Olivia submitted in rounds 1, 3–8 and 11–13, then left.
    expect(get('Olivia').roundsPlayed).toBe(10);
    expect(get('Olivia').lastRound).toBe(13);
  });

  it('matches final totals and positions', () => {
    expect(get('jonnyleslie89')).toMatchObject({ total: 1011, position: 1 });
    expect(get('Olivia')).toMatchObject({ total: 141, position: 11 });
  });

  it('averages over rounds played only', () => {
    const o = get('Olivia');
    expect(o.averagePoints).toBeCloseTo(141 / 10);
  });

  it('records no-vote penalties', () => {
    expect(get('Sean').penalties).toContain(49);
    expect(get('Sean').penaltyPointsLost).toBeGreaterThanOrEqual(24);
  });

  it('labels voting style relative to the league', () => {
    const labels = new Set(profiles.filter((p) => p.style).map((p) => p.style.label));
    expect(labels).toEqual(new Set(['spreader', 'balanced', 'piler']));
  });

  it('sorts profiles by league position', () => {
    expect(profiles.map((p) => p.position)).toEqual([...profiles.map((p) => p.position)].sort((a, b) => a - b));
  });
});

describe('awards', () => {
  const awards = computeAwards(model);
  const get = (k) => awards.find((a) => a.key === k);

  it('produces the core awards with figures', () => {
    for (const k of ['song-of-the-year', 'crowd-pleaser', 'biggest-vote', 'spreader', 'most-discussed', 'repeat-artist', 'closest-round', 'wipeout']) {
      expect(get(k), k).toBeTruthy();
      expect(get(k).entries.length, k).toBeGreaterThan(0);
      for (const e of get(k).entries) expect(e.figure, k).toBeTruthy();
    }
  });

  it('names the highest-scoring song', () => {
    const max = Math.max(...model.submissions.map((s) => s.points));
    expect(get('song-of-the-year').entries[0].figure).toBe(`${max} points`);
  });

  it('reports ties for most repeated artist', () => {
    const artists = get('repeat-artist').entries.map((e) => e.artist).sort();
    expect(artists).toEqual(['David Bowie', 'Queen', 'The Beatles']);
    expect(get('repeat-artist').more).toBe(0);
  });

  it('finds the biggest wipeout', () => {
    const w = get('wipeout').entries[0];
    // kevinpaldano's "Wrestling" earned 28 in round 20 but scored 0.
    expect(w.player).toBe('kevinpaldano');
    expect(w.figure).toBe('28 points lost');
  });

  const places = (k) => get(k).podium.map((step) => step.entries.map((e) => e.song?.track ?? e.player));

  it('puts the biggest wipeouts on a podium, sharing tied places', () => {
    expect(places('wipeout')).toEqual([['Wrestling'], ['Spooky'], ['Mr. Blue Sky', '368']]);
  });

  it('puts the chattiest voters on a podium', () => {
    expect(places('chattiest')).toEqual([['Alex'], ['bewm2'], ['Georgia MH']]);
  });

  it('awards most podiums, top three', () => {
    expect(places('most-podiums')).toEqual([['bewm2'], ['jonnyleslie89', 'coultoncm'], ['kevinpaldano']]);
    expect(get('most-podiums').podium[0].entries[0].figure).toBe('25 podiums');
  });

  it('awards The Distant Second, top three', () => {
    expect(get('distant-second').title).toBe('The Distant Second');
    expect(places('distant-second')).toEqual([['coultoncm'], ['bewm2'], ['James Spizer']]);
  });

  it('keeps every tied winner, with the overflow in extra', () => {
    expect(get('crowd-pleaser').entries).toHaveLength(3);
    expect(get('crowd-pleaser').extra).toHaveLength(13);
    expect(get('closest-round').extra).toHaveLength(7);
  });

  it('lists everyone who ever led the league, with weeks on top', () => {
    const r = get('weeks-top').ranking;
    expect(r.map((d) => [d.player, d.value])).toEqual([
      ['bewm2', 23], ['James Spizer', 15], ['jonnyleslie89', 9], ['kevinpaldano', 2], ['Olivia', 1], ['bheaton10', 1],
    ]);
    // 49 rounds, plus two with joint leaders (43 and 45).
    expect(r.reduce((t, d) => t + d.value, 0)).toBe(51);
    expect(r.find((d) => d.player === 'jonnyleslie89').detail).toMatch(/top now$/);
  });

  it('lists the songs behind repeated maximum votes', () => {
    const e = get('biggest-vote').entries[0];
    expect(e.showSongs).toBe(true);
    expect(e.songs.map((s) => s.track)).toHaveLength(3);
  });
});

describe('archive', () => {
  it('has a row per submission', () => {
    expect(archiveRows(model)).toHaveLength(476);
  });

  it('gives one Spotify link per track, in round order', () => {
    const links = uniqueLinks(archiveRows(model));
    expect(links).toHaveLength(473); // three songs were submitted twice
    expect(links[0]).toBe(model.subsByRound.get(1)[0].spotifyLink);
  });
});

describe('empty and partial data', () => {
  it('does not break with only a rounds file', () => {
    const m = modelFromTexts({
      rounds: 'Round,Theme,Description,Status,Date (UTC),Submissions,Playlist\n1,Test,,In progress,,0,\n',
      submissions: '', votes: '', standings: '',
    });
    expect(summary(m).lastScoredRound).toBe(0);
    expect(raceSeries(m)).toEqual([]);
    expect(roundDetail(m, 1).hasData).toBe(false);
    expect(computeAwards(m)).toEqual([]);
    expect(allProfiles(m)).toEqual([]);
  });

  it('uses display names from players.csv when present', () => {
    const m = modelFromTexts({
      rounds: '', submissions: '', votes: '',
      standings: 'After round,Player,Submitted,Did not vote,Round points,Total points,Position\n1,bewm2,Yes,No,5,5,1\n',
      players: 'Player,Display name\nbewm2,Ben\n',
    });
    expect(m.displayName('bewm2')).toBe('Ben');
    expect(m.displayName('someone-else')).toBe('someone-else');
  });
});

describe('the statistician’s lair', () => {
  it('cleans version tags and featured credits from titles', () => {
    expect(cleanTitle('Tie Your Mother Down - Remastered 2011')).toBe('Tie Your Mother Down');
    expect(cleanTitle('Crazy In Love (feat. JAY-Z)')).toBe('Crazy In Love');
    expect(cleanTitle("I'm Gonna Be (500 Miles)")).toBe("I'm Gonna Be (500 Miles)");
  });

  it('finds first letters, ignoring accents and punctuation', () => {
    expect(firstChar('À tout à l’heure')).toBe('A');
    expect(firstChar('"Heroes"')).toBe('H');
    expect(firstChar('2000 Miles')).toBe('#');
  });

  it('ranks title words without filler', () => {
    const w = titleWords(model);
    expect(w.top).toHaveLength(10);
    expect(w.top[0]).toEqual({ word: 'love', count: 16 });
    expect(w.top.map((d) => d.word)).not.toContain('the');
    expect(w.filler[0]).toEqual({ word: 'the', count: 60 });
  });

  it('counts first letters of songs and artists', () => {
    const i = initials(model);
    expect(i.songs.most).toEqual([{ letter: 'S', count: 59 }]);
    expect(i.songs.least).toEqual([{ letter: 'Z', count: 1 }]);
    expect(i.songs.never).toEqual(['X']);
    expect(i.artists.most).toEqual([{ letter: 'B', count: 38 }]);
    expect(i.artists.theCount).toBe(53);
    expect(i.artists.tWithThe).toBe(74);
  });

  it('counts zeros only in rounds each player voted in', () => {
    const z = zerosGiven(model);
    expect(z[0]).toMatchObject({ player: 'James Spizer', zeros: 90, eligible: 412, rounds: 47 });
    expect(z.find((d) => d.player === 'bewm2')).toMatchObject({ zeros: 11, rounds: 49 });
    // Sean submitted 37 times but voted in only 32 of those rounds.
    expect(z.find((d) => d.player === 'Sean').rounds).toBe(32);
  });
});

describe('season playlist', () => {
  it('reads the playlist id from share links, embed links and URIs', () => {
    const id = '2P4L30ruzC4vxRjtoxBuon';
    expect(spotifyPlaylistId(`https://open.spotify.com/playlist/${id}?si=3e7d8e8951f546ea`)).toBe(id);
    expect(spotifyPlaylistId(`https://open.spotify.com/embed/playlist/${id}?utm_source=generator`)).toBe(id);
    expect(spotifyPlaylistId(`spotify:playlist:${id}`)).toBe(id);
    expect(spotifyPlaylistId('https://open.spotify.com/track/5FVd6KXrgO9B3JPmC8OPst')).toBeNull();
    expect(spotifyPlaylistId('')).toBeNull();
  });

  it('comes from data/season.csv', () => {
    const model = loadMidSeason();
    expect(model.seasonPlaylist.embed).toBe('https://open.spotify.com/embed/playlist/2P4L30ruzC4vxRjtoxBuon');
  });

  it('gives every season its own', () => {
    const ids = ['', '2025/', '2024/', '2023/', '2022/'].map((path) => loadRealModel(path).seasonPlaylist?.id);
    expect(ids.every(Boolean)).toBe(true);
    expect(new Set(ids).size).toBe(5);
  });

  it('is simply absent without season.csv', () => {
    const model = modelFromTexts({ rounds: 'ID,Created,Name,Description,Playlist URL\n', submissions: '', votes: '', standings: '' });
    expect(model.seasonPlaylist).toBeNull();
  });
});

describe('round commentary', () => {
  const model = loadMidSeason();
  it('covers every completed round, and only those', () => {
    expect([...model.commentary.keys()].sort((a, b) => a - b)).toEqual(model.scoredRounds);
  });
  it('reaches the round view, and round 50 has none yet', () => {
    expect(roundDetail(model, 49).commentary).toMatch(/He's 31/);
    expect(roundDetail(model, 50).commentary).toBeNull();
  });
});

describe('song of the year podium', () => {
  it('gives gold, silver and a shared bronze', () => {
    const a = computeAwards(loadMidSeason()).find((x) => x.key === 'song-of-the-year');
    expect(a.medals).toBe(true);
    expect(a.podium.map((p) => [p.value, p.entries.map((e) => e.song.track)])).toEqual([
      [42, ['Bye Bye Bye']],
      [36, ["C'est la Vie"]],
      [35, ['Lights Burn Dimmer', 'Yes - Full Version']],
    ]);
  });
});

describe('a divided populus', () => {
  it('ranks songs by points per vote and keeps ties for fifth', () => {
    const top = pointsPerVote(loadMidSeason());
    expect(top.map((d) => [d.place, d.song.track, d.points, d.votes])).toEqual([
      [1, 'Bye Bye Bye', 42, 7], [2, 'All Your Kayfabe Friends', 26, 5], [3, 'Sheila', 34, 7],
      [4, '50 Ways to Leave Your Lover', 23, 5], [5, 'MOOO!', 31, 7], [5, 'CAN WE IGNORE IT? :(', 31, 7],
    ]);
    expect(top.map((d) => d.tied)).toEqual([false, false, false, false, true, true]);
  });
});

describe('languages covered', () => {
  const m = loadMidSeason();
  it('tags only songs that are in the data', () => {
    const songs = new Set(m.submissions.map((s) => `${s.track}|${s.artist}`));
    expect(m.languages.filter((l) => l.track && !songs.has(`${l.track}|${l.artist}`))).toEqual([]);
  });
  it('accounts for every song', () => {
    const l = titleLanguages(m);
    const rows = m.languages.filter((d) => d.track);
    const tagged = new Set(rows.map((d) => `${d.track}|${d.artist}`));
    const songs = m.submissions.filter((x) => tagged.has(`${x.track}|${x.artist}`));
    const mixed = rows.filter((d) => d.language === 'English').length;
    expect(l.english).toBe(m.submissions.length - songs.length + mixed);
    expect(l.others[0].language).toBe('Spanish');
    expect(l.doubles).toEqual(expect.arrayContaining(['Hoppípolla', 'C.E.A.R.T.A']));
    expect(l.others.slice(-2).map((d) => d.language)).toEqual([NO_WORDS, INVENTED]);
    expect(l.languages).toBe(1 + l.others.length - 2);
    expect(l.others.find((d) => d.language === 'Olde English').titles).toEqual(['Greensleeves']);
    expect(l.others.find((d) => d.language === 'Wingdings').count).toBe(1);
  });
  it('swaps an unnamed title for a real one', () => {
    const s = { ...m.submissions[0], track: '✌︎☼︎' };
    const l = titleLanguages({ ...m, submissions: [...m.submissions, s] });
    expect(l.others.find((d) => d.language === 'Wingdings')).toMatchObject({ count: 1, titles: ['✌︎☼︎'] });
  });
});

describe('waiting for a number two', () => {
  const g = winGaps(loadMidSeason());
  it('finds the longest gap between wins', () => {
    expect(g.gaps.slice(0, 3).map((d) => [d.player, d.gap, d.from, d.to])).toEqual([
      ['Alex', 35, 9, 44], ['James Spizer', 34, 2, 36], ['bheaton10', 22, 5, 27],
    ]);
  });
  it('lists one-win players as still waiting', () => {
    expect(g.waiting).toEqual([{ player: 'Daniel Anselm', since: 17, rounds: 32 }]);
  });
});

describe('totals without no-vote penalties', () => {
  const rows = withoutPenalties(loadMidSeason());
  it('hands the lost points back', () => {
    const c = rows.find((r) => r.player === 'coultoncm');
    expect([c.actual, c.lost, c.total, c.actualPlace, c.place]).toEqual([863, 81, 944, 7, 3]);
    expect(rows.reduce((t, r) => t + r.lost, 0)).toBe(352);
  });
  it('leaves the top two alone', () => {
    expect(rows.slice(0, 2).map((r) => [r.player, r.place])).toEqual([['jonnyleslie89', 1], ['bewm2', 2]]);
  });  it('estimates a full-attendance season without creating points', () => {
    const model = loadMidSeason();
    const full = fullAttendance(model);
    const sum = [...full.values()].reduce((t, x) => t + x, 0);
    expect(sum).toBeCloseTo(20 * model.players.length * model.scoredRounds.length, 6);
    // Ever-present players still move, because absent voters and absent songs are filled in.
    expect(rows.map((r) => [r.player, Math.round(r.full), r.fullPlace]).sort((a, b) => a[2] - b[2]).slice(0, 3))
      .toEqual([['bewm2', 1061, 1], ['coultoncm', 1054, 2], ['jonnyleslie89', 1044, 3]]);
    const olivia = rows.find((r) => r.player === 'Olivia');
    expect(olivia.full).toBeGreaterThan(800);
  });
});

describe('varied fareed and dog ate my ballot', () => {
  const awards = computeAwards(loadMidSeason());
  const get = (k) => awards.find((a) => a.key === k);
  it('names the most variable scorer', () => {
    expect(get('varied').entries.map((e) => e.player)).toEqual(['Sean']);
    expect(get('steady').entries.map((e) => e.player)).toEqual(['Alex']);
  });
  it('puts the forgetful on a podium', () => {
    expect(get('forgetful').podium.map((p) => [p.value, p.entries.map((e) => e.player).sort()])).toEqual([
      [5, ['Sean']], [4, ['coultoncm']], [3, ['Daniel Anselm', 'Olivia']],
    ]);
  });
});

describe('joining after the first round', () => {
  const model = loadRealModel('2022/');
  it('is not counted as a miss', () => {
    expect(playerProfile(model, 'Alex')).toMatchObject({ joinedAfter: 1, missedRounds: [], roundsPlayed: 19, roundsAvailable: 20 });
    expect(roundDetail(model, 1).absent).not.toContain('Alex');
    expect(roundDetail(model, 1).notYetJoined).toEqual(['Alex', 'bheaton10']);
    expect(roundDetail(model, 2).notYetJoined).toEqual(['bheaton10']);
    const awards = computeAwards(model);
    expect(awards.find((a) => a.key === 'no-show').absences.rows.map((d) => d.player)).not.toContain('Alex');
    expect(awards.find((a) => a.key === 'ever-present').attendance.rows.find((d) => d.player === 'Alex'))
      .toMatchObject({ rounds: 19, note: 'Joined after round 1. Voted every round too' });
  });
  it('still counts rounds missed after joining', () => {
    expect(playerProfile(model, 'bheaton10')).toMatchObject({ joinedAfter: 9, roundsPlayed: 2, missedRounds: [11, 13, 14, 15, 16, 17, 18, 19, 20] });
    expect(computeAwards(model).find((a) => a.key === 'no-show').absences.rows.find((d) => d.player === 'bheaton10')).toMatchObject({ value: 9, joinedAfter: 9 });
  });
  it('changes nothing for a season without players.csv', () => {
    expect(loadMidSeason().players.every((p) => loadMidSeason().joinedAfter(p) === 0)).toBe(true);
  });
});

describe('dog ate my entire music league app', () => {
  const a = computeAwards(loadMidSeason()).find((x) => x.key === 'no-show');
  it('tallies rounds without a song, most first', () => {
    expect(a.absences.rows[0]).toMatchObject({ player: 'Olivia', value: 39 });
    expect(a.absences.rows.find((d) => d.player === 'Sean').value).toBe(12);
    expect(a.absences.rounds).toHaveLength(49);
  });
  it('lists only players who missed a round', () => {
    expect(a.absences.rows).toHaveLength(7);
    expect(a.absences.rows.every((d) => d.value > 0)).toBe(true);
  });
  it('puts the ever-present in their own award next', () => {
    const all = computeAwards(loadMidSeason());
    const keys = all.map((x) => x.key);
    expect(keys.indexOf('ever-present')).toBe(keys.indexOf('no-show') + 1);
    const ev = all.find((x) => x.key === 'ever-present').attendance;
    expect(ev.total).toBe(49);
    expect(ev.rows.map((d) => [d.player, d.votedEvery])).toEqual([
      ['Alex', true], ['bewm2', true], ['Georgia MH', false], ['jonnyleslie89', true],
    ]);
  });
  it('sits right after Dog Ate My Ballot', () => {
    const keys = computeAwards(loadMidSeason()).map((x) => x.key);
    expect(keys.indexOf('no-show')).toBe(keys.indexOf('forgetful') + 1);
  });
});

describe('serial winner podium', () => {
  it('ranks the top three by wins', () => {
    const a = computeAwards(loadMidSeason()).find((x) => x.key === 'most-wins');
    expect(a.podium.map((p) => [p.value, p.entries.map((e) => e.player).sort()])).toEqual([
      [9, ['jonnyleslie89']], [7, ['Sean']], [6, ['Georgia MH', 'bewm2']],
    ]);
  });
});

describe('archetypes', () => {
  const model = loadMidSeason();
  const types = archetypes(model);
  it('gives every player a different archetype', () => {
    expect(types.size).toBe(model.players.length);
    const keys = [...types.values()].map((t) => t.key);
    expect(new Set(keys).size).toBe(keys.length);
  });
  it('has a 16×16 sprite for every archetype', () => {
    expect(Object.keys(SPRITES).sort()).toEqual([...CATALOGUE, FALLBACK, { key: 'key' }].map((a) => a.key).sort());
    for (const [key, rows] of Object.entries(SPRITES)) {
      expect(rows.length, key).toBe(16);
      rows.forEach((r, y) => {
        expect(r.length, `${key} row ${y}`).toBe(16);
        for (const c of r) expect(c === '.' || c in PIXELS, `${key} row ${y}: ${c}`).toBe(true);
      });
    }
  });
  it('has an even-edged microphone for the commentator', () => {
    expect(new Set(MICROPHONE.map((r) => r.length))).toEqual(new Set([13]));
    for (const c of MICROPHONE.join('')) expect(c === '.' || c === '#' || c in PIXELS, c).toBe(true);
  });
  it('has a different Angela Lansbury character for every archetype', () => {
    expect(Object.keys(CHARACTERS).sort()).toEqual([...CATALOGUE, FALLBACK].map((a) => a.key).sort());
    const roles = Object.values(CHARACTERS);
    expect(new Set(roles.map((r) => r.character)).size).toBe(roles.length);
    expect(types.get('jonnyleslie89').lansbury.character).toBe('Jessica Fletcher');
    expect(types.get('James Spizer').lansbury.character).toBe('Mrs. Iselin');
    for (const t of types.values()) expect(t.lansbury?.why).toBeTruthy();
  });
  it('matches players to what their numbers stand out for', () => {
    const name = (p) => types.get(p).name;
    expect(name('jonnyleslie89')).toBe('The Headliner');
    expect(name('James Spizer')).toBe('The Kingmaker');
    expect(name('Alex')).toBe('The Metronome');
    expect(name('bewm2')).toBe('The Mainstay');
    expect(types.get('Daniel Anselm').reason).toBe('Each round, about 2 songs got no points at all from them: 19% of the songs they could vote for.');
    expect(name('coultoncm')).toBe('The Understudy');
    expect(name('Olivia')).toBe('The Guest Star');
  });
  it('builds reasons from real numbers', () => {
    expect(types.get('jonnyleslie89').reason).toBe('9 round wins in 49 rounds.');
    expect(types.get('coultoncm').reason).toBe('10 second places, against 4 wins.');
  });
});

describe('points when they voted', () => {
  const profiles = new Map(allProfiles(loadMidSeason()).map((p) => [p.player, p]));
  it('leaves no-vote rounds out rather than counting them as zero', () => {
    const sean = profiles.get('Sean');
    expect(sean.roundsVoted).toBe(32);
    expect(sean.averagePointsVoted).toBeGreaterThan(sean.averagePoints);
  });
  it('matches the plain average for players who always voted', () => {
    const alex = profiles.get('Alex');
    expect(alex.averagePointsVoted).toBeCloseTo(alex.averagePoints, 9);
  });
});

describe('wipeouts', () => {
  const profiles = new Map(allProfiles(loadMidSeason()).map((p) => [p.player, p]));
  const score = (p) => `${profiles.get(p).wipedOut.length}/${profiles.get(p).wipeoutRounds.length}`;
  it('scores 1/1 for the three wiped out in round 49', () => {
    for (const p of ['kevinpaldano', 'Georgia MH', 'bewm2']) expect(score(p)).toBe('1/1');
  });
  it('scores 0/1 for everyone else who played it, and 0/0 for those who sat it out', () => {
    for (const p of ['jonnyleslie89', 'Alex', 'coultoncm', 'bheaton10', 'Sean', 'James Spizer']) expect(score(p)).toBe('0/1');
    for (const p of ['Daniel Anselm', 'Olivia']) expect(score(p)).toBe('0/0');
  });
});

describe('scrabbling for statistics', () => {
  const m = loadMidSeason();
  it('uses the standard letter values', () => {
    expect(Object.keys(VALUES).length).toBe(26);
    expect(scoreText('Quizzed jukebox').wordScores).toEqual([35, 27]);
    expect(scoreText('Hoppípolla').score).toBe(19);
    expect(scoreText('MØ').score).toBe(4);
    expect(scoreText('Galaxy 2 Galaxy')).toMatchObject({ score: 34, length: 13 });
  });
  it('ranks titles and bands that fit a board', () => {
    const t = scrabbleTops(m);
    expect(t.titles.map((d) => [d.text, d.score])).toEqual([
      ['Jupiter Jazz', 45], ['Bloodbuzz Ohio', 39], ['Thank U Very Much', 34], ['Queen of Denmark', 33], ['Lumberjack Song', 32],
    ]);
    expect(t.artists.slice(0, 2).map((d) => [d.text, d.score])).toEqual([['Jenny And Johnny', 38], ['Buzzcocks', 37]]);
  });
  it('lays every tile out within the board', () => {
    for (const d of scrabbleTops(m, { limit: 1000, maxTiles: Infinity }).titles) {
      const rows = layOut(d.words);
      expect(Math.max(...rows.map((r) => r.length))).toBeLessThanOrEqual(15);
      expect(rows.flat().filter(Boolean).length).toBe(d.length);
    }
  });
});

describe('award badges', () => {
  it('has a badge for every award, plus one for songs, all different', () => {
    const keys = computeAwards(loadMidSeason()).flatMap((a) => [a.key, a.note?.key].filter(Boolean)).concat('won-again');
    expect(Object.keys(BADGES).sort()).toEqual([...keys].sort());
    expect(new Set(keys.map((k) => JSON.stringify(drawBadge(k)))).size).toBe(keys.length);
  });
  it('draws every pixel in a known colour, with the emblem inside the frame', () => {
    for (const f of Object.values(FRAMES)) expect(f.rows.map((r) => r.length)).toEqual(Array(30).fill(24));
    for (const [key, b] of Object.entries(BADGES)) {
      expect(b.emblem.map((r) => r.length), key).toEqual(Array(12).fill(12));
      expect(b.emblem.every((r) => [...r].every((c) => c === '.' || c in PIXELS)), key).toBe(true);
      const [left, top] = FRAMES[b.frame].at;
      b.emblem.forEach((r, y) => [...r].forEach((c, x) => {
        if (c !== '.') expect(FRAMES[b.frame].rows[top + y][left + x], `${key} ${x},${y}`).not.toBe('.');
      }));
      expect(drawBadge(key).flat().includes(undefined), key).toBe(false);
    }
  });
});

describe('finishing positions', () => {
  it.each(['', '2025/', '2024/', '2023/', '2022/'])('counts every scored song once (%s)', (path) => {
    const model = loadRealModel(path);
    const { places, rows } = finishCounts(model);
    const scored = model.submissions.filter((s) => s.rank && model.scoredRounds.includes(s.round));
    expect(rows.reduce((t, d) => t + d.counts.reduce((a, b) => a + b, 0), 0)).toBe(scored.length);
    for (const d of rows) {
      expect(d.counts).toHaveLength(places);
      expect(d.counts[0]).toBe(scored.filter((s) => s.submitter === d.player && s.rank === 1).length);
    }
  });
});

describe('mastheads', () => {
  it('gives each past season its own logo and leaves this year alone', () => {
    const past = ['2025/', '2024/', '2023/', '2022/'].map((path) => loadRealModel(path).masthead);
    expect(new Set(past).size).toBe(4);
    for (const m of past) expect(NAMEPLATES).toContain(m);
    expect(loadMidSeason().masthead).toBe('');
  });
});

describe('the finished 2026 season', () => {
  const m = loadRealModel();
  it('has every round in, and one champion', () => {
    const s = summary(m);
    expect([s.lastScoredRound, s.totalRounds, s.gap]).toEqual([50, 50, 11]);
    expect(s.leaders.map((r) => r.player)).toEqual(['jonnyleslie89']);
    expect(s.inProgress).toEqual([]);
    expect(m.submissions).toHaveLength(484);
    expect(m.votes).toHaveLength(3782);
    expect(roundDetail(m, 50).songs.map((d) => [d.submitter, d.points])).toEqual([
      ['coultoncm', 36], ['bheaton10', 22], ['Alex', 19], ['Georgia MH', 19], ['bewm2', 18], ['kevinpaldano', 18], ['jonnyleslie89', 17], ['James Spizer', 11],
    ]);
  });
  it('cuts the Wingdings title down to size, and leaves every other title alone', () => {
    const long = parseCsv(read('submissions.csv')).filter((r) => legible(r.Track) !== r.Track.trim());
    expect(long.map((r) => [r.Round, r.Submitter])).toEqual([['50', 'Alex']]);
    const song = m.submissions.find((s) => s.round === 50 && s.submitter === 'Alex');
    expect([...song.track].length).toBeLessThanOrEqual(13);
    expect(song).toMatchObject({ artist: expect.stringMatching(/^Four Tet, as /), album: 'Wingdings (track two)' });
    for (const v of m.votesBySub.get(song.id)) expect([v.track, v.artist]).toEqual([song.track, song.artist]);
    expect(legible(song.track)).toBe(song.track);
    expect(titleLanguages(m).others.find((d) => d.language === 'Wingdings')).toMatchObject({ count: 1, titles: [song.track] });
    for (const path of ['2025/', '2024/', '2023/', '2022/']) {
      expect(parseCsv(read(`${path}submissions.csv`)).filter((r) => legible(r.Track) !== r.Track.trim())).toEqual([]);
    }
  });
});
