import { describe, it, expect } from 'vitest';
import { loadRealModel, read } from './helpers.js';
import { buildQuiz, closestRival, shareText, verdict, yearInReview, QUESTIONS } from '../src/data/quiz.js';
import { readSeasons, wantsQuiz } from '../src/data/seasons.js';
import { allProfiles } from '../src/data/stats.js';

const model = loadRealModel();

describe('the quiz', () => {
  it.each(model.players)('gives %s ten fair questions', (player) => {
    const quiz = buildQuiz(model, player);
    expect(quiz).toHaveLength(QUESTIONS);
    expect(new Set(quiz.map((q) => q.key)).size).toBe(QUESTIONS);
    expect(quiz.filter((q) => q.league)).toHaveLength(3);
    for (const q of quiz) {
      expect(q.options.length).toBeGreaterThanOrEqual(3);
      expect(new Set(q.options.map((o) => o.text)).size).toBe(q.options.length);
      expect(q.options[q.answer]).toBeTruthy();
      expect(q.options.some((o) => o.player === player && q.options.indexOf(o) === q.answer)).toBe(false);
      expect(`${q.question}${q.reveal}`).not.toMatch(/undefined|NaN|null/);
    }
    expect(quiz).toEqual(buildQuiz(model, player));
  });

  it('has the right answers', () => {
    for (const me of allProfiles(model)) {
      const by = new Map(buildQuiz(model, me.player).map((q) => [q.key, q.options[q.answer]]));
      const received = (voter) => model.votes.filter((v) => v.submitter === me.player && v.voter === voter).reduce((t, v) => t + v.points, 0);
      const most = Math.max(...model.players.filter((p) => p !== me.player).map(received));
      expect(received(by.get('biggest-fan').player)).toBe(most);
      const best = Math.max(...me.songs.map((s) => s.points));
      expect(by.get('best-song').text).toContain(me.songs.find((s) => s.points === best).track);
      if (by.has('win-count')) expect(by.get('win-count').text).toBe(String(me.wins.length));
      if (by.has('missed-votes')) expect(by.get('missed-votes').text).toBe(String(me.penaltyPointsLost));
    }
  });

  it('uses the comments picked in quiz.csv, and each one exists', () => {
    expect(model.quizPicks.size).toBe(model.players.length);
    for (const [player, pick] of model.quizPicks) {
      const q = buildQuiz(model, player).find((d) => d.key === 'comment');
      const vote = model.votes.find((v) => v.submitter === player && v.round === pick.round && v.voter === pick.voter);
      expect(q.quote, player).toBe(vote.comment.trim().replace(/\s+/g, ' '));
      expect(q.options[q.answer].player).toBe(pick.voter);
    }
  });

  it('spreads the right answers around the four places', () => {
    const at = [0, 0, 0, 0];
    for (const p of model.players) for (const q of buildQuiz(model, p)) at[q.answer] += 1;
    for (const n of at) expect(n).toBeGreaterThan(10);
  });
});

describe('quiz results', () => {
  it('writes a score that gives nothing away', () => {
    expect(shareText({ name: 'Ann', season: '2026', results: [true, false, true], url: 'https://x.test/' }))
      .toBe('Your Year in Quiz Form, 2026\nAnn: 2/3\n🟩⬛🟩\nhttps://x.test/');
  });
  it('has a verdict for every score', () => {
    for (let i = 0; i <= 10; i += 1) expect(verdict(i, 10)).toBeTruthy();
  });
  it('sums up everyone’s year', () => {
    for (const p of model.players) {
      const y = yearInReview(model, p);
      expect(y.best && y.fan && y.rival && y.type).toBeTruthy();
      expect(closestRival(model, p).player).not.toBe(p);
    }
  });
});

describe('the quiz tab', () => {
  it('opens only when seasons.csv says so', () => {
    expect(readSeasons('Season,Folder,Quiz\n2026,,Open\n2025,2025,')[0].quizOpen).toBe(true);
    expect(readSeasons('Season,Folder\n2026,')[0].quizOpen).toBe(false);
    expect(wantsQuiz('?season=quiz')).toBe(true);
    expect(wantsQuiz('?season=2025')).toBe(false);
  });
  it('stays shut until the season is over', () => {
    if (readSeasons(read('seasons.csv'))[0].quizOpen) expect(model.lastScoredRound).toBe(model.totalRounds);
  });
});
